import {
  MEDIA_LIMITS,
  STORAGE_BUCKETS,
  UPLOAD_TASK_STATUS,
} from '@/constants/media'
import {
  failMediaUpload,
  finalizeMediaUpload,
  markMediaUploading,
  reserveMediaUpload,
} from '@/services/mediaService'
import {
  removeStorageObjects,
  uploadObjectResumable,
  uploadObjectStandard,
} from '@/services/storageService'
import { processPhotoFile } from '@/utils/imageProcessor'
import { validateMediaFile } from '@/utils/mediaValidation'
import { extractVideoMetadataAndThumbnail } from '@/utils/videoProcessor'

const NON_RETRYABLE_CODES = new Set([
  '42501',
  '22023',
  'P0001',
  'MODULE_06_MIGRATION_REQUIRED',
  'SUPABASE_UNCONFIGURED',
  'MISSING_FILE',
  'EMPTY_FILE',
  'UNSUPPORTED_FORMAT',
  'PHOTO_NOT_ALLOWED',
  'VIDEO_NOT_ALLOWED',
  'FILE_TOO_LARGE',
  'INVALID_SIGNATURE',
  'VIDEO_TOO_LONG',
  'VALIDATION_FAILED',
])

const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504])

function createAbortError(message = 'Upload cancelled.') {
  if (typeof DOMException === 'function') {
    return new DOMException(message, 'AbortError')
  }
  const error = new Error(message)
  error.name = 'AbortError'
  return error
}

function isAbortError(error, abortSignal) {
  return Boolean(
    abortSignal?.aborted ||
      error?.name === 'AbortError' ||
      error?.code === 'ABORT_ERR',
  )
}

function throwIfAborted(abortSignal) {
  if (abortSignal?.aborted) {
    throw createAbortError()
  }
}

/**
 * Classifies whether an upload failure is likely transient (network drop / 5xx / timeout)
 * and safe to retry automatically with bounded attempts.
 */
export function isTransientUploadError(error) {
  if (!error || isAbortError(error)) return false

  const code = String(error?.code || '')
  if (NON_RETRYABLE_CODES.has(code)) return false

  const rawStatus =
    error?.status ??
    error?.statusCode ??
    (typeof error?.originalResponse?.getStatus === 'function'
      ? error.originalResponse.getStatus()
      : null)
  const status = Number(rawStatus)
  if (Number.isFinite(status) && status > 0) {
    if (RETRYABLE_HTTP_STATUSES.has(status)) return true
    if (status >= 400 && status < 500) return false
  }

  const message = String(error?.message || '')
  if (/upload cancelled|image processing was cancelled/i.test(message)) return false
  if (
    /quota|limit|not allowed|not included|permission|disabled|unsupported|unsafe|too large|too long|empty|invalid/i.test(
      message,
    )
  ) {
    return false
  }

  return /network|failed to fetch|fetch failed|load failed|timeout|timed out|connection|offline|socket|econnreset|temporarily unavailable|bad gateway|gateway timeout|service unavailable|502|503|504/i.test(
    message,
  )
}

/**
 * Releases an unfinalised reservation and best-effort removes any orphaned storage objects.
 */
export async function releaseUploadReservation({
  mediaId = null,
  storagePath = null,
  thumbnailPath = null,
  removeRemoteObjects = true,
} = {}) {
  if (mediaId) {
    await failMediaUpload(mediaId).catch(() => {})
  }

  if (removeRemoteObjects) {
    await Promise.allSettled([
      storagePath
        ? removeStorageObjects(STORAGE_BUCKETS.media, [storagePath])
        : Promise.resolve(),
      thumbnailPath
        ? removeStorageObjects(STORAGE_BUCKETS.thumbnails, [thumbnailPath])
        : Promise.resolve(),
    ])
  }
}

/**
 * Executes the full Module 06 media upload pipeline for a single task:
 * validating -> optimising -> reserving (reusing unfinalised reservation on retry)
 * -> uploading (TUS resumable above 6 MB / videos; standard otherwise) -> finalising.
 */
