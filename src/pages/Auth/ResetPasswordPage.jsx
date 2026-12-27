import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { AuthLayout } from '@/layouts/AuthLayout'
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen'
import { BackendConfigNotice } from '@/components/auth/BackendConfigNotice'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Input'
import { ROUTES } from '@/constants/routes'
import { IMAGES } from '@/data/mediaAssets'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { resetPasswordSchema } from '@/schemas/authSchemas'
import { mapAuthError } from '@/utils/authErrors'

export function ResetPasswordPage() {
  useDocumentTitle('Set new password', 'Choose a new password for your FingerSnap organiser account.')

  const {
    session,
    isConfigured,
    isInitializing,
    isPermanentUser,
    isRecoverySession,
    updatePassword,
    clearRecoveryFlag,
  } = useAuth()

  const [completed, setCompleted] = useState(false)
  const [formError, setFormError] = useState('')

  const hashError = useMemo(() => {
    if (typeof window === 'undefined') return ''
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const search = new URLSearchParams(window.location.search)
    const errDesc = params.get('error_description') || search.get('error_description')
    const errCode = params.get('error_code') || search.get('error_code') || params.get('error')
    if (!errDesc && !errCode) return ''
    return mapAuthError(
      { code: errCode, message: errDesc || 'Recovery link expired' },
      'This password reset link is invalid or has expired. Request a new link.',
    )
  }, [])

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onChange',
    defaultValues: { password: '', confirmPassword: '' },
  })

  const passwordValue = useWatch({ control, name: 'password' }) || ''

  const hasValidSession = Boolean(session && isPermanentUser && isRecoverySession)

  const onSubmit = async (values) => {
    if (!isConfigured || !hasValidSession || isSubmitting) return
    setFormError('')
    try {
      await updatePassword(values.password)
      clearRecoveryFlag()
      setCompleted(true)
    } catch (err) {
      setFormError(mapAuthError(err, 'Could not update your password. Request a fresh recovery link.'))
    }
  }

  if (isInitializing) {
    return (
      <AuthLayout title="Verifying recovery link" image={IMAGES.rooftopAcoustic}>
        <AuthLoadingScreen message="Validating your password reset session..." />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password to secure your organiser account."
      image={IMAGES.rooftopAcoustic}
      imageAlt="Acoustic guitarist performing at sunset"
      footer={
        <Link to={ROUTES.login} className="font-medium text-ink-secondary hover:text-ink">
          Return to log in
        </Link>
      }
    >
      <div className="space-y-5">
        <BackendConfigNotice compact />

        {completed ? (
          <div
            role="status"
            className="space-y-4 rounded-xl border border-success/25 bg-[var(--color-success-soft)] p-5 text-sm text-ink"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
              <div>
                <p className="font-semibold">Password updated</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Your password has been changed successfully. You can now open your organiser
                  dashboard.
                </p>
              </div>
            </div>
            <Link to={ROUTES.dashboard} className="inline-block">
              <Button size="sm">Go to dashboard</Button>
            </Link>
          </div>
        ) : hashError || (isConfigured && !hasValidSession) ? (
          <div
            role="alert"
            className="space-y-4 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-5 text-sm text-ink"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden="true" />
              <div>
                <p className="font-semibold">Recovery link invalid or expired</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {hashError ||
                    'Open the password reset link directly from your email inbox, or request a new recovery email.'}
                </p>
              </div>
            </div>
            <Link to={ROUTES.forgotPassword} className="inline-block">
              <Button size="sm" variant="outline">
                Request a new reset link
              </Button>
            </Link>
          </div>
        ) : (
          <>
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-3.5 py-3 text-xs leading-relaxed text-ink"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
                <p>{formError}</p>
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <Field label="New password" htmlFor="reset-password" error={errors.password?.message}>
                <PasswordInput
                  id="reset-password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  disabled={!isConfigured || isSubmitting}
                  error={errors.password?.message}
                  {...register('password')}
                />
                <PasswordStrengthMeter password={passwordValue} />
              </Field>

              <Field
                label="Confirm new password"
                htmlFor="reset-confirm-password"
                error={errors.confirmPassword?.message}
              >
                <PasswordInput
                  id="reset-confirm-password"
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  disabled={!isConfigured || isSubmitting}
                  error={errors.confirmPassword?.message}
                  {...register('confirmPassword')}
                />
              </Field>

              <Button type="submit" size="lg" disabled={!isConfigured || isSubmitting} className="w-full">
                {isSubmitting ? 'Updating password...' : 'Update password'}
              </Button>
            </form>
          </>
        )}
      </div>
    </AuthLayout>
  )
}

export default ResetPasswordPage
