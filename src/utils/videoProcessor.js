import { MEDIA_LIMITS } from '../constants/media.js'
import { createObjectUrlSafe, revokeObjectUrlSafe } from './imageProcessor.js'

const CODEC_UNAVAILABLE_WARNING =
  'This browser could not preview the video codec. Playback compatibility may vary across devices.'
const THUMBNAIL_FAILED_WARNING =
  'Could not generate a video preview thumbnail in this browser.'

function waitForMediaEvent(video, eventName, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false
    let timer = null

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      video.removeEventListener(eventName, onSuccess)
      video.removeEventListener('error', onError)
    }

    const onSuccess = () => {
      if (settled) return
      settled = true
      cleanup()
      resolve()
    }

    const onError = () => {
      if (settled) return
      settled = true
      cleanup()
      const err = new Error('Video could not be decoded in this browser.')
      err.code = 'VIDEO_DECODE_ERROR'
      reject(err)
    }

    timer = setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      const err = new Error(`Timed out waiting for video ${eventName}.`)
      err.code = 'VIDEO_TIMEOUT'
      reject(err)
    }, timeoutMs)

    video.addEventListener(eventName, onSuccess, { once: true })
    video.addEventListener('error', onError, { once: true })
  })
}

function encodeCanvasBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob || null), mimeType, quality)
    } catch {
      resolve(null)
    }
  })
}

