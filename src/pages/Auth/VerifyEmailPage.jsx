import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, MailCheck, RefreshCw } from 'lucide-react'
import { AuthLayout } from '@/layouts/AuthLayout'
import { BackendConfigNotice } from '@/components/auth/BackendConfigNotice'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { BRAND } from '@/constants/brand'
import { ROUTES } from '@/constants/routes'
import { IMAGES } from '@/data/mediaAssets'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { mapAuthError } from '@/utils/authErrors'
import { maskEmail } from '@/utils/maskEmail'
import { getSafeReturnPath } from '@/utils/safeRedirect'

const COOLDOWN_SECONDS = 60

function readInitialCooldown() {
  try {
    const until = Number(sessionStorage.getItem(BRAND.storageKeys.resendCooldownUntil) || 0)
    const remaining = Math.ceil((until - Date.now()) / 1000)
    return remaining > 0 ? remaining : 0
  } catch {
    return 0
  }
}

export function VerifyEmailPage() {
  useDocumentTitle('Verify your email', 'Confirm your email address to activate your FingerSnap account.')

  const [searchParams] = useSearchParams()
  const { isAuthenticated, isConfigured, resendVerification } = useAuth()

  const initialEmail =
    searchParams.get('email') ||
    (() => {
      try {
        return sessionStorage.getItem(BRAND.storageKeys.pendingVerifyEmail) || ''
      } catch {
        return ''
      }
    })()

  const returnTo = getSafeReturnPath(searchParams.get('returnTo'), ROUTES.dashboard)
  const linkStatus = searchParams.get('status')
  const errorDesc = searchParams.get('error_description')

  const [emailInput, setEmailInput] = useState(initialEmail)
  const [editingEmail, setEditingEmail] = useState(!initialEmail)
  const [cooldown, setCooldown] = useState(readInitialCooldown)
  const [isSending, setIsSending] = useState(false)
  const [feedback, setFeedback] = useState({ type: '', message: '' })

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const handleResend = async () => {
    const trimmed = emailInput.trim()
    if (!trimmed || !trimmed.includes('@')) {
      setFeedback({ type: 'error', message: 'Enter a valid email address first.' })
      setEditingEmail(true)
      return
    }
    if (!isConfigured || isSending || cooldown > 0) return

    setIsSending(true)
    setFeedback({ type: '', message: '' })
    try {
      await resendVerification({ email: trimmed, returnTo })
      try {
        sessionStorage.setItem(BRAND.storageKeys.pendingVerifyEmail, trimmed)
        sessionStorage.setItem(
          BRAND.storageKeys.resendCooldownUntil,
          String(Date.now() + COOLDOWN_SECONDS * 1000),
        )
      } catch {
        // Ignore storage error
      }
      setCooldown(COOLDOWN_SECONDS)
      setEditingEmail(false)
      setFeedback({
        type: 'success',
        message: 'A fresh confirmation email has been sent. Please check your inbox and spam folder.',
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        message: mapAuthError(err, 'Could not resend confirmation email right now.'),
      })
    } finally {
      setIsSending(false)
    }
  }

  const displayEmail = maskEmail(emailInput)

  return (
    <AuthLayout
      title={isAuthenticated || linkStatus === 'verified' ? 'Email verified' : 'Check your email'}
      subtitle={
        isAuthenticated || linkStatus === 'verified'
          ? 'Your organiser email is confirmed and ready to use.'
          : 'Click the confirmation link we sent to activate your FingerSnap account.'
      }
      image={IMAGES.collegeFest1}
      imageAlt="Smiling college friends under outdoor evening fairy lights"
      footer={
        <Link to={ROUTES.login} className="font-medium text-ink-secondary hover:text-ink">
          Return to log in
        </Link>
      }
    >
      <div className="space-y-5">
        <BackendConfigNotice compact />

        {isAuthenticated || linkStatus === 'verified' ? (
          <div className="space-y-4 rounded-xl border border-success/25 bg-[var(--color-success-soft)] p-5">
            <div className="flex items-start gap-2.5 text-sm text-ink">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
              <p className="leading-relaxed">
                Verification succeeded. Continue to your organiser dashboard to create and save
                cloud event drafts.
              </p>
            </div>
            <Link to={returnTo} className="inline-block">
              <Button size="sm">Continue to dashboard</Button>
            </Link>
          </div>
        ) : (
          <>
            {linkStatus === 'error' || errorDesc ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-3.5 py-3 text-xs leading-relaxed text-ink"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
                <p>
                  {mapAuthError(
                    { message: errorDesc || 'expired' },
                    'This confirmation link is invalid or has expired. Resend a fresh link below.',
                  )}
                </p>
              </div>
            ) : null}

            <div className="rounded-xl border border-line bg-bg-secondary p-5 text-sm">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                  <MailCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-ink">Confirmation sent</p>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {displayEmail ? (
                      <>
                        We sent a verification link to{' '}
                        <span className="font-medium text-ink">{displayEmail}</span>. Open it in
                        this browser to sign in.
                      </>
                    ) : (
                      'Enter your email address below if you need us to resend your confirmation link.'
                    )}
                  </p>
                </div>
              </div>
            </div>

            {editingEmail ? (
              <Field label="Email address" htmlFor="verify-email-input">
                <Input
                  id="verify-email-input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                />
              </Field>
            ) : null}

            {feedback.message ? (
              <p
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`text-xs font-medium ${feedback.type === 'error' ? 'text-error' : 'text-success'}`}
              >
                {feedback.message}
              </p>
            ) : null}

            <div className="flex flex-col gap-2.5">
              <Button
                type="button"
                size="lg"
                disabled={!isConfigured || isSending || cooldown > 0}
                onClick={handleResend}
                className="w-full"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                {isSending
                  ? 'Sending...'
                  : cooldown > 0
                    ? `Resend available in ${cooldown}s`
                    : 'Resend verification email'}
              </Button>

              {!editingEmail ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingEmail(true)}
                  className="w-full"
                >
                  Change email address
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </AuthLayout>
  )
}

export default VerifyEmailPage
