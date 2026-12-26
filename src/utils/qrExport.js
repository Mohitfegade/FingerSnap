/**
 * Local, browser-only QR code and A4 printable poster export utilities.
 * Zero external QR generation APIs — all SVG serialization and Canvas
 * rasterization runs strictly inside the user's browser.
 */

import { BRAND_LOGO_SRC } from '@/components/common/BrandLogo'

const POSTER_WIDTH = 1240
const POSTER_HEIGHT = 1754
const MIN_CONTRAST_RATIO = 3.2
const WARN_CONTRAST_RATIO = 4.5
const HEADING_FONT = "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
const BODY_FONT = "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"

const dataUriCache = new Map()

function normalizeHex(hex) {
  if (typeof hex !== 'string') return null
  const cleaned = hex.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase()}`
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`
  }
  return null
}

function getRelativeLuminance(hex) {
  const normalized = normalizeHex(hex)
  if (!normalized) return null
  const r = parseInt(normalized.slice(1, 3), 16) / 255
  const g = parseInt(normalized.slice(3, 5), 16) / 255
  const b = parseInt(normalized.slice(5, 7), 16) / 255

  const toLinear = (channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

/**
 * Computes WCAG 2.1 luminance contrast ratio between two hex colors.
 * Supports #rgb and #rrggbb formats.
 */
export function getContrastRatio(hexA, hexB) {
  const lumA = getRelativeLuminance(hexA)
  const lumB = getRelativeLuminance(hexB)
  if (lumA === null || lumB === null) return 0
  const lighter = Math.max(lumA, lumB)
  const darker = Math.min(lumA, lumB)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Evaluates QR foreground readability against its background.
 * Blocks export below 3.2:1 and warns below 4.5:1.
 */
export function isQrColorReadable(fgHex, bgHex = '#FFFFFF') {
  if (!normalizeHex(fgHex)) {
    return {
      readable: false,
      ratio: 0,
      warning: 'Enter a valid hex colour such as #111114 or #6C47FF.',
    }
  }
  if (!normalizeHex(bgHex)) {
    return {
      readable: false,
      ratio: 0,
      warning: 'Invalid background colour for contrast check.',
    }
  }

  const rawRatio = getContrastRatio(fgHex, bgHex)
  const ratio = Number(rawRatio.toFixed(2))

  if (rawRatio < MIN_CONTRAST_RATIO) {
    return {
      readable: false,
      ratio,
      warning: `Contrast is too low (${ratio}:1) for reliable scanning. Choose a darker colour (minimum ${MIN_CONTRAST_RATIO}:1).`,
    }
  }

  if (rawRatio < WARN_CONTRAST_RATIO) {
    return {
      readable: true,
      ratio,
      warning: `Moderate contrast (${ratio}:1). Darker colours scan faster in dim venues and on matte paper.`,
    }
  }

  return {
    readable: true,
    ratio,
    warning: null,
  }
}

function resolveSvgElement(svgNode) {
  if (!svgNode) return null
  if (typeof svgNode.tagName === 'string' && svgNode.tagName.toLowerCase() === 'svg') {
    return svgNode
  }
  if (typeof svgNode.querySelector === 'function') {
    return svgNode.querySelector('svg')
  }
  return null
}

function sanitizeFilename(name, fallback = 'fingersnap-qr') {
  const cleaned = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
  return cleaned || fallback
}

function ensureExtension(filename, ext) {
  const normalizedExt = ext.startsWith('.') ? ext : `.${ext}`
  const base = String(filename || '').trim()
  if (!base) return `fingersnap-qr${normalizedExt}`
  if (base.toLowerCase().endsWith(normalizedExt.toLowerCase())) {
    const stem = base.slice(0, -normalizedExt.length)
    return `${sanitizeFilename(stem)}${normalizedExt}`
  }
  return `${sanitizeFilename(base)}${normalizedExt}`
}

async function fetchAssetAsDataUri(src) {
  if (!src || /^data:/i.test(src)) return src
  if (dataUriCache.has(src)) return dataUriCache.get(src)

  const response = await fetch(src)
  if (!response.ok) {
    throw new Error(`Could not load asset (${response.status}).`)
  }
  const blob = await response.blob()
  const dataUri = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not encode logo asset for export.'))
    reader.readAsDataURL(blob)
  })
  dataUriCache.set(src, dataUri)
  return dataUri
}

async function buildSerializedSvgAsync(svgNode, targetSize) {
  const svgElement = resolveSvgElement(svgNode)
  if (!svgElement) {
    throw new Error('QR code graphic is not ready yet. Wait a moment and try again.')
  }

  const clone = svgElement.cloneNode(true)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')

  const existingViewBox = clone.getAttribute('viewBox')
  if (!existingViewBox) {
    const w = parseFloat(clone.getAttribute('width')) || 200
    const h = parseFloat(clone.getAttribute('height')) || 200
    clone.setAttribute('viewBox', `0 0 ${w} ${h}`)
  }

  if (targetSize) {
    clone.setAttribute('width', String(targetSize))
    clone.setAttribute('height', String(targetSize))
  } else {
    if (!clone.getAttribute('width')) clone.setAttribute('width', '512')
    if (!clone.getAttribute('height')) clone.setAttribute('height', '512')
  }

  // Inline embedded <image> sources as data URIs so exported SVGs and canvas
  // rasterizers preserve the official PNG logo reliably offline.
  const images = Array.from(clone.querySelectorAll('image'))
  for (const img of images) {
    const href =
      img.getAttribute('href') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
    if (href) {
      const resolvedHref = /^data:/i.test(href) ? href : await fetchAssetAsDataUri(href)
      img.setAttribute('href', resolvedHref)
      img.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', resolvedHref)
    }
  }

  const serializer = new XMLSerializer()
  return serializer.serializeToString(clone)
}

function buildSerializedSvg(svgNode, targetSize) {
  const svgElement = resolveSvgElement(svgNode)
  if (!svgElement) {
    throw new Error('QR code graphic is not ready yet. Wait a moment and try again.')
  }

  const clone = svgElement.cloneNode(true)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')

  const existingViewBox = clone.getAttribute('viewBox')
  if (!existingViewBox) {
    const w = parseFloat(clone.getAttribute('width')) || 200
    const h = parseFloat(clone.getAttribute('height')) || 200
    clone.setAttribute('viewBox', `0 0 ${w} ${h}`)
  }

  if (targetSize) {
    clone.setAttribute('width', String(targetSize))
    clone.setAttribute('height', String(targetSize))
  } else {
    if (!clone.getAttribute('width')) clone.setAttribute('width', '512')
    if (!clone.getAttribute('height')) clone.setAttribute('height', '512')
  }

  // Ensure embedded SVG/data-URI images carry both href and xlink:href for strict rasterizers
  const images = clone.querySelectorAll('image')
  images.forEach((img) => {
    const href = img.getAttribute('href') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
    if (href) {
      img.setAttribute('href', href)
      img.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', href)
    }
  })

  const serializer = new XMLSerializer()
  return serializer.serializeToString(clone)
}

/**
 * Serializes an <svg> element (or wrapper containing one) cleanly with the SVG namespace.
 */
export function svgElementToBlob(svgNode) {
  const markup = buildSerializedSvg(svgNode)
  return new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1500)
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not generate the PNG image in this browser.'))
          return
        }
        resolve(blob)
      },
      'image/png',
      1,
    )
  })
}

