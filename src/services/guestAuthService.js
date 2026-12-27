import { supabase } from '@/services/supabaseClient'
import { mapAuthError } from '@/utils/authErrors'

// In-flight singleton mutex prevents concurrent join clicks or React Strict Mode
// from creating duplicate anonymous Supabase auth users.
let pendingAnonSignIn = null

const KNOWN_SAFE_GUEST_CODES = new Set([
  'SUPABASE_UNCONFIGURED',
  'GUEST_SESSION_MISSING',
  'GUEST_AUTH_FAILED',
  'anonymous_provider_disabled',
  'captcha_failed',
  'over_request_rate_limit',
  'network_error',
])

function createUnconfiguredError() {
  const error = new Error(
    import.meta.env.DEV
      ? 'Authentication backend is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local.'
      : 'Guest access is temporarily unavailable. Please try again shortly.',
  )
  error.code = 'SUPABASE_UNCONFIGURED'
  return error
}

function mapGuestAuthError(error) {
  if (error instanceof Error && KNOWN_SAFE_GUEST_CODES.has(error.code)) {
    return error
  }

  const rawCode = String(error?.code || error?.error_code || '').toLowerCase()
  const rawMessage = String(error?.message || error?.error_description || '').toLowerCase()
  const status = Number(error?.status || 0)

  let code = 'GUEST_AUTH_FAILED'
  if (rawCode === 'supabase_unconfigured' || rawMessage.includes('supabase is not configured')) {
    code = 'SUPABASE_UNCONFIGURED'
  } else if (
    rawCode === 'anonymous_provider_disabled' ||
    rawMessage.includes('anonymous sign-ins are disabled')
  ) {
    code = 'anonymous_provider_disabled'
  } else if (rawCode === 'captcha_failed' || rawMessage.includes('captcha')) {
    code = 'captcha_failed'
  } else if (
    rawCode === 'over_request_rate_limit' ||
    rawCode === 'over_email_send_rate_limit' ||
    status === 429 ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('too many requests')
  ) {
    code = 'over_request_rate_limit'
  } else if (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    rawMessage.includes('failed to fetch') ||
    rawMessage.includes('networkerror') ||
    rawMessage.includes('fetch failed')
  ) {
    code = 'network_error'
  }

  const safeError = new Error(
    mapAuthError(error, 'Could not start a guest session. Please try again.'),
  )
  safeError.code = code
  if (status > 0) {
    safeError.status = status
  }
  return safeError
}

/**
 * Returns true strictly when the given Supabase user is an anonymous guest.
 */
export function isAnonymousUser(user) {
  return Boolean(user && user.is_anonymous === true)
}

/**
 * Safely reads the current active session (permanent organiser or anonymous guest)
 * without creating a new session.
 */
export async function getActiveGuestOrUserSession() {
  if (!supabase) {
    return null
  }

  try {
    const { data, error } = await supabase.auth.getSession()
    if (error) {
      return null
    }
    return data?.session ?? null
  } catch {
    return null
  }
}

/**
 * Ensures an authenticated session exists before joining an event.
 * - Returns the existing session immediately for permanent organisers or returning guests.
 * - Never replaces a permanent organiser session with an anonymous session.
 * - Uses an in-flight singleton promise so concurrent clicks never spawn duplicate anon accounts.
 */
export async function ensureGuestSession() {
  if (!supabase) {
    throw createUnconfiguredError()
  }

  if (pendingAnonSignIn) {
    return pendingAnonSignIn
  }

  pendingAnonSignIn = (async () => {
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) {
        throw mapGuestAuthError(sessionError)
      }

      if (sessionData?.session?.user && sessionData?.session?.access_token) {
        return sessionData.session
      }

      const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously()
      if (anonError) {
        throw mapGuestAuthError(anonError)
      }

      if (anonData?.session?.user && anonData?.session?.access_token) {
        return anonData.session
      }

      const { data: retryData, error: retryError } = await supabase.auth.getSession()
      if (retryError) {
        throw mapGuestAuthError(retryError)
      }
      if (retryData?.session?.user && retryData?.session?.access_token) {
        return retryData.session
      }

      const missingError = new Error('Could not establish a guest session. Please try again.')
      missingError.code = 'GUEST_SESSION_MISSING'
      throw missingError
    } catch (error) {
      throw mapGuestAuthError(error)
    } finally {
      pendingAnonSignIn = null
    }
  })()

  return pendingAnonSignIn
}
