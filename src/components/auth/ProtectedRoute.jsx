import { Navigate, useLocation } from 'react-router-dom'
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen'
import { useAuth } from '@/hooks/useAuth'
import { buildLoginRedirectUrl } from '@/utils/safeRedirect'

/**
 * Guards organiser-only routes (/dashboard, /create-event, /settings, /dashboard/events/*).
 * Never renders private content while auth is initializing.
 * Blocks both unauthenticated visitors and anonymous guest sessions.
 * Preserves the exact intended path so login/signup returns the organiser cleanly.
 */
export function ProtectedRoute({ children }) {
  const { canAccessDashboard, isAuthLoading, isInitializing } = useAuth()
  const location = useLocation()

  if (isAuthLoading || isInitializing) {
    return <AuthLoadingScreen message="Loading your workspace..." />
  }

  if (!canAccessDashboard) {
    const redirectUrl = buildLoginRedirectUrl(location.pathname, location.search, location.hash)
    return <Navigate to={redirectUrl} replace />
  }

  return children
}