function loadImage(src, { allowCrossOrigin = false } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (allowCrossOrigin && typeof src === 'string' && /^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous'
    }
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load graphic asset for export.'))
    img.src = src
  })
}

async function rasterizeSvgToImage(svgNode, targetSize) {
  const markup = await buildSerializedSvgAsync(svgNode, targetSize)
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  return loadImage(dataUri)
}

/**
 * Triggers a clean, self-contained SVG download for a live QR SVG element.
 */
export async function downloadQrSvg(svgNode, filename = 'fingersnap-qr.svg') {
  const markup = await buildSerializedSvgAsync(svgNode)
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
  triggerDownload(blob, ensureExtension(filename, '.svg'))
}

/**
 * Rasterizes an <svg> QR code onto an offscreen canvas with a crisp white background
 * and generous quiet-zone padding (~6% minimum margin), then downloads a PNG.
 */
export async function downloadQrPng(svgNode, filename = 'fingersnap-qr.png', sizePx = 1024) {
  const safeSize = Math.max(256, Math.min(4096, Math.round(Number(sizePx) || 1024)))
  const quietZone = Math.max(24, Math.round(safeSize * 0.06))
  const qrDrawSize = safeSize - quietZone * 2

  const qrImage = await rasterizeSvgToImage(svgNode, qrDrawSize)
  const canvas = document.createElement('canvas')
  canvas.width = safeSize
  canvas.height = safeSize

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas rendering is unavailable in this browser.')
  }

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, safeSize, safeSize)
  ctx.drawImage(qrImage, quietZone, quietZone, qrDrawSize, qrDrawSize)

  const blob = await canvasToPngBlob(canvas)
  triggerDownload(blob, ensureExtension(filename, '.png'))
}

