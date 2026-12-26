import { Upload } from 'tus-js-client'
import { COVER_PREFIX, MEDIA_LIMITS, STORAGE_BUCKETS } from '@/constants/media'
import { SUPABASE_CONFIG, requireSupabase, supabase } from '@/services/supabaseClient'

const DEFAULT_SIGN_BATCH_SIZE = 100
const ALLOWED_COVER_EXTENSIONS = new Set(['webp', 'jpg', 'jpeg', 'png'])

/**
 * In-memory short-lived signed URL cache for private Supabase Storage buckets.
 * Never stores permanent public URLs (all Module 06 buckets are private).
 * Keyed by `${bucket}:${path}` -> `{ url, expiresAtMs }`.
 */
const signedUrlCache = new Map()
const inFlightSignedUrls = new Map()
let cacheGeneration = 0

function makeCacheKey(bucket, path) {
  return `${bucket}:${path}`
}

function getValidCachedUrl(key) {
  const entry = signedUrlCache.get(key)
  if (!entry) return null
  if (entry.expiresAtMs - Date.now() <= MEDIA_LIMITS.signedUrlRefreshBufferMs) {
    signedUrlCache.delete(key)
    return null
  }
  return entry.url
}

function setCachedUrl(key, url, ttlSeconds, generation) {
  if (generation !== cacheGeneration || !url) return
  const safeTtlMs = Math.max(1000, Number(ttlSeconds || MEDIA_LIMITS.signedUrlTtlSeconds) * 1000)
  signedUrlCache.set(key, {
    url,
    expiresAtMs: Date.now() + safeTtlMs,
  })
}

function requireConfiguredClient(contextMessage) {
  try {
    return requireSupabase()
  } catch (error) {
    const wrapped = new Error(contextMessage || error?.message || 'Supabase is not configured.')
    wrapped.code = 'SUPABASE_UNCONFIGURED'
    wrapped.cause = error
    throw wrapped
  }
}