async function captureVideoFrameThumbnail(video, width, height) {
  if (typeof document === 'undefined' || width <= 0 || height <= 0) {
    return {
      thumbnailBlob: null,
      thumbnailMimeType: null,
      thumbnailExtension: null,
    }
  }

  const scale = Math.min(1, MEDIA_LIMITS.thumbnailLongEdge / Math.max(width, height))
  const thumbWidth = Math.max(1, Math.round(width * scale))
  const thumbHeight = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = thumbWidth
  canvas.height = thumbHeight

  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return {
        thumbnailBlob: null,
        thumbnailMimeType: null,
        thumbnailExtension: null,
      }
    }

    ctx.drawImage(video, 0, 0, thumbWidth, thumbHeight)

    let blob = await encodeCanvasBlob(canvas, 'image/webp', MEDIA_LIMITS.thumbnailQuality)
    let mimeType = 'image/webp'
    let extension = 'webp'

    // Fallback to JPEG when WebP is unavailable or silently converted to PNG.
    if (!blob || blob.type !== 'image/webp') {
      blob = await encodeCanvasBlob(canvas, 'image/jpeg', MEDIA_LIMITS.thumbnailQuality)
      mimeType = 'image/jpeg'
      extension = 'jpg'
    }

    if (!blob) {
      return {
        thumbnailBlob: null,
        thumbnailMimeType: null,
        thumbnailExtension: null,
      }
    }

    return {
      thumbnailBlob: blob,
      thumbnailMimeType: blob.type || mimeType,
      thumbnailExtension: (blob.type || mimeType) === 'image/webp' ? 'webp' : extension,
    }
  } catch {
    return {
      thumbnailBlob: null,
      thumbnailMimeType: null,
      thumbnailExtension: null,
    }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

/**
 * Inspect video metadata (`width`, `height`, `duration`) and capture a `<= 480px`
 * WebP (JPEG fallback) poster thumbnail via a detached `<video>` element.
 * Handles unsupported codecs, seek failures, and timeouts gracefully, and always
 * cleans up the video element and temporary object URL in `finally`.
 */
export async function extractVideoMetadataAndThumbnail(
  file,
  { maxDurationSeconds = MEDIA_LIMITS.maxVideoDurationSeconds, timeoutMs = 8000 } = {},
) {
  if (typeof document === 'undefined') {
    return {
      width: 0,
      height: 0,
      duration: 0,
      durationSeconds: 0,
      thumbnailBlob: null,
      thumbnailMimeType: null,
      thumbnailExtension: null,
      canPlay: false,
      warning: CODEC_UNAVAILABLE_WARNING,
    }
  }

  const objectUrl = createObjectUrlSafe(file)
  if (!objectUrl) {
    return {
      width: 0,
      height: 0,
      duration: 0,
      durationSeconds: 0,
      thumbnailBlob: null,
      thumbnailMimeType: null,
      thumbnailExtension: null,
      canPlay: false,
      warning: CODEC_UNAVAILABLE_WARNING,
    }
  }

  const video = document.createElement('video')
  video.preload = 'metadata'
  video.muted = true
  video.playsInline = true
  video.setAttribute('muted', '')
  video.setAttribute('playsinline', '')

  const startTime = Date.now()

  try {
    const metadataPromise = waitForMediaEvent(video, 'loadedmetadata', timeoutMs)
    video.src = objectUrl
    await metadataPromise

    const rawDuration = video.duration
    const width = video.videoWidth || 0
    const height = video.videoHeight || 0
    const hasPlayableMetadata =
      Number.isFinite(rawDuration) && rawDuration > 0 && width > 0 && height > 0

    if (!hasPlayableMetadata) {
      return {
        width,
        height,
        duration: Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : 0,
        durationSeconds:
          Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : 0,
        thumbnailBlob: null,
        thumbnailMimeType: null,
        thumbnailExtension: null,
        canPlay: false,
        warning: CODEC_UNAVAILABLE_WARNING,
      }
    }

    const durationSeconds = Math.round(rawDuration)
    if (maxDurationSeconds > 0 && rawDuration > maxDurationSeconds) {
      const err = new Error(
        `Video is too long (${durationSeconds}s). Maximum allowed duration is ${maxDurationSeconds}s.`,
      )
      err.code = 'VIDEO_TOO_LONG'
      throw err
    }

    const elapsedMs = Date.now() - startTime
    const remainingMs = Math.max(1500, timeoutMs - elapsedMs)
    const seekTarget = Math.min(0.5, rawDuration * 0.2)

    try {
      const seekPromise = waitForMediaEvent(video, 'seeked', remainingMs)
      video.currentTime = seekTarget
      await seekPromise

      // Ensure frame data is decoded before drawing (especially on mobile Safari).
      if (video.readyState < 2) {
        await waitForMediaEvent(video, 'loadeddata', 1500).catch(() => {})
      }

      const thumb = await captureVideoFrameThumbnail(video, width, height)
      if (!thumb.thumbnailBlob) {
        return {
          width,
          height,
          duration: durationSeconds,
          durationSeconds,
          thumbnailBlob: null,
          thumbnailMimeType: null,
          thumbnailExtension: null,
          canPlay: true,
          warning: THUMBNAIL_FAILED_WARNING,
        }
      }

      return {
        width,
        height,
        duration: durationSeconds,
        durationSeconds,
        thumbnailBlob: thumb.thumbnailBlob,
        thumbnailMimeType: thumb.thumbnailMimeType,
        thumbnailExtension: thumb.thumbnailExtension,
        canPlay: true,
        warning: null,
      }
    } catch {
      return {
        width,
        height,
        duration: durationSeconds,
        durationSeconds,
        thumbnailBlob: null,
        thumbnailMimeType: null,
        thumbnailExtension: null,
        canPlay: true,
        warning: THUMBNAIL_FAILED_WARNING,
      }
    }
  } catch (err) {
    if (err?.code === 'VIDEO_TOO_LONG') {
      throw err
    }
    return {
      width: 0,
      height: 0,
      duration: 0,
      durationSeconds: 0,
      thumbnailBlob: null,
      thumbnailMimeType: null,
      thumbnailExtension: null,
      canPlay: false,
      warning: CODEC_UNAVAILABLE_WARNING,
    }
  } finally {
    try {
      video.pause()
    } catch {
      // Ignore cleanup errors on detached media elements
    }
    try {
      video.removeAttribute('src')
      video.load()
    } catch {
      // Ignore cleanup errors on detached media elements
    }
    revokeObjectUrlSafe(objectUrl)
  }
}
