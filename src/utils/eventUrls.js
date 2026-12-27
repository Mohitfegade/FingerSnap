function parseHttpOrigin(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.origin
  } catch {
    return null
  }
}

export function isLoopbackHost(urlOrOrigin) {
  if (typeof urlOrOrigin !== 'string') return false
  const trimmed = urlOrOrigin.trim()
  if (!trimmed) return false

  const bareLower = trimmed.toLowerCase()
  if (bareLower === '::1' || bareLower === '[::1]') return true

  let hostname = ''
  try {
    const parsed = new URL(trimmed.includes('://') ? trimmed : `http://${trimmed}`)
    hostname = parsed.hostname
  } catch {
    hostname = trimmed.split('/')[0].split(':')[0]
  }

  const normalized = hostname.toLowerCase().replace(/\.+$/, '')
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '[::1]' ||
    normalized === '::1' ||
    normalized === '0.0.0.0' ||
    normalized.endsWith('.local')
  )
}

export function getPublicOrigin() {
  const configuredOrigin = parseHttpOrigin(import.meta.env.VITE_APP_URL)
  const configuredIsLoopback = configuredOrigin ? isLoopbackHost(configuredOrigin) : false

  // Ignore loopback VITE_APP_URL in production builds so a stray localhost build var
  // can never poison auth redirects, public event links, or printed QR codes.
  if (configuredOrigin && !(import.meta.env.PROD && configuredIsLoopback)) {
    return {
      origin: configuredOrigin,
      isConfiguredOrigin: true,
      isLocalhost: configuredIsLoopback,
    }
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    const browserOrigin = parseHttpOrigin(window.location.origin)
    if (browserOrigin) {
      return {
        origin: browserOrigin,
        isConfiguredOrigin: false,
        isLocalhost: isLoopbackHost(browserOrigin),
      }
    }
  }

  return {
    origin: 'https://fingersnap.app',
    isConfiguredOrigin: false,
    isLocalhost: false,
  }
}

export function buildPublicEventUrl(slug) {
  const cleanedSlug = String(slug || '').toLowerCase().trim()
  const { origin, isConfiguredOrigin, isLocalhost } = getPublicOrigin()
  const path = cleanedSlug ? `/e/${encodeURIComponent(cleanedSlug)}` : '/e/'

  return {
    url: `${origin}${path}`,
    path,
    origin,
    isConfiguredOrigin,
    isLocalhost,
  }
}

export function getWhatsAppShareUrl(message) {
  return `https://wa.me/?text=${encodeURIComponent(String(message ?? ''))}`
}

export function getEmailShareUrl({ subject = '', body = '' } = {}) {
  return `mailto:?subject=${encodeURIComponent(String(subject ?? ''))}&body=${encodeURIComponent(String(body ?? ''))}`
}

export function buildDefaultShareMessage(eventTitle, eventUrl) {
  const title = String(eventTitle || 'our event').trim() || 'our event'
  const url = String(eventUrl || '').trim()
  return `Join our FingerSnap album for ${title} and explore memories from the event.\n\n${url}`
}
