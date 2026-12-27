import {
  COVER_PREFIX,
  MEDIA_LIMITS,
  MODULE_06_MIGRATION_FILE,
  STORAGE_BUCKETS,
} from '@/constants/media'
import { requireSupabase } from '@/services/supabaseClient'
import {
  getSignedMediaUrl,
  getSignedMediaUrls,
  removeStorageObjects,
} from '@/services/storageService'
import { EVENT_SLUG_REGEX } from '@/utils/eventHelpers'

const MAX_LIST_LIMIT = 60
const GALLERY_FILTERS = new Set(['all', 'photo', 'video'])
const ORGANISER_FILTERS = new Set(['all', 'photo', 'video', 'pending', 'approved', 'rejected'])

function normalizeSlug(slug) {
  return String(slug || '').toLowerCase().trim()
}

function isValidSlug(slug) {
  return Boolean(slug && EVENT_SLUG_REGEX.test(slug))
}

function normalizeSingleRow(data) {
  return Array.isArray(data) ? data[0] || null : data || null
}

function clampListLimit(limit) {
  const parsed = Number(limit)
  if (!Number.isFinite(parsed)) return MEDIA_LIMITS.galleryPageSize
  return Math.min(MAX_LIST_LIMIT, Math.max(1, Math.trunc(parsed)))
}

function clampListOffset(offset) {
  const parsed = Number(offset)
  if (!Number.isFinite(parsed)) return 0
  return Math.max(0, Math.trunc(parsed))
}

function toPositiveIntOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.round(num)
}

function toNonNegativeIntOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) return null
  return Math.round(num)
}

function normalizeRpcError(error) {
  if (!error) return error
  const code = String(error.code || '')
  const message = String(error.message || '')
  const isMissingFunction =
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function/i.test(message)

  if (isMissingFunction) {
    const wrapped = new Error(
      import.meta.env.DEV
        ? `Cloud media storage requires the Module 06 database migration (${MODULE_06_MIGRATION_FILE}) to be applied in the Supabase SQL Editor.`
        : 'Cloud media storage is temporarily unavailable. Please try again shortly.',
    )
    wrapped.code = 'MODULE_06_MIGRATION_REQUIRED'
    wrapped.originalCode = code
    wrapped.cause = error
    return wrapped
  }

  return error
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

async function attachThumbnailUrls(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return []
  const thumbPaths = rows
    .map((row) => (typeof row?.thumbnail_path === 'string' ? row.thumbnail_path.trim() : ''))
    .filter(Boolean)

  let signedMap = {}
  if (thumbPaths.length > 0) {
    try {
      signedMap = await getSignedMediaUrls(STORAGE_BUCKETS.thumbnails, thumbPaths)
    } catch {
      signedMap = {}
    }
  }

  return rows.map((row) => {
    const thumbPath = typeof row?.thumbnail_path === 'string' ? row.thumbnail_path.trim() : ''
    return {
      ...row,
      thumbnail_url: thumbPath ? signedMap[thumbPath] || null : null,
    }
  })
}

/**
 * Fetches server-computed media usage counts and active plan limits for an event.
 */
export async function getEventUsage({ eventId = null, slug = null } = {}) {
  const cleanedSlug = normalizeSlug(slug)
  const validSlug = isValidSlug(cleanedSlug) ? cleanedSlug : null
  const cleanEventId = eventId ? String(eventId).trim() : null

  if (!cleanEventId && !validSlug) {
    return null
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before loading event storage usage.',
  )
  const { data, error } = await client.rpc('get_event_usage', {
    p_event_id: cleanEventId,
    p_slug: validSlug,
  })
  if (error) throw normalizeRpcError(error)
  return normalizeSingleRow(data)
}

/**
 * Atomically reserves a media row and storage path under the event's plan quota.
 */
export async function reserveMediaUpload({
  slug = null,
  eventId = null,
  mediaType,
  mimeType,
  expectedFileSize,
  originalFilename,
  extension,
}) {
  const cleanedSlug = normalizeSlug(slug)
  const validSlug = isValidSlug(cleanedSlug) ? cleanedSlug : null
  const cleanEventId = eventId ? String(eventId).trim() : null

  if (!cleanEventId && !validSlug) {
    throw new Error('An event ID or valid event slug is required to reserve an upload.')
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before uploading media.',
  )
  const { data, error } = await client.rpc('reserve_media_upload', {
    p_slug: validSlug,
    p_event_id: cleanEventId,
    p_media_type: mediaType,
    p_mime_type: mimeType,
    p_expected_file_size: Math.max(1, Math.round(Number(expectedFileSize || 0))),
    p_original_filename: originalFilename || null,
    p_extension: String(extension || '').replace(/^\./, '').toLowerCase().trim(),
  })
  if (error) throw normalizeRpcError(error)
  return normalizeSingleRow(data)
}

/**
 * Marks a reserved media record as actively uploading.
 */
export async function markMediaUploading(mediaId) {
  if (!mediaId) return false
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before uploading media.',
  )
  const { data, error } = await client.rpc('mark_media_uploading', {
    p_media_id: mediaId,
  })
  if (error) throw normalizeRpcError(error)
  return Boolean(data)
}

