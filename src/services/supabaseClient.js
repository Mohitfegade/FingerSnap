import { createClient } from '@supabase/supabase-js'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const rawPublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim()
const rawLegacyAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
const activeKey = rawPublishableKey || rawLegacyAnonKey

const hasValidUrl = /^https?:\/\/.+/.test(rawUrl)
const hasKey = activeKey.length > 0

export const SUPABASE_CONFIG = {
  url: hasValidUrl ? rawUrl : '',
  keySource: rawPublishableKey
    ? 'VITE_SUPABASE_PUBLISHABLE_KEY'
    : rawLegacyAnonKey
      ? 'VITE_SUPABASE_ANON_KEY (legacy fallback)'
      : 'missing',
  googleOAuthEnabled: String(import.meta.env.VITE_GOOGLE_AUTH_ENABLED || '').toLowerCase() === 'true',
}

export function getAppOrigin() {
  const configured = (import.meta.env.VITE_APP_URL || '').trim().replace(/\/+$/, '')
  if (/^https?:\/\/.+/.test(configured)) return configured
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin
  return 'http://localhost:5173'
}

export function isBackendConfigured() {
  return Boolean(hasValidUrl && hasKey)
}

export function isGoogleAuthConfigured() {
  return isBackendConfigured() && SUPABASE_CONFIG.googleOAuthEnabled
}

export function getBackendStatus() {
  if (!isBackendConfigured()) {
    const missing = []
    if (!hasValidUrl) missing.push('VITE_SUPABASE_URL')
    if (!hasKey) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY')
    return {
      configured: false,
      mode: 'unconfigured',
      missing,
      message: `Supabase is not configured. Missing ${missing.join(' and ')} in .env.local.`,
    }
  }
  return {
    configured: true,
    mode: 'connected',
    missing: [],
    message: `Connected to Supabase (${SUPABASE_CONFIG.keySource}).`,
  }
}

/**
 * Single reusable Supabase client instance for the entire application.
 * Exports `null` when env vars are missing so the landing page and local demo
 * remain completely functional without throwing at startup.
 */
export const supabase = isBackendConfigured()
  ? createClient(rawUrl, activeKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'fingersnap-supabase-auth',
      },
    })
  : null

export function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase is not configured.')
  }
  return supabase
}
