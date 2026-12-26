import imageCompression from 'browser-image-compression'
import { MEDIA_LIMITS } from '../constants/media.js'

let cachedWebPSupport = null

/**
 * Safely create a temporary blob object URL.
 */
export function createObjectUrlSafe(blobOrFile) {
  if (!blobOrFile) return null
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null
  }
  try {
    return URL.createObjectURL(blobOrFile)
  } catch {
    return null
  }
}

/**
 * Safely revoke a temporary blob object URL.
 */
export function revokeObjectUrlSafe(url) {
  if (typeof url !== 'string' || !url.startsWith('blob:')) return
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return
  }
  try {
    URL.revokeObjectURL(url)
  } catch {
    // Ignore revoke failures for already-released URLs
  }
}

function supportsCanvasWebP() {
  if (cachedWebPSupport !== null) return cachedWebPSupport
  if (typeof document === 'undefined') {
    cachedWebPSupport = false
    return false
  }
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    cachedWebPSupport = canvas.toDataURL('image/webp').startsWith('data:image/webp')
    canvas.width = 0
    canvas.height = 0
  } catch {
    cachedWebPSupport = false
  }
  return cachedWebPSupport
}

function getExtensionForMime(mimeType) {
  if (mimeType === 'image/webp') return 'webp'
  if (mimeType === 'image/png') return 'png'
  return 'jpg'
}

function replaceFilenameExtension(filename, extension) {
  const base = typeof filename === 'string' && filename.trim() ? filename.trim() : 'photo'
  const lastDot = base.lastIndexOf('.')
  const stem = lastDot > 0 ? base.slice(0, lastDot) : base
  return `${stem}.${extension}`
}

function releaseCanvas(canvas) {
  if (!canvas) return
  canvas.width = 0
  canvas.height = 0
}

function isAbortError(error) {
  return error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    const err = new Error('Image processing was cancelled.')
    err.name = 'AbortError'
    throw err
  }
}

/**
 * Check whether a JPEG file contains an APP1 Exif header (orientation, GPS, camera metadata).
 */
async function jpegHasExifMetadata(file) {
  if (!file || typeof file.slice !== 'function') return false
  try {
    const buffer = await file.slice(0, 65536).arrayBuffer()
    const bytes = new Uint8Array(buffer)
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false

    let offset = 2
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break
      const marker = bytes[offset + 1]
      // Start of scan or end of image — no more metadata headers follow
      if (marker === 0xda || marker === 0xd9) break
      // Standalone markers without length
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2
        continue
      }
      const segmentLength = (bytes[offset + 2] << 8) | bytes[offset + 3]
      if (segmentLength < 2) break
      if (marker === 0xe1 && offset + 10 <= bytes.length) {
        const isExif =
          bytes[offset + 4] === 0x45 && // E
          bytes[offset + 5] === 0x78 && // x
          bytes[offset + 6] === 0x69 && // i
          bytes[offset + 7] === 0x66 && // f
          bytes[offset + 8] === 0x00 &&
          bytes[offset + 9] === 0x00
        if (isExif) return true
      }
      offset += 2 + segmentLength
    }
  } catch {
    // Fall back conservatively when header scanning fails
  }
  return false
}

/**
 * Decode a Blob/File using `createImageBitmap` (with HTMLImageElement fallback)
 * and verify its dimensions. Caller MUST call `decoded.close()` in `finally`.
 */
async function decodeImageSource(blobOrFile) {
  if (typeof createImageBitmap === 'function') {
    let bitmap = null
    try {
      try {
        bitmap = await createImageBitmap(blobOrFile, { imageOrientation: 'from-image' })
      } catch {
        bitmap = await createImageBitmap(blobOrFile)
      }
      const width = bitmap.width
      const height = bitmap.height
      if (!width || !height) {
        bitmap.close?.()
        throw new Error('Could not read image dimensions. The file may be corrupted.')
      }
      return {
        source: bitmap,
        width,
        height,
        close: () => {
          try {
            bitmap?.close?.()
          } catch {
            // Ignore already-closed bitmaps
          }
        },
      }
    } catch {
      try {
        bitmap?.close?.()
      } catch {
        // Ignore cleanup errors
      }
      // Fall through to HTMLImageElement fallback before throwing
    }
  }

  const objectUrl = createObjectUrlSafe(blobOrFile)
  if (!objectUrl || typeof Image === 'undefined') {
    revokeObjectUrlSafe(objectUrl)
    throw new Error('Could not decode this image. The file may be corrupted or unsupported.')
  }

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.decoding = 'async'
      el.onload = () => resolve(el)
      el.onerror = () =>
        reject(new Error('Could not decode this image. The file may be corrupted or unsupported.'))
      el.src = objectUrl
    })
    const width = img.naturalWidth || img.width
    const height = img.naturalHeight || img.height
    if (!width || !height) {
      throw new Error('Could not read image dimensions. The file may be corrupted.')
    }
    return {
      source: img,
      width,
      height,
      close: () => {
        img.src = ''
      },
    }
  } finally {
    revokeObjectUrlSafe(objectUrl)
  }
}