/**
 * Idempotently verifies the uploaded object in private storage and marks it ready.
 */
export async function finalizeMediaUpload({
  mediaId,
  fileSize,
  originalFileSize,
  mimeType,
  width,
  height,
  videoDuration,
  hasThumbnail = false,
}) {
  if (!mediaId) {
    throw new Error('Media reservation ID is required to finalise an upload.')
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before finalising uploads.',
  )
  const { data, error } = await client.rpc('finalize_media_upload', {
    p_media_id: mediaId,
    p_file_size: toPositiveIntOrNull(fileSize),
    p_original_file_size: toPositiveIntOrNull(originalFileSize),
    p_mime_type: mimeType || null,
    p_width: toPositiveIntOrNull(width),
    p_height: toPositiveIntOrNull(height),
    p_video_duration: toNonNegativeIntOrNull(videoDuration),
    p_has_thumbnail: Boolean(hasThumbnail),
  })
  if (error) throw normalizeRpcError(error)
  return normalizeSingleRow(data)
}

/**
 * Marks an unfinalised media reservation as failed so quota is released cleanly.
 */
export async function failMediaUpload(mediaId) {
  if (!mediaId) return false
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before updating upload state.',
  )
  const { data, error } = await client.rpc('fail_media_upload', {
    p_media_id: mediaId,
  })
  if (error) throw normalizeRpcError(error)
  return Boolean(data)
}

/**
 * Lists approved, ready event gallery media for active members or the organiser.
 * Attaches batched short-lived `thumbnail_url` values.
 */
export async function listEventMedia({
  slug,
  filter = 'all',
  limit = MEDIA_LIMITS.galleryPageSize,
  offset = 0,
} = {}) {
  const cleanedSlug = normalizeSlug(slug)
  if (!isValidSlug(cleanedSlug)) {
    return { items: [], totalCount: 0 }
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before loading gallery media.',
  )
  const normalizedFilter = String(filter || 'all').toLowerCase().trim()
  const safeFilter = GALLERY_FILTERS.has(normalizedFilter) ? normalizedFilter : 'all'

  const { data, error } = await client.rpc('list_event_media', {
    p_slug: cleanedSlug,
    p_media_type: safeFilter,
    p_limit: clampListLimit(limit),
    p_offset: clampListOffset(offset),
  })
  if (error) throw normalizeRpcError(error)

  const rows = Array.isArray(data) ? data : []
  const totalCount = rows.length > 0 ? Number(rows[0]?.total_count ?? rows.length) : 0
  const items = await attachThumbnailUrls(rows)
  return { items, totalCount }
}

/**
 * Lists the signed-in caller's own uploads (including pending/uploading) for an event.
 */
export async function listMyEventUploads({
  slug,
  limit = MEDIA_LIMITS.galleryPageSize,
  offset = 0,
} = {}) {
  const cleanedSlug = normalizeSlug(slug)
  if (!isValidSlug(cleanedSlug)) {
    return { items: [], totalCount: 0 }
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before loading your uploads.',
  )
  const { data, error } = await client.rpc('list_my_event_uploads', {
    p_slug: cleanedSlug,
    p_limit: clampListLimit(limit),
    p_offset: clampListOffset(offset),
  })
  if (error) throw normalizeRpcError(error)

  const rows = Array.isArray(data) ? data : []
  const totalCount = rows.length > 0 ? Number(rows[0]?.total_count ?? rows.length) : 0
  const items = await attachThumbnailUrls(rows)
  return { items, totalCount }
}