/* -------------------------------------------------------------------------- */
/* A4 Poster Canvas helpers                                                   */
/* -------------------------------------------------------------------------- */

async function loadBrandLogoImage() {
  const dataUri = await fetchAssetAsDataUri(BRAND_LOGO_SRC)
  return loadImage(dataUri)
}

function drawRoundedLogo(ctx, markImg, x, y, size) {
  ctx.save()
  traceRoundedRect(ctx, x, y, size, size, size * 0.22)
  ctx.clip()
  ctx.drawImage(markImg, x, y, size, size)
  ctx.restore()
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function truncateWithEllipsis(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text
  const ellipsis = '…'
  let out = text
  while (out.length > 0 && ctx.measureText(`${out}${ellipsis}`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return out.length > 0 ? `${out.trimEnd()}${ellipsis}` : ellipsis
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return []

  const words = cleaned.split(' ')
  const lines = []
  let currentLine = ''

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]
    const candidate = currentLine ? `${currentLine} ${word}` : word

    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate
      continue
    }

    if (currentLine) {
      lines.push(currentLine)
      if (lines.length === maxLines) {
        lines[maxLines - 1] = truncateWithEllipsis(ctx, `${lines[maxLines - 1]} ${word}`, maxWidth)
        return lines
      }
      currentLine = ''
    }

    // Handle single unbroken words wider than maxWidth
    if (ctx.measureText(word).width <= maxWidth) {
      currentLine = word
    } else {
      let chunk = ''
      for (const ch of word) {
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch
        } else {
          lines.push(chunk)
          if (lines.length === maxLines) {
            lines[maxLines - 1] = truncateWithEllipsis(ctx, `${lines[maxLines - 1]}${ch}`, maxWidth)
            return lines
          }
          chunk = ch
        }
      }
      currentLine = chunk
    }
  }

  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine)
  }

  return lines
}

function drawCenteredLines(ctx, lines, centerX, startY, lineHeight) {
  lines.forEach((line, index) => {
    ctx.fillText(line, centerX, startY + index * lineHeight)
  })
  return startY + lines.length * lineHeight
}

function drawAspectFillImage(ctx, img, x, y, w, h, radius, focalY = 0.25) {
  ctx.save()
  traceRoundedRect(ctx, x, y, w, h, radius)
  ctx.clip()

  const imgRatio = img.naturalWidth / img.naturalHeight
  const boxRatio = w / h
  let drawW = w
  let drawH = h
  let offsetX = x
  let offsetY = y

  if (imgRatio > boxRatio) {
    drawW = h * imgRatio
    offsetX = x - (drawW - w) / 2
  } else {
    drawH = w / imgRatio
    offsetY = y - (drawH - h) * focalY
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH)
  ctx.restore()
}

