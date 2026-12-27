import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { AuthLayout } from '@/layouts/AuthLayout'
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen'
import { ROUTES } from '@/constants/routes'
import { IMAGES } from '@/data/mediaAssets'
import { exchangeAuthCodeForSession } from '@/services/authService'
import { isAnonymousUser } from '@/services/guestAuthService'
import { isBackendConfigured, supabase } from '@/services/supabaseClient'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { mapAuthError } from '@/utils/authErrors'
import { getSafeReturnPath } from '@/utils/safeRedirect'

export function AuthCallbackPage() {
  useDocumentTitle('Completing sign-in', 'Finishing your FingerSnap authentication callback.')

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let active = true

    ;(async () => {
      if (!isBackendConfigured() || !supabase) {
        if (active) {
          setErrorMessage(
            import.meta.env.DEV
              ? 'Supabase is not configured in .env.local yet. Complete SUPABASE_SETUP.md to enable callbacks.'
              : 'Sign-in is temporarily unavailable. Please try again later.',
          )
        }
        return
      }

      const errorParam = searchParams.get('error')
      const errorDesc = searchParams.get('error_description')
      const returnTo = getSafeReturnPath(searchParams.get('returnTo'), ROUTES.dashboard)

      if (errorParam || errorDesc) {
        if (active) {
          setErrorMessage(
            mapAuthError(
              { code: errorParam, message: errorDesc || errorParam },
              'Authentication was cancelled or could not be completed.',
            ),
          )
        }
        return
      }

      try {
        // Wait for Supabase client initialization first because `detectSessionInUrl: true`
        // auto-exchanges PKCE `?code=...` params and removes the verifier before mount.
        const {
          data: { session },
        } = await supabase.auth.getSession()

        if (session && !isAnonymousUser(session.user)) {
          if (active) {
            navigate(returnTo, { replace: true })
          }
          return
        }

        const code = searchParams.get('code')
        if (code) {
          await exchangeAuthCodeForSession(code)
          if (active) {
            navigate(returnTo, { replace: true })
          }
          return
        }

        if (session) {
          if (active) {
            navigate(returnTo, { replace: true })
          }
          return
        }

        if (active) {
          setErrorMessage('This authentication link is missing a valid code or has already expired.')
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            mapAuthError(err, 'Could not complete sign-in. Please try signing in again.'),
          )
        }
      }
    })()

    return () => {
      active = false
    }
  }, [navigate, searchParams])

  return (
    <AuthLayout
      title={errorMessage ? 'Sign-in interrupted' : 'Completing sign-in'}
      subtitle={
        errorMessage
          ? 'We couldn’t finish authenticating your account.'
          : 'Just a moment while we verify your session securely.'
      }
      image={IMAGES.sunsetCover}
      imageAlt="Golden hour rooftop gathering"
    >
      {errorMessage ? (
        <div className="space-y-5">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-4 text-sm leading-relaxed text-ink"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to={ROUTES.login}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
            >
              Back to log in
            </Link>
            <Link
              to={ROUTES.verifyEmail}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-bg-secondary hover:border-line-strong"
            >
              Resend verification
            </Link>
          </div>
        </div>
      ) : (
        <AuthLoadingScreen message="Completing authentication..." />
      )}
    </AuthLayout>
  )
}

export default AuthCallbackPage
