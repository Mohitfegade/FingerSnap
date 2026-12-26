import {
  ALLOWED_COVER_MIMES,
  ALLOWED_PHOTO_EXTENSIONS,
  ALLOWED_PHOTO_MIMES,
  ALLOWED_VIDEO_EXTENSIONS,
  ALLOWED_VIDEO_MIMES,
  MEDIA_LIMITS,
  UNSUPPORTED_HINT_EXTENSIONS,
} from '../constants/media.js'

const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
])

const AVIF_BRANDS = new Set(['avif', 'avis'])
const AUDIO_MP4_BRANDS = new Set(['m4a ', 'm4b ', 'm4p '])

const MIME_TO_EXTENSION = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
}

/**
 * Return the lowercase file extension without a leading dot.
 * Handles directory prefixes and ignores dotfiles like `.gitignore`.
 */
export function getFileExtension(filename) {
  if (typeof filename !== 'string') return ''
  const trimmed = filename.trim()
  if (!trimmed) return ''
  const lastSlash = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  const base = lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed
  const lastDot = base.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === base.length - 1) return ''
  return base.slice(lastDot + 1).toLowerCase()
}

/**
 * Format a byte count into a human-readable string (`'0 B'`, `'420 KB'`, `'2.4 MB'`).
 */
export function formatBytes(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  if (value < 1024) return `${Math.round(value)} B`
  const kb = value / 1024
  if (kb < 1024) {
    const roundedKb = Math.round(kb)
    if (roundedKb >= 1024) return '1.0 MB'
    return `${roundedKb} KB`
  }
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  const gb = mb / 1024
  return `${gb.toFixed(2)} GB`
}

/**
 * Format duration in seconds into `'0:14'`, `'1:05'`, or `'1:02:03'`.
 * Returns `''` for null, undefined, negative, or non-finite values.
 */
export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || seconds === '') return ''
  const value = Number(seconds)
  if (!Number.isFinite(value) || value < 0) return ''
  const total = Math.round(value)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

/**
 * Generate a lightweight duplicate detection key from File metadata.
 */
export function getDuplicateFingerprint(file) {
  const name = file?.name ?? ''
  const size = file?.size ?? 0
  const lastModified = file?.lastModified ?? 0
  return `${name}::${size}::${lastModified}`
}

function readAscii(bytes, start, end) {
  let out = ''
  const limit = Math.min(end, bytes.length)
  for (let i = start; i < limit; i += 1) {
    out += String.fromCharCode(bytes[i])
  }
  return out
}

function stripLeadingBomAndWhitespace(ascii) {
  let start = 0
  if (
    ascii.length >= 3 &&
    ascii.charCodeAt(0) === 0xef &&
    ascii.charCodeAt(1) === 0xbb &&
    ascii.charCodeAt(2) === 0xbf
  ) {
    start = 3
  }
  while (start < ascii.length && ascii.charCodeAt(start) <= 0x20) {
    start += 1
  }
  return ascii.slice(start)
}

function startsWithBytes(bytes, signature) {
  if (bytes.length < signature.length) return false
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) return false
  }
  return true
}

/**
 * Inspect the first 16 bytes of a file and classify valid media signatures
 * vs. explicitly blocked/dangerous or unsupported binary formats.
 */
