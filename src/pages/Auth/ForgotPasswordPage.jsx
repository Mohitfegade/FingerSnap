import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react'
import { AuthLayout } from '@/layouts/AuthLayout'
import { BackendConfigNotice } from '@/components/auth/BackendConfigNotice'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { ROUTES } from '@/constants/routes'
import { IMAGES } from '@/data/mediaAssets'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { forgotPasswordSchema } from '@/schemas/authSchemas'
import { mapAuthError } from '@/utils/authErrors'

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot password', 'Request a password reset link for your FingerSnap account.')

  const { sendPasswordReset, isConfigured } = useAuth()
  const [submitted, setSubmitted] = useState(false)
  const [formError, setFormError] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    defaultValues: { email: '' },
  })

  const onSubmit = async (values) => {
    if (!isConfigured || isSubmitting) return
    setFormError('')
    try {
      await sendPasswordReset(values.email)
      setSubmitted(true)
    } catch (err) {
      setFormError(mapAuthError(err, 'Could not request a reset link right now.'))
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your organiser email and we’ll send a recovery link if an account matches."
      image={IMAGES.rooftopAcoustic}
      imageAlt="Indie acoustic guitarist singing on a rooftop terrace under golden hour string lights"
      footer={
        <Link
          to={ROUTES.login}
          className="inline-flex items-center gap-1.5 font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to log in
        </Link>
      }
    >
      <div className="space-y-5">
        <BackendConfigNotice compact />

        {submitted ? (
          <div
            role="status"
            className="space-y-3 rounded-xl border border-success/25 bg-[var(--color-success-soft)] p-5 text-sm text-ink"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
              <div>
                <p className="font-semibold">Check your email inbox</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  If an account is associated with that email address, we’ve sent a password reset
                  link. The link expires shortly for your security. Check spam if it doesn’t arrive.
                </p>
              </div>
            </div>
            <div className="pt-1">
              <Link to={ROUTES.login}>
                <Button variant="outline" size="sm">
                  Return to log in
                </Button>
              </Link>
            </div>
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
              <Field label="Email address" htmlFor="forgot-email" error={errors.email?.message}>
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  disabled={!isConfigured || isSubmitting}
                  error={errors.email?.message}
                  {...register('email')}
                />
              </Field>

              <Button type="submit" size="lg" disabled={!isConfigured || isSubmitting} className="w-full">
                {isSubmitting ? 'Sending reset link...' : 'Send reset link'}
              </Button>
            </form>
          </>
        )}
      </div>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