function drawQrBox(ctx, qrImg, { x, y, boxSize, pad, radius, borderColor, borderWidth = 2, shadow }) {
  ctx.save()
  if (shadow) {
    ctx.shadowColor = shadow.color
    ctx.shadowBlur = shadow.blur
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = shadow.offsetY
  }
  traceRoundedRect(ctx, x, y, boxSize, boxSize, radius)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.restore()

  if (borderColor && borderWidth > 0) {
    ctx.save()
    traceRoundedRect(ctx, x, y, boxSize, boxSize, radius)
    ctx.strokeStyle = borderColor
    ctx.lineWidth = borderWidth
    ctx.stroke()
    ctx.restore()
  }

  const innerSize = boxSize - pad * 2
  ctx.drawImage(qrImg, x + pad, y + pad, innerSize, innerSize)
}

function drawBrandLockup(ctx, markImg, { centerX, y, markSize, text, fontSize, textColor, gap = 14 }) {
  ctx.save()
  ctx.font = `800 ${fontSize}px ${HEADING_FONT}`
  const textWidth = ctx.measureText(text).width
  const totalWidth = markSize + gap + textWidth
  const startX = centerX - totalWidth / 2

  drawRoundedLogo(ctx, markImg, startX, y, markSize)
  ctx.fillStyle = textColor
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, startX + markSize + gap, y + markSize / 2 + 1)
  ctx.restore()
}

function buildMetaLine(eventDate, location) {
  return [eventDate, location].map((v) => String(v || '').trim()).filter(Boolean).join('  ·  ')
}

async function waitForFonts() {
  if (typeof document === 'undefined' || !document.fonts?.ready) return
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => {
        window.setTimeout(resolve, 400)
      }),
    ])
  } catch {
    // Proceed with fallback system fonts if font loading throws
  }
}

/**
 * Renders a crisp 1240×1754px (A4 portrait @ 150 DPI) poster PNG entirely locally
 * on an HTML5 Canvas and triggers a browser download.
 */