function assertValidDimensions(width, height) {
  if (width < MEDIA_LIMITS.minDimensionPx || height < MEDIA_LIMITS.minDimensionPx) {
    throw new Error(
      `Image is too small (${width}×${height}). Minimum size is ${MEDIA_LIMITS.minDimensionPx}×${MEDIA_LIMITS.minDimensionPx} pixels.`,
    )
  }
  if (width > MEDIA_LIMITS.maxPhotoDimensionPx || height > MEDIA_LIMITS.maxPhotoDimensionPx) {
    throw new Error(
      `Image resolution is too large (${width}×${height}). Maximum allowed dimension is ${MEDIA_LIMITS.maxPhotoDimensionPx} pixels.`,
    )
  }
}

/**
 * Sample a downscaled version of a PNG image to detect whether any pixels have transparency.
 */
function detectPngTransparency(source, width, height) {
  if (typeof document === 'undefined') return true
  const maxSample = 128
  const scale = Math.min(1, maxSample / Math.max(width, height))
  const sampleWidth = Math.max(1, Math.round(width * scale))
  const sampleHeight = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = sampleWidth
  canvas.height = sampleHeight

  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return true
    ctx.clearRect(0, 0, sampleWidth, sampleHeight)
    ctx.drawImage(source, 0, 0, sampleWidth, sampleHeight)
    const { data } = ctx.getImageData(0, 0, sampleWidth, sampleHeight)
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return true
    }
    return false
  } catch {
    // Preserve PNG conservatively if canvas sampling fails
    return true
  } finally {
    releaseCanvas(canvas)
  }
}

function encodeCanvasBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode processed image.'))
          return
        }
        resolve(blob)
      },
      mimeType,
      quality,
    )
  })
}

async function canvasToBlobWithFallback(canvas, preferredMime, quality) {
  const canUseWebP = preferredMime === 'image/webp' && supportsCanvasWebP()
  const targetMime =
    preferredMime === 'image/webp' && !canUseWebP ? 'image/jpeg' : preferredMime

  let blob = await encodeCanvasBlob(canvas, targetMime, quality)
  // Some browsers ignore `image/webp` in `toBlob` and silently output PNG.
  if (targetMime === 'image/webp' && blob.type !== 'image/webp') {
    blob = await encodeCanvasBlob(canvas, 'image/jpeg', quality)
  }

  const finalMime = blob.type || targetMime
  return {
    blob,
    mimeType: finalMime,
    extension: getExtensionForMime(finalMime),
  }
}

async function renderScaledBlob(source, sourceWidth, sourceHeight, maxLongEdge, preferredMime, quality) {
  const scale = Math.min(1, maxLongEdge / Math.max(sourceWidth, sourceHeight))
  const width = Math.max(1, Math.round(sourceWidth * scale))
  const height = Math.max(1, Math.round(sourceHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    if (preferredMime === 'image/jpeg' || (preferredMime === 'image/webp' && !supportsCanvasWebP())) {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, width, height)
    }
    ctx.drawImage(source, 0, 0, width, height)
    const encoded = await canvasToBlobWithFallback(canvas, preferredMime, quality)
    return { ...encoded, width, height }
  } finally {
    releaseCanvas(canvas)
  }
}

async function runImageCompression(file, options) {
  try {
    return await imageCompression(file, { ...options, useWebWorker: true })
  } catch (err) {
    if (isAbortError(err) || options.signal?.aborted) throw err
    // Retry on the main thread when the web worker cannot load (e.g., strict CSP / offline).
    return imageCompression(file, { ...options, useWebWorker: false })
  }
}

/**
 * Decode, validate, optimise, strip EXIF/location metadata, and generate a thumbnail for a photo.
 * Preserves PNG transparency when alpha pixels are present and avoids upscaling.
 */
