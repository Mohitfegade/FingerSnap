import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle } from 'lucide-react'
import { AuthLayout } from '@/layouts/AuthLayout'
import { BackendConfigNotice } from '@/components/auth/BackendConfigNotice'
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { BRAND } from '@/constants/brand'
import { ROUTES } from '@/constants/routes'
import { IMAGES } from '@/data/mediaAssets'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useToast } from '@/hooks/useToast'
import { loginSchema } from '@/schemas/authSchemas'
import { mapAuthError } from '@/utils/authErrors'
import { getSafeReturnPath } from '@/utils/safeRedirect'

export function LoginPage() {
  useDocumentTitle('Log in', 'Sign in to your FingerSnap organiser account.')

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { signIn, signInGoogle, isConfigured } = useAuth()
  const { addToast } = useToast()

  const [formError, setFormError] = useState('')
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState('')
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)

  const returnTo = getSafeReturnPath(searchParams.get('returnTo'), ROUTES.dashboard)
  const signupUrl = `${ROUTES.signup}${searchParams.get('returnTo') ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = async (values) => {
    if (!isConfigured || isSubmitting) return
    setFormError('')
    setNeedsVerificationEmail('')

    try {
      await signIn({ email: values.email, password: values.password })
      addToast({ variant: 'success', title: 'Signed in successfully' })
      navigate(returnTo, { replace: true })
    } catch (err) {
      const code = String(err?.code || '').toLowerCase()
      const msg = String(err?.message || '').toLowerCase()
      if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
        setNeedsVerificationEmail(values.email.trim())
        try {
          sessionStorage.setItem(BRAND.storageKeys.pendingVerifyEmail, values.email.trim())
        } catch {
          // Ignore session storage errors
        }
      }
      setFormError(mapAuthError(err, 'Could not sign you in. Check your credentials and try again.'))
    }
  }

  const handleGoogleSignIn = async () => {
    if (!isConfigured || isGoogleLoading) return
    setFormError('')
    setIsGoogleLoading(true)
    try {
      await signInGoogle({ returnTo })
    } catch (err) {
      setIsGoogleLoading(false)
      setFormError(mapAuthError(err, 'Google sign-in could not be started.'))
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to manage your events, QR codes, and guest galleries."
      image={IMAGES.sunsetCover}
      imageAlt="Guests relaxing on a golden hour Pune rooftop terrace under warm string lights"
      footer={
        <>
          New to FingerSnap?{' '}
          <Link to={signupUrl} className="font-semibold text-primary hover:text-primary-hover">
            Create an organiser account
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <BackendConfigNotice compact />

        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-3.5 py-3 text-xs leading-relaxed text-ink"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
            <div className="space-y-1">
              <p>{formError}</p>
              {needsVerificationEmail ? (
                <Link
                  to={`${ROUTES.verifyEmail}?email=${encodeURIComponent(needsVerificationEmail)}&returnTo=${encodeURIComponent(returnTo)}`}
                  className="inline-block font-semibold text-primary underline underline-offset-2"
                >
                  Go to email verification
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}

        <GoogleAuthButton
          onClick={handleGoogleSignIn}
          loading={isGoogleLoading}
          disabled={!isConfigured || isSubmitting}
        />

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-line" />
          <span className="mx-3 shrink-0 text-xs text-ink-tertiary">or continue with email</span>
          <div className="flex-grow border-t border-line" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Email address" htmlFor="login-email" error={errors.email?.message}>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              disabled={!isConfigured || isSubmitting}
              error={errors.email?.message}
              {...register('email')}
            />
          </Field>

          <Field label="Password" htmlFor="login-password" error={errors.password?.message}>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              disabled={!isConfigured || isSubmitting}
              error={errors.password?.message}
              {...register('password')}
            />
          </Field>

          <div className="flex justify-end">
            <Link
              to={ROUTES.forgotPassword}
              className="text-xs font-medium text-primary hover:text-primary-hover"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={!isConfigured || isSubmitting || isGoogleLoading}
            className="w-full"
          >
            {isSubmitting ? 'Signing in...' : 'Log in'}
          </Button>
        </form>
      </div>
    </AuthLayout>
  )
}

export default LoginPage