async function inspectFileSignature(file) {
  if (!file || typeof file.slice !== 'function') {
    return { mime: null, dangerous: false, detectedType: null }
  }

  let buffer
  try {
    buffer = await file.slice(0, 16).arrayBuffer()
  } catch {
    return { mime: null, dangerous: false, detectedType: null }
  }

  const bytes = new Uint8Array(buffer)
  if (bytes.length === 0) {
    return { mime: null, dangerous: false, detectedType: null }
  }

  // JPEG: FF D8 FF
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { mime: 'image/jpeg', dangerous: false, detectedType: 'jpeg' }
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mime: 'image/png', dangerous: false, detectedType: 'png' }
  }

  // WebP: RIFF (0..3) + WEBP (8..11)
  if (bytes.length >= 12 && readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 12) === 'WEBP') {
    return { mime: 'image/webp', dangerous: false, detectedType: 'webp' }
  }

  // WebM / EBML: 1A 45 DF A3
  if (startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { mime: 'video/webm', dangerous: false, detectedType: 'webm' }
  }

  // ISO BMFF (MP4 / MOV / HEIC / AVIF): `ftyp` at bytes 4..7
  if (bytes.length >= 12 && readAscii(bytes, 4, 8) === 'ftyp') {
    const brandRaw = readAscii(bytes, 8, 12).toLowerCase()
    if (HEIC_BRANDS.has(brandRaw)) {
      return { mime: null, dangerous: false, detectedType: 'heic' }
    }
    if (AVIF_BRANDS.has(brandRaw)) {
      return { mime: null, dangerous: false, detectedType: 'avif' }
    }
    if (AUDIO_MP4_BRANDS.has(brandRaw)) {
      return { mime: null, dangerous: false, detectedType: 'audio-mp4' }
    }
    if (brandRaw === 'qt  ') {
      return { mime: 'video/quicktime', dangerous: false, detectedType: 'quicktime' }
    }
    return { mime: 'video/mp4', dangerous: false, detectedType: 'mp4' }
  }

  // Unsupported raster image formats
  const ascii = readAscii(bytes, 0, bytes.length)
  if (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) {
    return { mime: null, dangerous: false, detectedType: 'gif' }
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return { mime: null, dangerous: false, detectedType: 'bmp' }
  }
  if (
    startsWithBytes(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    startsWithBytes(bytes, [0x4d, 0x4d, 0x00, 0x2a])
  ) {
    return { mime: null, dangerous: false, detectedType: 'tiff' }
  }

  // Explicitly detect & reject executables / scripts / archives / PDFs
  if (startsWithBytes(bytes, [0x4d, 0x5a])) {
    return { mime: null, dangerous: true, detectedType: 'executable-mz' }
  }
  if (startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    return { mime: null, dangerous: true, detectedType: 'executable-elf' }
  }
  if (
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return { mime: null, dangerous: true, detectedType: 'executable-macho' }
  }
  if (startsWithBytes(bytes, [0x23, 0x21])) {
    return { mime: null, dangerous: true, detectedType: 'script-shebang' }
  }
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    return { mime: null, dangerous: true, detectedType: 'archive-zip' }
  }
  if (ascii.startsWith('%PDF')) {
    return { mime: null, dangerous: true, detectedType: 'pdf' }
  }

  // Explicitly detect & reject SVG / XML / HTML / script payloads
  const textHead = stripLeadingBomAndWhitespace(ascii).toLowerCase()
  if (textHead.startsWith('<svg')) {
    return { mime: null, dangerous: true, detectedType: 'svg' }
  }
  if (textHead.startsWith('<?xml')) {
    return { mime: null, dangerous: true, detectedType: 'xml' }
  }
  if (
    textHead.startsWith('<!doc') ||
    textHead.startsWith('<html') ||
    textHead.startsWith('<head') ||
    textHead.startsWith('<body') ||
    textHead.startsWith('<scri') ||
    textHead.startsWith('<ifra')
  ) {
    return { mime: null, dangerous: true, detectedType: 'html' }
  }
  if (
    textHead.startsWith('import ') ||
    textHead.startsWith('export ') ||
    textHead.startsWith('function') ||
    textHead.startsWith('const ') ||
    textHead.startsWith('let ') ||
    textHead.startsWith('var ') ||
    textHead.startsWith('window.') ||
    textHead.startsWith('document.') ||
    textHead.startsWith('//') ||
    textHead.startsWith('/*')
  ) {
    return { mime: null, dangerous: true, detectedType: 'javascript' }
  }

  return { mime: null, dangerous: false, detectedType: null }
}

/**
 * Perform an async magic-byte check on the first 16 bytes of a file.
 * Returns the detected safe media MIME type (`image/jpeg`, `image/png`,
 * `image/webp`, `video/mp4`, `video/quicktime`, `video/webm`) or `null`
 * for unknown, unsupported, or rejected/dangerous signatures.
 */
export async function detectFileSignature(file) {
  const result = await inspectFileSignature(file)
  return result.mime
}