export async function processPhotoFile(file, options = {}) {
  if (!file) {
    throw new Error('No image file provided for processing.')
  }

  const maxLongEdge = options.maxLongEdge ?? MEDIA_LIMITS.maxPhotoLongEdge
  const quality = options.quality ?? MEDIA_LIMITS.photoQuality
  const thumbnailLongEdge = options.thumbnailLongEdge ?? MEDIA_LIMITS.thumbnailLongEdge
  const thumbnailQuality = options.thumbnailQuality ?? MEDIA_LIMITS.thumbnailQuality
  const signal = options.signal

  throwIfAborted(signal)

  // Verify the image actually decodes before running compression.
  const originalDecoded = await decodeImageSource(file)
  let hasTransparency = false
  let origWidth = 0
  let origHeight = 0

  try {
    origWidth = originalDecoded.width
    origHeight = originalDecoded.height
    assertValidDimensions(origWidth, origHeight)

    const inputMime = (options.mimeType || file.type || 'image/jpeg').toLowerCase()
    if (inputMime === 'image/png') {
      hasTransparency = detectPngTransparency(originalDecoded.source, origWidth, origHeight)
    }

    throwIfAborted(signal)

    const needsResize = Math.max(origWidth, origHeight) > maxLongEdge
    const hasExif = inputMime === 'image/jpeg' ? await jpegHasExifMetadata(file) : false
    const webpSupported = supportsCanvasWebP()

    let targetMime
    if (inputMime === 'image/png' && hasTransparency) {
      targetMime = 'image/png'
    } else if (options.preferredMime === 'image/jpeg') {
      targetMime = 'image/jpeg'
    } else if (webpSupported) {
      targetMime = 'image/webp'
    } else {
      targetMime = 'image/jpeg'
    }

    let compressedBlob
    let compressedMime
    try {
      const compressed = await runImageCompression(file, {
        maxWidthOrHeight: maxLongEdge,
        initialQuality: quality,
        fileType: targetMime,
        preserveExif: false,
        maxIteration: 6,
        signal,
      })
      compressedBlob = compressed
      compressedMime = compressed.type || targetMime
    } catch (err) {
      if (isAbortError(err) || signal?.aborted) throw err
      // Fallback to direct canvas rendering on already-decoded bitmap.
      const fallback = await renderScaledBlob(
        originalDecoded.source,
        origWidth,
        origHeight,
        maxLongEdge,
        targetMime,
        quality,
      )
      compressedBlob = fallback.blob
      compressedMime = fallback.mimeType
    }

    throwIfAborted(signal)

    // Keep optimised output when smaller, resized, or required to strip EXIF/orientation metadata.
    const shouldKeepCompressed =
      compressedBlob.size < file.size || needsResize || hasExif

    let finalBlob = shouldKeepCompressed ? compressedBlob : file
    let finalMime = shouldKeepCompressed ? compressedMime : inputMime

    // Guard against browsers silently outputting PNG when WebP was requested.
    if (shouldKeepCompressed && targetMime === 'image/webp' && finalMime === 'image/png') {
      const jpegFallback = await renderScaledBlob(
        originalDecoded.source,
        origWidth,
        origHeight,
        maxLongEdge,
        'image/jpeg',
        quality,
      )
      finalBlob = jpegFallback.blob
      finalMime = jpegFallback.mimeType
    }

    const finalExt = getExtensionForMime(finalMime)
    const wasOptimised =
      shouldKeepCompressed && (finalBlob.size < file.size || needsResize || hasExif)

    let finalWidth = origWidth
    let finalHeight = origHeight
    let thumbnail

    if (finalBlob === file) {
      thumbnail = await renderScaledBlob(
        originalDecoded.source,
        origWidth,
        origHeight,
        thumbnailLongEdge,
        'image/webp',
        thumbnailQuality,
      )
    } else {
      const finalDecoded = await decodeImageSource(finalBlob)
      try {
        finalWidth = finalDecoded.width
        finalHeight = finalDecoded.height
        thumbnail = await renderScaledBlob(
          finalDecoded.source,
          finalWidth,
          finalHeight,
          thumbnailLongEdge,
          'image/webp',
          thumbnailQuality,
        )
      } finally {
        finalDecoded.close()
      }
    }

    // Retry thumbnail at lower quality if it somehow exceeds the bucket cap.
    if (thumbnail.blob.size > MEDIA_LIMITS.maxThumbnailBytes) {
      const thumbDecoded = await decodeImageSource(finalBlob)
      try {
        thumbnail = await renderScaledBlob(
          thumbDecoded.source,
          thumbDecoded.width,
          thumbDecoded.height,
          thumbnailLongEdge,
          thumbnail.mimeType,
          0.6,
        )
      } finally {
        thumbDecoded.close()
      }
    }

    const outputFileName = replaceFilenameExtension(file.name, finalExt)
    const finalFile =
      finalBlob instanceof File && finalBlob.type === finalMime && finalBlob.name === outputFileName
        ? finalBlob
        : new File([finalBlob], outputFileName, {
            type: finalMime,
            lastModified: file.lastModified || Date.now(),
          })

    return {
      blob: finalBlob,
      file: finalFile,
      mimeType: finalMime,
      extension: finalExt,
      width: finalWidth,
      height: finalHeight,
      originalSize: file.size,
      optimisedSize: finalBlob.size,
      thumbnailBlob: thumbnail.blob,
      thumbnailMimeType: thumbnail.mimeType,
      thumbnailExtension: thumbnail.extension,
      wasOptimised,
    }
  } finally {
    originalDecoded.close()
  }
}

