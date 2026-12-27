import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle } from 'lucide-react'
import { AuthLayout } from '@/layouts/AuthLayout'
import { BackendConfigNotice } from '@/components/auth/BackendConfigNotice'
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { BRAND } from '@/constants/brand'
import { ROUTES } from '@/constants/routes'
import { IMAGES } from '@/data/mediaAssets'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useToast } from '@/hooks/useToast'
import { signupSchema } from '@/schemas/authSchemas'
import { mapAuthError } from '@/utils/authErrors'
import { getSafeReturnPath } from '@/utils/safeRedirect'

export function SignupPage() {
  useDocumentTitle(
    'Create account',
    'Create a FingerSnap organiser account to create, publish, and manage event albums.',
  )

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { signUp, signInGoogle, isConfigured } = useAuth()
  const { addToast } = useToast()

  const [formError, setFormError] = useState('')
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)

  const returnTo = getSafeReturnPath(searchParams.get('returnTo'), ROUTES.dashboard)
  const loginUrl = `${ROUTES.login}${searchParams.get('returnTo') ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signupSchema),
    mode: 'onChange',
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  })

  const passwordValue = useWatch({ control, name: 'password' }) || ''

  const onSubmit = async (values) => {
    if (!isConfigured || isSubmitting) return
    setFormError('')

    try {
      const result = await signUp({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        returnTo,
      })

      // If email confirmation is active, Supabase returns user with session = null
      if (!result?.session) {
        try {
          sessionStorage.setItem(BRAND.storageKeys.pendingVerifyEmail, values.email.trim())
        } catch {
          // Ignore storage error
        }
        navigate(
          `${ROUTES.verifyEmail}?email=${encodeURIComponent(values.email.trim())}&returnTo=${encodeURIComponent(returnTo)}`,
          { replace: true },
        )
        return
      }

      addToast({ variant: 'success', title: 'Account created' })
      navigate(returnTo, { replace: true })
    } catch (err) {
      setFormError(mapAuthError(err, 'Could not create your account right now. Please try again.'))
    }
  }

  const handleGoogleSignUp = async () => {
    if (!isConfigured || isGoogleLoading) return
    setFormError('')
    setIsGoogleLoading(true)
    try {
      await signInGoogle({ returnTo })
    } catch (err) {
      setIsGoogleLoading(false)
      setFormError(mapAuthError(err, 'Google sign-up could not be started.'))
    }
  }

  return (
    <AuthLayout
      title="Create your organiser account"
      subtitle="Create events, publish QR-shared galleries, and collect photos and videos from every guest."
      image={IMAGES.weddingHaldi2}
      imageAlt="Friends tossing yellow marigold petals over a laughing couple during an outdoor haldi ceremony"
      footer={
        <>
          Already have an account?{' '}
          <Link to={loginUrl} className="font-semibold text-primary hover:text-primary-hover">
            Log in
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
            <p>{formError}</p>
          </div>
        ) : null}

        <GoogleAuthButton
          onClick={handleGoogleSignUp}
          loading={isGoogleLoading}
          disabled={!isConfigured || isSubmitting}
          label="Sign up with Google"
        />

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-line" />
          <span className="mx-3 shrink-0 text-xs text-ink-tertiary">or sign up with email</span>
          <div className="flex-grow border-t border-line" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Full name" htmlFor="signup-name" error={errors.fullName?.message}>
            <Input
              id="signup-name"
              type="text"
              autoComplete="name"
              placeholder="e.g. Meera Joshi"
              disabled={!isConfigured || isSubmitting}
              error={errors.fullName?.message}
              {...register('fullName')}
            />
          </Field>

          <Field label="Email address" htmlFor="signup-email" error={errors.email?.message}>
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              disabled={!isConfigured || isSubmitting}
              error={errors.email?.message}
              {...register('email')}
            />
          </Field>

          <Field label="Password" htmlFor="signup-password" error={errors.password?.message}>
            <PasswordInput
              id="signup-password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              disabled={!isConfigured || isSubmitting}
              error={errors.password?.message}
              {...register('password')}
            />
            <PasswordStrengthMeter password={passwordValue} />
          </Field>

          <Field
            label="Confirm password"
            htmlFor="signup-confirm-password"
            error={errors.confirmPassword?.message}
          >
            <PasswordInput
              id="signup-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              disabled={!isConfigured || isSubmitting}
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
          </Field>

          <div className="space-y-1.5">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-ink-secondary">
              <input
                type="checkbox"
                disabled={!isConfigured || isSubmitting}
                className="mt-0.5 h-4 w-4 rounded accent-[#6C47FF]"
                {...register('acceptTerms')}
              />
              <span>
                I agree to the{' '}
                <Link
                  to={ROUTES.terms}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-ink underline underline-offset-2 hover:text-primary"
                >
                  Terms of Use
                </Link>{' '}
                and{' '}
                <Link
                  to={ROUTES.privacy}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-ink underline underline-offset-2 hover:text-primary"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
            {errors.acceptTerms ? (
              <p role="alert" className="text-xs font-medium text-error">
                {errors.acceptTerms.message}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={!isConfigured || isSubmitting || isGoogleLoading}
            className="w-full"
          >
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>
      </div>
    </AuthLayout>
  )
}

export default SignupPage
