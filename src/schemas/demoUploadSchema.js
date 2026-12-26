import { z } from 'zod'

export const MAX_DEMO_FILE_BYTES = 25 * 1024 * 1024 // 25 MB per local demo file

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
])

const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime'])

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|gif|heic|heif|mp4|webm|mov)$/i

export const demoUploadSchema = z.object({
  uploaderName: z
    .string()
    .trim()
    .min(2, 'Enter a short display name (at least 2 characters).')
    .max(32, 'Display name must be 32 characters or fewer.'),
  caption: z
    .string()
    .trim()
    .max(120, 'Keep captions under 120 characters.')
    .optional()
    .or(z.literal('')),
})

export function isSupportedMediaFile(file) {
  if (!file) return false
  const mime = String(file.type || '').toLowerCase()
  if (ALLOWED_IMAGE_TYPES.has(mime) || ALLOWED_VIDEO_TYPES.has(mime)) return true
  if (!mime && ALLOWED_EXTENSIONS.test(String(file.name || ''))) return true
  return false
}

export function isVideoMediaFile(file) {
  if (!file) return false
  const mime = String(file.type || '').toLowerCase()
  if (ALLOWED_VIDEO_TYPES.has(mime)) return true
  return /\.(mp4|webm|mov)$/i.test(String(file.name || ''))
}