function clampUnit(value, fallback = 0.5) {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(1, Math.max(0, num))
}

/**
 * Decode and focal-crop a cover photo to 16:10 (never upscaling small sources),
 * outputting an optimised WebP (or JPEG fallback) under `MEDIA_LIMITS.maxCoverStoredBytes`.
 */
export async function processCoverFile(file, { focalX = 0.5, focalY = 0.5 } = {}) {
  if (!file) {
    throw new Error('No cover image file provided.')
  }

  const targetAspect = MEDIA_LIMITS.coverMaxWidth / MEDIA_LIMITS.coverMaxHeight // 16:10
  const fx = clampUnit(focalX, 0.5)
  const fy = clampUnit(focalY, 0.5)
  const decoded = await decodeImageSource(file)

  try {
    const srcW = decoded.width
    const srcH = decoded.height
    assertValidDimensions(srcW, srcH)

    // Largest 16:10 rectangle that fits inside the source image.
    let cropW
    let cropH
    if (srcW / srcH > targetAspect) {
      cropH = srcH
      cropW = Math.round(srcH * targetAspect)
    } else {
      cropW = srcW
      cropH = Math.round(srcW / targetAspect)
    }

    const desiredX = fx * srcW - cropW / 2
    const desiredY = fy * srcH - cropH / 2
    const sx = Math.max(0, Math.min(srcW - cropW, Math.round(desiredX)))
    const sy = Math.max(0, Math.min(srcH - cropH, Math.round(desiredY)))

    // Never upscale small sources unnecessarily.
    let outW = Math.min(MEDIA_LIMITS.coverMaxWidth, cropW)
    let outH = Math.round(outW / targetAspect)
    if (outH > MEDIA_LIMITS.coverMaxHeight) {
      outH = MEDIA_LIMITS.coverMaxHeight
      outW = Math.round(outH * targetAspect)
    }
    if (outH > cropH) {
      outH = cropH
      outW = Math.max(1, Math.round(outH * targetAspect))
    }
    outW = Math.max(1, outW)
    outH = Math.max(1, outH)

    const preferredMime = supportsCanvasWebP() ? 'image/webp' : 'image/jpeg'
    const qualitySteps = [MEDIA_LIMITS.coverQuality, 0.74, 0.62, 0.5]
    let encoded = null
    let finalWidth = outW
    let finalHeight = outH

    for (const scaleFactor of [1, 0.8]) {
      finalWidth = Math.max(1, Math.round(outW * scaleFactor))
      finalHeight = Math.max(1, Math.round(outH * scaleFactor))
      const canvas = document.createElement('canvas')
      canvas.width = finalWidth
      canvas.height = finalHeight

      try {
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.')
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        if (preferredMime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF'
          ctx.fillRect(0, 0, finalWidth, finalHeight)
        }
        ctx.drawImage(decoded.source, sx, sy, cropW, cropH, 0, 0, finalWidth, finalHeight)

        for (const q of qualitySteps) {
          encoded = await canvasToBlobWithFallback(canvas, preferredMime, q)
          if (encoded.blob.size <= MEDIA_LIMITS.maxCoverStoredBytes) break
        }
      } finally {
        releaseCanvas(canvas)
      }

      if (encoded && encoded.blob.size <= MEDIA_LIMITS.maxCoverStoredBytes) break
    }

    if (!encoded || encoded.blob.size > MEDIA_LIMITS.maxCoverStoredBytes) {
      throw new Error('Cover image could not be optimised under the 5 MB storage limit. Please choose a smaller image.')
    }

    return {
      blob: encoded.blob,
      mimeType: encoded.mimeType,
      extension: encoded.extension,
      width: finalWidth,
      height: finalHeight,
      originalSize: file.size,
      optimisedSize: encoded.blob.size,
    }
  } finally {
    decoded.close()
  }
}