/**
 * Classify a File as `'photo'`, `'video'`, or `null` using MIME and extension safely.
 * Explicitly rejects SVG, GIF, HEIC/HEIF, AVIF, BMP, TIFF, and unknown types.
 */
export function classifyMediaFile(file) {
  if (!file) return null
  const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : ''
  const ext = getFileExtension(file.name)

  if (ext && UNSUPPORTED_HINT_EXTENSIONS.includes(ext)) {
    return null
  }

  if (ALLOWED_PHOTO_MIMES.includes(mime)) {
    if (ext && !ALLOWED_PHOTO_EXTENSIONS.includes(ext)) return null
    return 'photo'
  }

  if (ALLOWED_VIDEO_MIMES.includes(mime)) {
    if (ext && !ALLOWED_VIDEO_EXTENSIONS.includes(ext)) return null
    return 'video'
  }

  // Some mobile browsers omit MIME or fall back to octet-stream for valid media files.
  if (!mime || mime === 'application/octet-stream') {
    if (ALLOWED_PHOTO_EXTENSIONS.includes(ext)) return 'photo'
    if (ALLOWED_VIDEO_EXTENSIONS.includes(ext)) return 'video'
  }

  return null
}

function getUnsupportedFormatMessage(ext, mime, allowVideos) {
  if (ext === 'heic' || ext === 'heif' || mime === 'image/heic' || mime === 'image/heif') {
    return 'HEIC/HEIF photos cannot be converted in the browser. Please export or share them as JPG, PNG, or WebP.'
  }
  if (ext === 'svg' || mime === 'image/svg+xml') {
    return 'SVG files are not allowed for security reasons. Please upload a JPG, PNG, or WebP image.'
  }
  if (ext === 'gif' || mime === 'image/gif') {
    return 'GIF files are not supported. Please upload a JPG, PNG, or WebP image.'
  }
  if (ext === 'avif' || mime === 'image/avif') {
    return 'AVIF files are not supported yet. Please upload a JPG, PNG, or WebP image.'
  }
  if (ext === 'bmp' || mime === 'image/bmp' || ext === 'tiff' || mime === 'image/tiff') {
    return `${ext ? ext.toUpperCase() : 'This image format'} is not supported. Please convert it to JPG, PNG, or WebP.`
  }
  return allowVideos
    ? 'Unsupported file type. Please choose a JPG, PNG, or WebP photo, or an MP4, WebM, or MOV video.'
    : 'Unsupported file type. Please choose a JPG, PNG, or WebP photo.'
}

function buildCanonicalExtension(signatureMime, fallbackExt) {
  if (signatureMime === 'image/jpeg' && fallbackExt === 'jpeg') return 'jpeg'
  return MIME_TO_EXTENSION[signatureMime] || fallbackExt || ''
}

/**
 * Validate a photo or video file against type, size, permission, and magic-byte rules.
 */
