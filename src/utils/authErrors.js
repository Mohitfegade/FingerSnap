/**
 * Translates Supabase Auth, PostgREST, and network failures into safe,
 * actionable user-facing messages. Never exposes stack traces, tokens,
 * or raw PostgreSQL internals.
 */
export function mapAuthError(error, fallback = 'Something went wrong. Please try again.') {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You appear to be offline. Check your internet connection and try again.'
  }

  if (!error) return fallback

  const rawCode = String(error.code || error.error_code || '').toLowerCase()
  const rawMessage = String(error.message || error.error_description || '').toLowerCase()
  const status = Number(error.status || 0)

  if (rawMessage.includes('supabase is not configured')) {
    return import.meta.env.DEV
      ? 'Authentication backend is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local.'
      : 'This service is temporarily unavailable. Please try again shortly.'
  }
  if (rawCode === 'anonymous_provider_disabled' || rawMessage.includes('anonymous sign-ins are disabled')) {
    return 'Guest access is temporarily unavailable. Please try again later.'
  }
  if (rawCode === 'captcha_failed' || rawMessage.includes('captcha')) {
    return 'Verification check is required right now. Please refresh and try again.'
  }
  if (rawCode === 'module_05_migration_required') {
    return import.meta.env.DEV
      ? 'Guest participation is not fully configured yet. Ask the site administrator to apply the Module 05 database migration.'
      : 'Guest participation is temporarily unavailable. Please try again shortly.'
  }
  if (rawCode === 'module_06_migration_required') {
    return import.meta.env.DEV
      ? 'Cloud photo & video uploads require the Module 06 database migration and private storage buckets in Supabase.'
      : 'Photo and video uploads are temporarily unavailable. Please try again shortly.'
  }
  if (rawMessage.includes('photo limit') || rawMessage.includes('video limit') || rawMessage.includes('storage quota')) {
    return error.message
  }
  if (rawMessage.includes('video uploads are not included')) {
    return error.message
  }
  if (rawMessage.includes('uploads are currently disabled')) {
    return 'Uploads are currently turned off for this event.'
  }
  if (rawMessage.includes('no longer accepting uploads')) {
    return 'This event is no longer accepting uploads.'
  }
  if (rawMessage.includes('join this event before uploading')) {
    return 'Join this event first to upload photos or videos.'
  }
  if (rawMessage.includes('unsupported photo format') || rawMessage.includes('unsupported video format')) {
    return error.message
  }
  if (rawMessage.includes('no longer accepting participants')) {
    return 'This event is no longer accepting participants.'
  }
  if (rawMessage.includes('restricted by the organiser')) {
    return 'Participation in this event has been restricted by the organiser.'
  }
  if (rawCode === 'invalid_credentials' || rawMessage.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please double-check and try again.'
  }
  if (rawCode === 'email_not_confirmed' || rawMessage.includes('email not confirmed')) {
    return 'Please verify your email address before signing in. You can resend the confirmation email below.'
  }
  if (
    rawCode === 'user_already_exists' ||
    rawCode === 'email_exists' ||
    rawMessage.includes('already registered') ||
    rawMessage.includes('already been registered')
  ) {
    return 'An account with this email already exists. Try signing in or resetting your password.'
  }
  if (rawCode === 'weak_password' || rawMessage.includes('password should be at least')) {
    return 'Please choose a stronger password (at least 8 characters with letters and a number).'
  }
  if (rawCode === 'same_password' || rawMessage.includes('different from the old password')) {
    return 'Your new password must be different from your current password.'
  }
  if (
    rawCode === 'over_email_send_rate_limit' ||
    rawCode === 'over_request_rate_limit' ||
    status === 429 ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('too many requests') ||
    rawMessage.includes('security purposes')
  ) {
    return 'Too many requests in a short time. Please wait a minute before trying again.'
  }
  if (
    rawCode === 'pkce_code_verifier_not_found' ||
    rawMessage.includes('code verifier') ||
    rawMessage.includes('both auth code and code verifier')
  ) {
    return 'Open this link in the same browser where you requested it, or request a new email link.'
  }
  if (
    rawCode === 'otp_expired' ||
    rawMessage.includes('expired') ||
    rawMessage.includes('invalid or has expired')
  ) {
    return 'This verification or recovery link has expired or was already used. Request a fresh link to continue.'
  }
  if (
    rawCode === 'validation_failed' &&
    rawMessage.includes('provider is not enabled')
  ) {
    return 'Google sign-in is not enabled right now. Please continue with email and password.'
  }
  if (rawMessage.includes('unsupported provider') || rawMessage.includes('provider is not enabled')) {
    return 'Google sign-in is not available right now. Please continue with email and password.'
  }
  if (rawMessage.includes('access_denied') || rawMessage.includes('cancelled') || rawMessage.includes('canceled')) {
    return 'Sign-in was cancelled before completion. You can try again whenever you are ready.'
  }
  if (rawCode === '23505' || rawMessage.includes('duplicate key')) {
    return 'That event slug or record already exists. Try a slightly different event title.'
  }
  if (rawCode === '42501' || rawMessage.includes('row-level security') || rawMessage.includes('permission denied')) {
    return 'You do not have permission to perform this action with the current account.'
  }
  if (rawCode === '42702' || rawMessage.includes('column reference') || rawMessage.includes('ambiguous')) {
    return 'We could not finish saving this item right now. Please try again in a moment.'
  }
  if (rawMessage.includes('failed to fetch') || rawMessage.includes('networkerror') || rawMessage.includes('fetch failed')) {
    return 'Could not reach Supabase right now. Check your connection and project URL configuration.'
  }
  if (rawCode === 'session_not_found' || rawMessage.includes('jwt expired') || rawMessage.includes('refresh token')) {
    return 'Your session has expired. Please sign in again to continue.'
  }

  return fallback
}

export function isOfflineError() {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}
