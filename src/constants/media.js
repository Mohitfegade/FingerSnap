/**
 * Central configuration for FingerSnap Module 06 cloud media storage,
 * validation limits, image optimisation, and upload queue behavior.
 */

export const STORAGE_BUCKETS = {
  media: 'event-media',
  thumbnails: 'event-thumbnails',
  covers: 'event-covers',
}

export const COVER_PREFIX = 'cover:'
export const PRESET_PREFIX = 'preset:'

export const MEDIA_LIMITS = {
  maxPhotoBytes: 15 * 1024 * 1024, // 15 MB
  maxVideoBytes: 50 * 1024 * 1024, // 50 MB (or lower Supabase bucket limit)
  maxCoverBytes: 10 * 1024 * 1024, // 10 MB source cover before optimisation
  maxCoverStoredBytes: 5 * 1024 * 1024, // 5 MB optimised cover bucket limit
  maxThumbnailBytes: 2 * 1024 * 1024, // 2 MB thumbnail bucket limit
  maxBatchFiles: 20,
  maxConcurrentUploads: 3,
  maxAutoRetries: 2,
  tusThresholdBytes: 6 * 1024 * 1024, // Switch to TUS resumable upload above 6 MB
  tusChunkSizeBytes: 6 * 1024 * 1024, // Supabase Storage recommended 6 MB chunk size
  maxPhotoLongEdge: 2560,
  photoQuality: 0.87,
  thumbnailLongEdge: 480,
  thumbnailQuality: 0.78,
  coverMaxWidth: 1920,
  coverMaxHeight: 1200,
  coverQuality: 0.84,
  signedUrlTtlSeconds: 900, // 15 minutes
  signedUrlRefreshBufferMs: 60_000, // Refresh cached URLs 1 min before expiry
  galleryPageSize: 24,
  minDimensionPx: 16,
  maxPhotoDimensionPx: 12000,
  maxVideoDurationSeconds: 600, // 10 min safety cap
}

export const ALLOWED_PHOTO_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

export const ALLOWED_PHOTO_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp']

export const ALLOWED_VIDEO_MIMES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
]

export const ALLOWED_VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov']

export const ALLOWED_COVER_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

export const UNSUPPORTED_HINT_EXTENSIONS = ['heic', 'heif', 'avif', 'svg', 'gif', 'bmp', 'tiff']

export const PHOTO_ACCEPT_ATTR = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
export const VIDEO_ACCEPT_ATTR = '.mp4,.webm,.mov,video/mp4,video/webm,video/quicktime'
export const PHOTO_AND_VIDEO_ACCEPT_ATTR = `${PHOTO_ACCEPT_ATTR},${VIDEO_ACCEPT_ATTR}`
export const COVER_ACCEPT_ATTR = PHOTO_ACCEPT_ATTR

export const MODULE_06_MIGRATION_FILE = '20261226000004_module06_media_storage.sql'

/**
 * Fallback display defaults matching seeded `event_plans` Free row.
 * Actual limits are always enforced server-side from PostgreSQL `event_plans`.
 */
export const DEFAULT_FREE_PLAN_LIMITS = {
  plan_id: 'free',
  plan_name: 'Free',
  photo_limit: 30,
  video_limit: 0,
  storage_limit_bytes: 157286400, // 150 MB
}

export const UPLOAD_TASK_STATUS = {
  queued: 'queued',
  validating: 'validating',
  optimising: 'optimising',
  uploading: 'uploading',
  finalising: 'finalising',
  completed: 'completed',
  failed: 'failed',
  cancelled: 'cancelled',
}

export const MODERATION_STATUS = {
  pending: 'pending',
  approved: 'approved',
  rejected: 'rejected',
}
