import { Navigate, useSearchParams } from 'react-router-dom'
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { getSafeReturnPath } from '@/utils/safeRedirect'

/**
 * Redirects already-authenticated permanent organisers away from /login or /signup
 * to their safe intended return destination (defaulting to /dashboard).
 * Anonymous guests are explicitly allowed to open /login and /signup so they can
 * sign in or create a permanent organiser account.
 */
export function PublicOnlyRoute({ children }) {
  const { isPermanentUser, isAuthLoading, isInitializing } = useAuth()
  const [searchParams] = useSearchParams()

  if (isAuthLoading || isInitializing) {
    return <AuthLoadingScreen />
  }

  if (isPermanentUser) {
    const target = getSafeReturnPath(searchParams.get('returnTo'), ROUTES.dashboard)
    return <Navigate to={target} replace />
  }

  return children
}