export async function validateMediaFile(
  file,
  {
    allowPhotos = true,
    allowVideos = false,
    maxPhotoBytes = MEDIA_LIMITS.maxPhotoBytes,
    maxVideoBytes = MEDIA_LIMITS.maxVideoBytes,
  } = {},
) {
  if (!file || typeof file.size !== 'number') {
    return {
      ok: false,
      mediaType: null,
      mimeType: null,
      extension: '',
      error: 'No file selected.',
      code: 'MISSING_FILE',
    }
  }

  const ext = getFileExtension(file.name)
  const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : ''

  if (file.size === 0) {
    return {
      ok: false,
      mediaType: classifyMediaFile(file),
      mimeType: mime || null,
      extension: ext,
      error: 'This file is empty and cannot be uploaded.',
      code: 'EMPTY_FILE',
    }
  }

  if (
    ext === 'heic' ||
    ext === 'heif' ||
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    ext === 'svg' ||
    mime === 'image/svg+xml' ||
    UNSUPPORTED_HINT_EXTENSIONS.includes(ext)
  ) {
    return {
      ok: false,
      mediaType: null,
      mimeType: mime || null,
      extension: ext,
      error: getUnsupportedFormatMessage(ext, mime, allowVideos),
      code: 'UNSUPPORTED_FORMAT',
    }
  }

  const mediaType = classifyMediaFile(file)
  if (!mediaType) {
    return {
      ok: false,
      mediaType: null,
      mimeType: mime || null,
      extension: ext,
      error: getUnsupportedFormatMessage(ext, mime, allowVideos),
      code: 'UNSUPPORTED_FORMAT',
    }
  }

  if (mediaType === 'photo' && !allowPhotos) {
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error: 'Photo uploads are not enabled for this event.',
      code: 'PHOTO_NOT_ALLOWED',
    }
  }

  if (mediaType === 'video' && !allowVideos) {
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error: 'Video uploads are not included on this event plan.',
      code: 'VIDEO_NOT_ALLOWED',
    }
  }

  const maxBytes = mediaType === 'video' ? maxVideoBytes : maxPhotoBytes
  if (file.size > maxBytes) {
    const label = mediaType === 'video' ? 'Video' : 'Photo'
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error: `${label} is too large (${formatBytes(file.size)}). Maximum allowed size is ${formatBytes(maxBytes)}.`,
      code: 'FILE_TOO_LARGE',
    }
  }

  const signature = await inspectFileSignature(file)

  if (signature.detectedType === 'heic') {
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error:
        'This file is actually HEIC/HEIF, which cannot be converted in the browser. Please export it as JPG, PNG, or WebP.',
      code: 'INVALID_SIGNATURE',
    }
  }

  if (signature.dangerous) {
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error: 'This file contains an unsupported or unsafe format and cannot be uploaded.',
      code: 'INVALID_SIGNATURE',
    }
  }

  if (!signature.mime) {
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error: 'File contents do not match a valid image or video format.',
      code: 'INVALID_SIGNATURE',
    }
  }

  if (mediaType === 'photo' && !ALLOWED_PHOTO_MIMES.includes(signature.mime)) {
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error: 'File contents do not match a valid JPG, PNG, or WebP image.',
      code: 'INVALID_SIGNATURE',
    }
  }

  if (mediaType === 'video' && !ALLOWED_VIDEO_MIMES.includes(signature.mime)) {
    return {
      ok: false,
      mediaType,
      mimeType: mime || null,
      extension: ext,
      error: 'File contents do not match a valid MP4, WebM, or MOV video.',
      code: 'INVALID_SIGNATURE',
    }
  }

  // For photos, reject declared MIME mismatches (e.g. JPEG bytes disguised as PNG).
  // For videos, MP4/MOV containers share `ftyp` brands across extensions, so any allowed video MIME passes.
  if (mediaType === 'photo' && ALLOWED_PHOTO_MIMES.includes(mime) && mime !== signature.mime) {
    return {
      ok: false,
      mediaType,
      mimeType: mime,
      extension: ext,
      error: 'File contents do not match the declared image type.',
      code: 'INVALID_SIGNATURE',
    }
  }

  return {
    ok: true,
    mediaType,
    mimeType: signature.mime,
    extension: buildCanonicalExtension(signature.mime, ext),
    error: null,
    code: null,
  }
}

/**
 * Validate an event cover image (JPG/PNG/WebP only, `<= MEDIA_LIMITS.maxCoverBytes`, verified signature).
 */
export async function validateCoverFile(file) {
  const result = await validateMediaFile(file, {
    allowPhotos: true,
    allowVideos: false,
    maxPhotoBytes: MEDIA_LIMITS.maxCoverBytes,
  })

  if (!result.ok) {
    const error =
      result.code === 'VIDEO_NOT_ALLOWED'
        ? 'Cover images must be JPG, PNG, or WebP photos.'
        : result.error
    return {
      ok: false,
      mimeType: result.mimeType,
      extension: result.extension,
      error,
      code: result.code,
    }
  }

  if (!ALLOWED_COVER_MIMES.includes(result.mimeType)) {
    return {
      ok: false,
      mimeType: result.mimeType,
      extension: result.extension,
      error: 'Cover images must be JPG, PNG, or WebP photos.',
      code: 'UNSUPPORTED_FORMAT',
    }
  }

  return {
    ok: true,
    mimeType: result.mimeType,
    extension: result.extension,
    error: null,
    code: null,
  }
}
