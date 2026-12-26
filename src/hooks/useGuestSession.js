import { useAuth } from '@/hooks/useAuth'
import { ensureGuestSession } from '@/services/guestAuthService'

/**
 * Exposes current guest/organiser identity flags alongside the explicit
 * `ensureGuestSession` action. Never calls `signInAnonymously()` on mount —
 * silent guest creation only happens when a caller invokes `ensureGuestSession()`
 * during the Join Event flow.
 */
export function useGuestSession() {
  const {
    user,
    session,
    isAnonymousGuest,
    isPermanentUser,
    hasAnySession,
    isAuthLoading,
  } = useAuth()

  return {
    user,
    session,
    isAnonymousGuest,
    isPermanentUser,
    hasAnySession,
    isAuthLoading,
    ensureGuestSession,
  }
}