function getSupabaseApiKey() {
  return (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim() ||
    (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
  )
}

function createAbortError(message = 'Upload cancelled.') {
  if (typeof DOMException === 'function') {
    return new DOMException(message, 'AbortError')
  }
  const error = new Error(message)
  error.name = 'AbortError'
  return error
}

function generateUuid() {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    cryptoObj.getRandomValues(bytes)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  throw new Error('Secure random UUID generation is not available in this browser.')
}

function chunkArray(items, size) {
  const chunks = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

/**
 * Clears all cached signed URLs (e.g., on sign-out or account switch).
 * Increments generation so any in-flight responses from prior sessions
 * cannot repopulate the cleared cache.
 */
export function clearSignedUrlCache() {
  cacheGeneration += 1
  signedUrlCache.clear()
  inFlightSignedUrls.clear()
}

/**
 * Fetches or returns a cached short-lived signed URL for a single private object.
 * Returns `null` if the object is missing or cannot be signed.
 */
export async function getSignedMediaUrl(
  bucket,
  path,
  ttlSeconds = MEDIA_LIMITS.signedUrlTtlSeconds,
) {
  const cleanBucket = String(bucket || '').trim()
  const cleanPath = String(path || '').trim()
  if (!cleanBucket || !cleanPath) return null

  const key = makeCacheKey(cleanBucket, cleanPath)
  const cached = getValidCachedUrl(key)
  if (cached) return cached

  const existingInFlight = inFlightSignedUrls.get(key)
  if (existingInFlight) return existingInFlight

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase to load private media.',
  )
  const generation = cacheGeneration

  const request = (async () => {
    try {
      const { data, error } = await client.storage
        .from(cleanBucket)
        .createSignedUrl(cleanPath, ttlSeconds)
      if (error || !data?.signedUrl) return null
      setCachedUrl(key, data.signedUrl, ttlSeconds, generation)
      return data.signedUrl
    } catch {
      return null
    } finally {
      if (inFlightSignedUrls.get(key) === request) {
        inFlightSignedUrls.delete(key)
      }
    }
  })()

  inFlightSignedUrls.set(key, request)
  return request
}

/**
 * Batch-signs private storage objects using `createSignedUrls()`.
 * - Uses in-memory TTL cache for hits.
 * - Deduplicates concurrent in-flight requests per `${bucket}:${path}`.
 * - Chunks uncached paths only.
 * - Never throws on a missing individual object; returns `{ [path]: url }`.
 */
export async function getSignedMediaUrls(
  bucket,
  paths = [],
  ttlSeconds = MEDIA_LIMITS.signedUrlTtlSeconds,
) {
  const cleanBucket = String(bucket || '').trim()
  if (!cleanBucket || !Array.isArray(paths) || paths.length === 0) {
    return {}
  }

  const uniquePaths = Array.from(
    new Set(paths.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)),
  )
  if (uniquePaths.length === 0) return {}

  const result = {}
  const pendingPromises = []
  const pathsToFetch = []
  const deferredByPath = new Map()
  const generation = cacheGeneration

  for (const path of uniquePaths) {
    const key = makeCacheKey(cleanBucket, path)
    const cached = getValidCachedUrl(key)
    if (cached) {
      result[path] = cached
      continue
    }

    const existing = inFlightSignedUrls.get(key)
    if (existing) {
      pendingPromises.push(
        existing.then((url) => {
          if (url) result[path] = url
        }),
      )
      continue
    }

    let resolveDeferred
    const promise = new Promise((resolve) => {
      resolveDeferred = resolve
    })
    inFlightSignedUrls.set(key, promise)
    deferredByPath.set(path, { key, promise, resolve: resolveDeferred })
    pathsToFetch.push(path)
  }

  if (pathsToFetch.length > 0) {
    let client = null
    try {
      client = requireConfiguredClient(
        'Supabase is not configured. Connect Supabase to load private media.',
      )
    } catch (error) {
      for (const path of pathsToFetch) {
        const entry = deferredByPath.get(path)
        if (inFlightSignedUrls.get(entry.key) === entry.promise) {
          inFlightSignedUrls.delete(entry.key)
        }
        entry.resolve(null)
      }
      throw error
    }

    const chunks = chunkArray(pathsToFetch, DEFAULT_SIGN_BATCH_SIZE)

    await Promise.all(
      chunks.map(async (chunk) => {
        const resolvedUrls = new Map()
        try {
          const { data, error } = await client.storage
            .from(cleanBucket)
            .createSignedUrls(chunk, ttlSeconds)

          if (!error && Array.isArray(data)) {
            for (let i = 0; i < data.length; i += 1) {
              const item = data[i]
              const itemPath = item?.path || chunk[i]
              const signedUrl = item?.signedUrl || item?.signedURL || null
              if (itemPath && signedUrl && !item?.error) {
                resolvedUrls.set(itemPath, signedUrl)
              }
            }
          }
        } catch {
          // Best-effort per chunk; individual missing objects never throw.
        } finally {
          for (const path of chunk) {
            const entry = deferredByPath.get(path)
            const url = resolvedUrls.get(path) || null
            if (url) {
              setCachedUrl(entry.key, url, ttlSeconds, generation)
              result[path] = url
            }
            if (inFlightSignedUrls.get(entry.key) === entry.promise) {
              inFlightSignedUrls.delete(entry.key)
            }
            entry.resolve(url)
          }
        }
      }),
    )
  }

  if (pendingPromises.length > 0) {
    await Promise.all(pendingPromises)
  }

  return result
}

/**
 * Standard single-shot upload for smaller images, thumbnails, and covers.
 */
export async function uploadObjectStandard(
  bucket,
  path,
  blobOrFile,
  { contentType, upsert = true } = {},
) {
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before uploading media.',
  )
  const { data, error } = await client.storage.from(bucket).upload(path, blobOrFile, {
    contentType: contentType || blobOrFile?.type || 'application/octet-stream',
    cacheControl: '3600',
    upsert,
  })

  if (error) throw error
  return data
}

/**
 * Resumable chunked upload using `tus-js-client` against Supabase Storage's
 * TUS endpoint with real byte-level progress and clean AbortSignal handling.
 */