/**
 * Organiser-only media list including moderation statuses and original filenames.
 */
export async function listOrganiserMedia({
  eventId,
  filter = 'all',
  limit = MEDIA_LIMITS.galleryPageSize,
  offset = 0,
} = {}) {
  if (!eventId) {
    return { items: [], totalCount: 0 }
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before managing event media.',
  )
  const normalizedFilter = String(filter || 'all').toLowerCase().trim()
  const safeFilter = ORGANISER_FILTERS.has(normalizedFilter) ? normalizedFilter : 'all'

  const { data, error } = await client.rpc('list_organiser_media', {
    p_event_id: eventId,
    p_filter: safeFilter,
    p_limit: clampListLimit(limit),
    p_offset: clampListOffset(offset),
  })
  if (error) throw normalizeRpcError(error)

  const rows = Array.isArray(data) ? data : []
  const totalCount = rows.length > 0 ? Number(rows[0]?.total_count ?? rows.length) : 0
  const items = await attachThumbnailUrls(rows)
  return { items, totalCount }
}

/**
 * Organiser-only moderation transition (`approved`, `rejected`, `pending`).
 */
export async function moderateEventMedia(mediaId, decision) {
  if (!mediaId) {
    throw new Error('Media ID is required to moderate an item.')
  }
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before moderating media.',
  )
  const { data, error } = await client.rpc('moderate_event_media', {
    p_media_id: mediaId,
    p_decision: decision,
  })
  if (error) throw normalizeRpcError(error)
  return normalizeSingleRow(data)
}

/**
 * Deletes a media DB record (author or event organiser) and performs best-effort
 * cleanup of its private media and thumbnail objects in Supabase Storage.
 */
export async function deleteEventMedia(mediaId) {
  if (!mediaId) {
    throw new Error('Media ID is required to delete an item.')
  }
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before deleting media.',
  )
  const { data, error } = await client.rpc('delete_event_media', {
    p_media_id: mediaId,
  })
  if (error) throw normalizeRpcError(error)

  const deleted = normalizeSingleRow(data)
  if (deleted) {
    await Promise.allSettled([
      deleted.storage_path
        ? removeStorageObjects(STORAGE_BUCKETS.media, [deleted.storage_path])
        : Promise.resolve(),
      deleted.thumbnail_path
        ? removeStorageObjects(STORAGE_BUCKETS.thumbnails, [deleted.thumbnail_path])
        : Promise.resolve(),
    ])
  }
  return deleted
}

/**
 * Updates `events.cover_image_path` via RPC and best-effort deletes any replaced
 * custom cover object from the private `event-covers` bucket.
 */
export async function updateEventCover(eventId, coverPath) {
  if (!eventId) {
    throw new Error('Event ID is required to update the event cover.')
  }
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before updating event covers.',
  )
  const { data, error } = await client.rpc('update_event_cover', {
    p_event_id: eventId,
    p_cover_path: coverPath || null,
  })
  if (error) throw normalizeRpcError(error)

  const result = normalizeSingleRow(data)
  const prevPath = result?.previous_cover_path
  const nextPath = result?.new_cover_path

  if (typeof prevPath === 'string' && prevPath.startsWith(COVER_PREFIX) && prevPath !== nextPath) {
    const rawOldPath = prevPath.slice(COVER_PREFIX.length).trim()
    if (rawOldPath) {
      await removeStorageObjects(STORAGE_BUCKETS.covers, [rawOldPath])
    }
  }

  return result
}

/**
 * Resolves a short-lived signed URL for an authorized original media item
 * from the private `event-media` bucket (cached in `storageService`).
 */
export async function fetchAuthorizedOriginalUrl(item) {
  const storagePath = typeof item === 'string' ? item.trim() : String(item?.storage_path || '').trim()
  if (!storagePath) {
    throw new Error('Original media path is unavailable.')
  }
  const url = await getSignedMediaUrl(STORAGE_BUCKETS.media, storagePath)
  if (!url) {
    throw new Error('Could not load a temporary link for this media file.')
  }
  return url
}