export async function exportPosterPng({
  templateId = 'minimal',
  eventTitle = 'Event Album',
  eventDate = '',
  location = '',
  coverSrc = '',
  instructionText = 'Scan to open the event album',
  showTitle = true,
  fgColor = '#111114',
  showLogo = false,
  qrSvgNode,
  fileName = 'fingersnap-poster.png',
}) {
  await waitForFonts()

  const safeAccent = normalizeHex(fgColor) || '#111114'
  const safeInstruction = String(instructionText || '').trim() || 'Scan to open the event album'
  const safeTitle = String(eventTitle || '').trim() || 'Event Album'
  const metaText = buildMetaLine(eventDate, location)
  const centerX = POSTER_WIDTH / 2

  // Notice: `showLogo` is already baked into the live `qrSvgNode` rendered with level="H".
  const qrResolution = showLogo ? 900 : 800
  const qrImg = await rasterizeSvgToImage(qrSvgNode, qrResolution)

  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = POSTER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas rendering is unavailable in this browser.')
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'

  if (templateId === 'celebration') {
    const brandMark = await loadBrandLogoImage()

    // Warm ivory background
    ctx.fillStyle = '#FBF8F3'
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT)

    // Double hairline marigold / gold frame
    ctx.strokeStyle = '#D4A853'
    ctx.lineWidth = 4
    ctx.strokeRect(44, 44, POSTER_WIDTH - 88, POSTER_HEIGHT - 88)

    ctx.strokeStyle = '#E6CE96'
    ctx.lineWidth = 1.5
    ctx.strokeRect(60, 60, POSTER_WIDTH - 120, POSTER_HEIGHT - 120)

    // Small diamond corner flourishes
    const corners = [
      [44, 44],
      [POSTER_WIDTH - 44, 44],
      [44, POSTER_HEIGHT - 44],
      [POSTER_WIDTH - 44, POSTER_HEIGHT - 44],
    ]
    ctx.fillStyle = '#D4A853'
    corners.forEach(([cx, cy]) => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-7, -7, 14, 14)
      ctx.restore()
    })

    // Top cover photograph (aspect-fill) with graceful fallback
    const coverX = 112
    const coverY = 112
    const coverW = POSTER_WIDTH - 224
    const coverH = 440
    let coverLoaded = false
    if (coverSrc) {
      try {
        const coverImg = await loadImage(coverSrc, { allowCrossOrigin: true })
        drawAspectFillImage(ctx, coverImg, coverX, coverY, coverW, coverH, 28, 0.25)
        coverLoaded = true
      } catch {
        coverLoaded = false
      }
    }
    if (!coverLoaded) {
      const grad = ctx.createLinearGradient(coverX, coverY, coverX + coverW, coverY + coverH)
      grad.addColorStop(0, '#F5E7C6')
      grad.addColorStop(1, '#EAD29B')
      traceRoundedRect(ctx, coverX, coverY, coverW, coverH, 28)
      ctx.fillStyle = grad
      ctx.fill()
    }
    ctx.save()
    traceRoundedRect(ctx, coverX, coverY, coverW, coverH, 28)
    ctx.strokeStyle = '#DFC487'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()

    // Eyebrow label
    let cursorY = coverY + coverH + 54
    ctx.fillStyle = '#9C7222'
    ctx.font = `700 21px ${BODY_FONT}`
    ctx.fillText('EVENT ALBUM', centerX, cursorY)
    cursorY += 44

    // Event title
    if (showTitle) {
      ctx.fillStyle = '#241C14'
      ctx.font = `800 58px ${HEADING_FONT}`
      const titleLines = wrapTextLines(ctx, safeTitle, 980, 2)
      cursorY = drawCenteredLines(ctx, titleLines, centerX, cursorY, 70) + 12
    }

    // Meta line
    if (metaText) {
      ctx.fillStyle = '#6E5D46'
      ctx.font = `500 27px ${BODY_FONT}`
      const metaLines = wrapTextLines(ctx, metaText, 960, 2)
      cursorY = drawCenteredLines(ctx, metaLines, centerX, cursorY, 36) + 20
    } else {
      cursorY += 16
    }

    // Decorative gold divider rule
    ctx.strokeStyle = '#DFC487'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(centerX - 64, cursorY)
    ctx.lineTo(centerX + 64, cursorY)
    ctx.stroke()

    // High-contrast white QR box with generous quiet zone
    const qrBoxSize = 548
    const qrBoxY = Math.min(Math.max(cursorY + 38, 856), POSTER_HEIGHT - qrBoxSize - 290)
    drawQrBox(ctx, qrImg, {
      x: centerX - qrBoxSize / 2,
      y: qrBoxY,
      boxSize: qrBoxSize,
      pad: 16,
      radius: 32,
      borderColor: '#DFC487',
      borderWidth: 2,
      shadow: { color: 'rgba(130, 96, 30, 0.14)', blur: 36, offsetY: 16 },
    })

    // Instruction text
    let footY = qrBoxY + qrBoxSize + 44
    ctx.fillStyle = '#241C14'
    ctx.font = `700 32px ${HEADING_FONT}`
    const instrLines = wrapTextLines(ctx, safeInstruction, 960, 2)
    footY = drawCenteredLines(ctx, instrLines, centerX, footY, 42) + 8

    ctx.fillStyle = '#6E5D46'
    ctx.font = `400 22px ${BODY_FONT}`
    ctx.fillText('Point your phone camera at the QR code above.', centerX, footY)

    // Brand footer lockup
    drawBrandLockup(ctx, brandMark, {
      centerX,
      y: POSTER_HEIGHT - 134,
      markSize: 34,
      text: 'FingerSnap',
      fontSize: 25,
      textColor: '#4A3C2A',
      gap: 12,
    })
  } else if (templateId === 'modern') {
    const brandMark = await loadBrandLogoImage()

    // Deep charcoal canvas
    ctx.fillStyle = '#101014'
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT)

    // Geometric violet corner plane (crisp, non-blurry editorial geometry)
    ctx.save()
    ctx.fillStyle = 'rgba(108, 71, 255, 0.14)'
    ctx.beginPath()
    ctx.moveTo(POSTER_WIDTH - 460, 0)
    ctx.lineTo(POSTER_WIDTH, 0)
    ctx.lineTo(POSTER_WIDTH, 390)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = 'rgba(108, 71, 255, 0.12)'
    ctx.beginPath()
    ctx.moveTo(0, POSTER_HEIGHT - 280)
    ctx.lineTo(420, POSTER_HEIGHT)
    ctx.lineTo(0, POSTER_HEIGHT)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // Signature top violet stripe
    ctx.fillStyle = '#6C47FF'
    ctx.fillRect(0, 0, POSTER_WIDTH, 28)

    // Top bar: logo left, eyebrow badge right
    drawRoundedLogo(ctx, brandMark, 96, 86, 48)
    ctx.fillStyle = '#FAFAFA'
    ctx.font = `800 30px ${HEADING_FONT}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('FingerSnap', 160, 111)

    // Top-right pill badge
    const badgeLabel = 'EVENT ALBUM'
    ctx.font = `700 18px ${BODY_FONT}`
    const badgeW = ctx.measureText(badgeLabel).width + 44
    const badgeH = 44
    const badgeX = POSTER_WIDTH - 96 - badgeW
    const badgeY = 88
    traceRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 22)
    ctx.fillStyle = 'rgba(108, 71, 255, 0.22)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(125, 92, 255, 0.55)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = '#D7CCFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(badgeLabel, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1)

    // Thin horizontal separator
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(96, 178)
    ctx.lineTo(POSTER_WIDTH - 96, 178)
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'

    // Centered bold display title
    let cursorY = 250
    if (showTitle) {
      ctx.fillStyle = '#FAFAFA'
      ctx.font = `800 66px ${HEADING_FONT}`
      const titleLines = wrapTextLines(ctx, safeTitle, 1020, 3)
      cursorY = drawCenteredLines(ctx, titleLines, centerX, cursorY, 80) + 18
    }

    if (metaText) {
      ctx.fillStyle = '#ABABB7'
      ctx.font = `500 28px ${BODY_FONT}`
      const metaLines = wrapTextLines(ctx, metaText, 980, 2)
      cursorY = drawCenteredLines(ctx, metaLines, centerX, cursorY, 38) + 28
    } else {
      cursorY += 20
    }

    // Violet short accent bar
    traceRoundedRect(ctx, centerX - 42, cursorY, 84, 8, 4)
    ctx.fillStyle = '#6C47FF'
    ctx.fill()

    // High-contrast crisp white QR card
    const qrBoxSize = 628
    const qrBoxY = Math.min(Math.max(cursorY + 58, 594), POSTER_HEIGHT - qrBoxSize - 330)
    drawQrBox(ctx, qrImg, {
      x: centerX - qrBoxSize / 2,
      y: qrBoxY,
      boxSize: qrBoxSize,
      pad: 18,
      radius: 36,
      borderColor: 'rgba(255, 255, 255, 0.16)',
      borderWidth: 2,
      shadow: { color: 'rgba(108, 71, 255, 0.28)', blur: 48, offsetY: 18 },
    })

    // Instruction text
    let footY = qrBoxY + qrBoxSize + 54
    ctx.fillStyle = '#FAFAFA'
    ctx.font = `700 35px ${HEADING_FONT}`
    const instrLines = wrapTextLines(ctx, safeInstruction, 980, 2)
    footY = drawCenteredLines(ctx, instrLines, centerX, footY, 46) + 10

    ctx.fillStyle = '#ABABB7'
    ctx.font = `400 24px ${BODY_FONT}`
    ctx.fillText('Open your phone camera and point at the code above.', centerX, footY)

    // Bottom quiet footer
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(96, POSTER_HEIGHT - 122)
    ctx.lineTo(POSTER_WIDTH - 96, POSTER_HEIGHT - 122)
    ctx.stroke()

    ctx.fillStyle = '#8A8A96'
    ctx.font = `500 22px ${BODY_FONT}`
    ctx.fillText('Made with FingerSnap', centerX, POSTER_HEIGHT - 86)
  } else {
    // Default: `minimal` — clean white editorial paper with subtle hairline border
    const brandMark = await loadBrandLogoImage()

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT)

    // Top thin accent bar
    ctx.fillStyle = safeAccent
    ctx.fillRect(0, 0, POSTER_WIDTH, 14)

    // Subtle inset hairline frame
    ctx.strokeStyle = '#E6E6EC'
    ctx.lineWidth = 2
    ctx.strokeRect(52, 52, POSTER_WIDTH - 104, POSTER_HEIGHT - 104)

    // Brand lockup at top
    drawBrandLockup(ctx, brandMark, {
      centerX,
      y: 126,
      markSize: 44,
      text: 'FingerSnap',
      fontSize: 32,
      textColor: '#111114',
      gap: 14,
    })

    // Subtle uppercase label
    let cursorY = 216
    ctx.fillStyle = '#8A8A96'
    ctx.font = `700 19px ${BODY_FONT}`
    ctx.fillText('EVENT ALBUM', centerX, cursorY)
    cursorY += 52

    // Optional bold display title
    if (showTitle) {
      ctx.fillStyle = '#111114'
      ctx.font = `800 62px ${HEADING_FONT}`
      const titleLines = wrapTextLines(ctx, safeTitle, 980, 3)
      cursorY = drawCenteredLines(ctx, titleLines, centerX, cursorY, 76) + 16
    }

    if (metaText) {
      ctx.fillStyle = '#62626D'
      ctx.font = `500 28px ${BODY_FONT}`
      const metaLines = wrapTextLines(ctx, metaText, 960, 2)
      cursorY = drawCenteredLines(ctx, metaLines, centerX, cursorY, 38) + 20
    } else {
      cursorY += 16
    }

    // Large centered high-contrast QR box
    const qrBoxSize = 636
    const qrBoxY = Math.min(Math.max(cursorY + 46, 556), POSTER_HEIGHT - qrBoxSize - 340)
    drawQrBox(ctx, qrImg, {
      x: centerX - qrBoxSize / 2,
      y: qrBoxY,
      boxSize: qrBoxSize,
      pad: 18,
      radius: 32,
      borderColor: '#E6E6EC',
      borderWidth: 2,
      shadow: { color: 'rgba(17, 17, 20, 0.06)', blur: 32, offsetY: 12 },
    })

    // Instruction text
    let footY = qrBoxY + qrBoxSize + 56
    ctx.fillStyle = '#111114'
    ctx.font = `700 35px ${HEADING_FONT}`
    const instrLines = wrapTextLines(ctx, safeInstruction, 960, 2)
    footY = drawCenteredLines(ctx, instrLines, centerX, footY, 46) + 10

    ctx.fillStyle = '#62626D'
    ctx.font = `400 24px ${BODY_FONT}`
    ctx.fillText('Point your phone camera at the code above.', centerX, footY)

    // Bottom quiet divider + subtle brand note
    ctx.strokeStyle = '#E6E6EC'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(140, POSTER_HEIGHT - 134)
    ctx.lineTo(POSTER_WIDTH - 140, POSTER_HEIGHT - 134)
    ctx.stroke()

    ctx.fillStyle = '#8A8A96'
    ctx.font = `500 22px ${BODY_FONT}`
    ctx.fillText('Made with FingerSnap', centerX, POSTER_HEIGHT - 98)
  }

  const blob = await canvasToPngBlob(canvas)
  triggerDownload(blob, ensureExtension(fileName, '.png'))
}