export async function uploadObjectResumable(
  bucket,
  path,
  blobOrFile,
  { contentType, onProgress, abortSignal } = {},
) {
  if (abortSignal?.aborted) {
    throw createAbortError()
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before uploading media.',
  )
  const baseUrl = SUPABASE_CONFIG.url.replace(/\/+$/, '')
  if (!baseUrl) {
    const error = new Error('Supabase URL is missing for resumable uploads.')
    error.code = 'SUPABASE_UNCONFIGURED'
    throw error
  }

  const {
    data: { session },
    error: sessionError,
  } = await client.auth.getSession()

  if (sessionError) throw sessionError
  const accessToken = session?.access_token
  if (!accessToken) {
    const error = new Error('Your session has expired. Please rejoin or sign in and try again.')
    error.code = '42501'
    throw error
  }

  if (abortSignal?.aborted) {
    throw createAbortError()
  }

  const apiKey = getSupabaseApiKey()
  const headers = {
    authorization: `Bearer ${accessToken}`,
    'x-upsert': 'true',
  }
  if (apiKey) {
    headers.apikey = apiKey
  }

  const resolvedMime = contentType || blobOrFile?.type || 'application/octet-stream'
  const endpoint = `${baseUrl}/storage/v1/upload/resumable`

  return new Promise((resolve, reject) => {
    let settled = false
    let aborted = false
    let upload = null

    const cleanup = () => {
      if (abortSignal) {
        abortSignal.removeEventListener('abort', handleAbort)
      }
    }

    const rejectOnce = (error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }

    const resolveOnce = (value) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(value)
    }

    const handleAbort = () => {
      if (settled) return
      aborted = true
      if (upload) {
        try {
          const maybePromise = upload.abort(true)
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {})
          }
        } catch {
          // Ignore abort errors during cancellation teardown
        }
      }
      rejectOnce(createAbortError())
    }

    upload = new Upload(blobOrFile, {
      endpoint,
      retryDelays: [0, 1500, 4000],
      headers,
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: {
        bucketName: bucket,
        objectName: path,
        contentType: resolvedMime,
        cacheControl: '3600',
      },
      chunkSize: MEDIA_LIMITS.tusChunkSizeBytes,
      onError(error) {
        if (aborted || abortSignal?.aborted) {
          rejectOnce(createAbortError())
          return
        }
        const status = error?.originalResponse?.getStatus?.()
        if (status && error && typeof error === 'object' && !error.status) {
          error.status = status
        }
        rejectOnce(error)
      },
      onProgress(bytesUploaded, bytesTotal) {
        if (aborted || settled) return
        const safeTotal = Number(bytesTotal || 0)
        const safeLoaded = Number(bytesUploaded || 0)
        const percent = safeTotal > 0 ? Math.min(100, Math.round((safeLoaded / safeTotal) * 100)) : 0
        onProgress?.({
          loaded: safeLoaded,
          total: safeTotal,
          percent,
        })
      },
      onSuccess() {
        if (aborted) {
          rejectOnce(createAbortError())
          return
        }
        resolveOnce({ path, url: upload?.url || null })
      },
    })

    if (abortSignal) {
      abortSignal.addEventListener('abort', handleAbort, { once: true })
      if (abortSignal.aborted) {
        handleAbort()
        return
      }
    }

    upload
      .findPreviousUploads()
      .then((previousUploads) => {
        if (aborted || settled || abortSignal?.aborted) {
          rejectOnce(createAbortError())
          return
        }
        if (Array.isArray(previousUploads) && previousUploads.length > 0) {
          upload.resumeFromPreviousUpload(previousUploads[0])
        }
        upload.start()
      })
      .catch(() => {
        if (aborted || settled || abortSignal?.aborted) {
          rejectOnce(createAbortError())
          return
        }
        upload.start()
      })
  })
}

/**
 * Best-effort removal of storage objects in a private bucket.
 * Filters empty paths and never throws so DB cleanup / rollbacks stay safe.
 */
export async function removeStorageObjects(bucket, paths = []) {
  const cleanBucket = String(bucket || '').trim()
  const rawList = Array.isArray(paths) ? paths : [paths]
  const cleanPaths = Array.from(
    new Set(rawList.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)),
  )

  if (!cleanBucket || cleanPaths.length === 0 || !supabase) {
    return { removed: 0, error: null }
  }

  for (const path of cleanPaths) {
    const key = makeCacheKey(cleanBucket, path)
    signedUrlCache.delete(key)
  }

  try {
    const { data, error } = await supabase.storage.from(cleanBucket).remove(cleanPaths)
    return {
      removed: Array.isArray(data) ? data.length : 0,
      error: error || null,
    }
  } catch (error) {
    return { removed: 0, error }
  }
}

/**
 * Uploads an optimised custom event cover to private bucket `event-covers`
 * at `{eventId}/{uuid}.{ext}` and returns the DB reference `cover:{path}`.
 */
export async function uploadCoverObject(
  eventId,
  blob,
  extension = 'webp',
  mimeType = 'image/webp',
) {
  const cleanEventId = String(eventId || '').trim()
  if (!cleanEventId) {
    throw new Error('Event ID is required to upload a custom cover.')
  }
  if (!blob) {
    throw new Error('Cover image data is required.')
  }

  const normalizedExt = String(extension || 'webp')
    .toLowerCase()
    .replace(/^\./, '')
    .trim()
  const safeExt = ALLOWED_COVER_EXTENSIONS.has(normalizedExt) ? normalizedExt : 'webp'
  const path = `${cleanEventId}/${generateUuid()}.${safeExt}`

  await uploadObjectStandard(STORAGE_BUCKETS.covers, path, blob, {
    contentType: mimeType || blob.type || 'image/webp',
    upsert: true,
  })

  return `${COVER_PREFIX}${path}`
}
