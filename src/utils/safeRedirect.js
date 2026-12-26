import { AUTH_ROUTES, ROUTES } from '@/constants/routes'

/**
 * Validates internal post-authentication redirect paths.
 * Rejects external URLs, protocol-relative URLs, backslashes, and auth routes
 * so open redirects and login redirect loops cannot occur.
 */
export function getSafeReturnPath(candidate, fallback = ROUTES.dashboard) {
  if (typeof candidate !== 'string') return fallback
  const trimmed = candidate.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return fallback
  }

  let parsed
  try {
    parsed = new URL(trimmed, 'http://localhost')
  } catch {
    return fallback
  }

  if (parsed.origin !== 'http://localhost') return fallback
  const pathOnly = parsed.pathname.toLowerCase()
  const isAuthPage = AUTH_ROUTES.some(
    (route) => pathOnly === route || pathOnly.startsWith(`${route}/`),
  )
  if (isAuthPage) return fallback

  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

export function buildLoginRedirectUrl(pathname, search = '', hash = '') {
  const fullTarget = `${pathname}${search}${hash}`
  const safe = getSafeReturnPath(fullTarget, ROUTES.dashboard)
  return `${ROUTES.login}?returnTo=${encodeURIComponent(safe)}`
}