export async function executeMediaUpload({
  task,
  slug = null,
  eventId = null,
  allowPhotos = true,
  allowVideos = false,
  maxPhotoBytes = MEDIA_LIMITS.maxPhotoBytes,
  maxVideoBytes = MEDIA_LIMITS.maxVideoBytes,
  abortSignal,
  onUpdate,
  releaseOnTransientError = true,
}) {
  const file = task?.file
  let mediaId = task?.mediaId || null
  let storagePath = task?.storagePath || null
  let thumbnailPath = task?.thumbnailPath || null
  let moderationStatus = task?.moderationStatus || null
  let hasUploadedMain = Boolean(task?.hasUploadedMain)
  let hasUploadedThumb = Boolean(task?.hasUploadedThumb)
  let isNewReservation = false
  let mayHavePartialRemoteObject = hasUploadedMain || hasUploadedThumb
  let finalized = false
  let released = false

  const emit = (patch) => {
    if (typeof onUpdate === 'function') {
      onUpdate(patch)
    }
  }

  const releaseNow = async () => {
    if (released || finalized || !mediaId) return
    released = true
    await releaseUploadReservation({
      mediaId,
      storagePath,
      thumbnailPath,
      removeRemoteObjects: mayHavePartialRemoteObject,
    })
    emit({
      mediaId: null,
      storagePath: null,
      thumbnailPath: null,
      hasUploadedMain: false,
      hasUploadedThumb: false,
    })
  }

  try {
    throwIfAborted(abortSignal)

    // 1. Validate MIME, extension, size, permission, and magic-byte signature
    emit({
      status: UPLOAD_TASK_STATUS.validating,
      progress: 0,
      indeterminate: true,
      error: null,
    })

    const validation = await validateMediaFile(file, {
      allowPhotos,
      allowVideos,
      maxPhotoBytes,
      maxVideoBytes,
    })
    throwIfAborted(abortSignal)

    if (!validation.ok) {
      const error = new Error(validation.error || 'This file cannot be uploaded.')
      error.code = validation.code || 'VALIDATION_FAILED'
      throw error
    }

    const mediaType = validation.mediaType
    emit({ mediaType, originalSize: file.size })

    // 2. Optimise photo (EXIF strip + thumbnail) or inspect video metadata/thumbnail
    emit({
      status: UPLOAD_TASK_STATUS.optimising,
      progress: 0,
      indeterminate: true,
    })

    let uploadBody = file
    let uploadMime = validation.mimeType
    let uploadExt = validation.extension
    let originalSize = file.size
    let optimisedSize = file.size
    let width = null
    let height = null
    let videoDuration = null
    let thumbnailBlob = null
    let thumbnailMimeType = 'image/webp'

    if (mediaType === 'photo') {
      const processed = await processPhotoFile(file, {
        signal: abortSignal,
        mimeType: validation.mimeType,
      })
      throwIfAborted(abortSignal)

      uploadBody = processed.blob || processed.file || file
      uploadMime = processed.mimeType || validation.mimeType
      uploadExt = processed.extension || validation.extension
      originalSize = processed.originalSize || file.size
      optimisedSize = processed.optimisedSize || uploadBody.size || file.size
      width = processed.width || null
      height = processed.height || null
      thumbnailBlob = processed.thumbnailBlob || null
      thumbnailMimeType = processed.thumbnailMimeType || 'image/webp'
    } else {
      const metadata = await extractVideoMetadataAndThumbnail(file)
      throwIfAborted(abortSignal)

      width = metadata.width > 0 ? metadata.width : null
      height = metadata.height > 0 ? metadata.height : null
      const durationValue = metadata.durationSeconds ?? metadata.duration
      videoDuration = Number.isFinite(Number(durationValue)) && Number(durationValue) >= 0
        ? Math.round(Number(durationValue))
        : null
      thumbnailBlob = metadata.thumbnailBlob || null
      thumbnailMimeType = metadata.thumbnailMimeType || 'image/webp'

      if (metadata.warning) {
        emit({ warning: metadata.warning })
      }
    }

    emit({ originalSize, optimisedSize })

    // 3. Reserve media row atomically under quota (skip if retrying existing reservation)
    if (!mediaId || !storagePath) {
      throwIfAborted(abortSignal)
      const reservation = await reserveMediaUpload({
        slug,
        eventId,
        mediaType,
        mimeType: uploadMime,
        expectedFileSize: optimisedSize,
        originalFilename: file.name,
        extension: uploadExt,
      })
      if (!reservation?.id || !reservation?.storage_path) {
        throw new Error('Could not reserve storage for this upload.')
      }

      mediaId = reservation.id
      storagePath = reservation.storage_path
      thumbnailPath = reservation.thumbnail_path || null
      moderationStatus = reservation.moderation_status || null
      isNewReservation = true
      hasUploadedMain = false
      hasUploadedThumb = false

      emit({
        mediaId,
        storagePath,
        thumbnailPath,
        moderationStatus,
        hasUploadedMain: false,
        hasUploadedThumb: false,
      })
    }

    throwIfAborted(abortSignal)

    // 4. Mark uploading and upload object bytes (TUS resumable above 6 MB or video)
    await markMediaUploading(mediaId)
    throwIfAborted(abortSignal)

    const useResumable = optimisedSize > MEDIA_LIMITS.tusThresholdBytes || mediaType === 'video'

    const performMainUpload = async () => {
      if (useResumable) {
        mayHavePartialRemoteObject = true
        emit({
          status: UPLOAD_TASK_STATUS.uploading,
          progress: 0,
          indeterminate: false,
        })
        await uploadObjectResumable(STORAGE_BUCKETS.media, storagePath, uploadBody, {
          contentType: uploadMime,
          abortSignal,
          onProgress: ({ percent }) => {
            emit({
              status: UPLOAD_TASK_STATUS.uploading,
              progress: percent,
              indeterminate: false,
            })
          },
        })
      } else {
        emit({
          status: UPLOAD_TASK_STATUS.uploading,
          progress: 0,
          indeterminate: true,
        })
        mayHavePartialRemoteObject = true
        await uploadObjectStandard(STORAGE_BUCKETS.media, storagePath, uploadBody, {
          contentType: uploadMime,
          upsert: true,
        })
      }
      hasUploadedMain = true
      emit({ hasUploadedMain: true })
    }

    if (!hasUploadedMain) {
      await performMainUpload()
    }

    throwIfAborted(abortSignal)

    // Best-effort thumbnail upload (never fails main media upload if thumbnail fails)
    if (
      !hasUploadedThumb &&
      thumbnailBlob &&
      thumbnailPath &&
      thumbnailBlob.size > 0 &&
      thumbnailBlob.size <= MEDIA_LIMITS.maxThumbnailBytes
    ) {
      try {
        mayHavePartialRemoteObject = true
        await uploadObjectStandard(STORAGE_BUCKETS.thumbnails, thumbnailPath, thumbnailBlob, {
          contentType: thumbnailMimeType || 'image/webp',
          upsert: true,
        })
        hasUploadedThumb = true
        emit({ hasUploadedThumb: true })
      } catch {
        hasUploadedThumb = false
      }
    }

    throwIfAborted(abortSignal)

    // 5. Idempotently verify object in storage and finalise DB record
    emit({
      status: UPLOAD_TASK_STATUS.finalising,
      progress: 100,
      indeterminate: false,
    })

    const finalizeParams = {
      mediaId,
      fileSize: optimisedSize,
      originalFileSize: originalSize,
      mimeType: uploadMime,
      width,
      height,
      videoDuration,
      hasThumbnail: hasUploadedThumb,
    }

    let finalizedItem
    try {
      finalizedItem = await finalizeMediaUpload(finalizeParams)
    } catch (finalizeError) {
      // If a previous attempt flagged hasUploadedMain but the object vanished, re-upload once.
      const missingInStorage = /could not be verified in storage/i.test(
        String(finalizeError?.message || ''),
      )
      if (!isNewReservation && missingInStorage) {
        hasUploadedMain = false
        emit({ hasUploadedMain: false })
        await performMainUpload()
        throwIfAborted(abortSignal)
        finalizedItem = await finalizeMediaUpload(finalizeParams)
      } else {
        throw finalizeError
      }
    }

    finalized = true
    const finalModeration = finalizedItem?.moderation_status ?? moderationStatus ?? null

    emit({
      status: UPLOAD_TASK_STATUS.completed,
      progress: 100,
      indeterminate: false,
      moderationStatus: finalModeration,
      finalizedItem,
      error: null,
    })

    return finalizedItem
  } catch (error) {
    const aborted = isAbortError(error, abortSignal)
    const transient = !aborted && isTransientUploadError(error)

    if (!finalized && mediaId && (aborted || !transient || releaseOnTransientError)) {
      await releaseNow()
    }

    if (aborted) {
      throw createAbortError()
    }

    throw error
  }
}
