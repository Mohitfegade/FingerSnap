import { useEffect, useId, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { AlertCircle, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { MAX_GUEST_NAME_LENGTH, guestNameSchema, sanitizeGuestName } from '@/schemas/guestSchema'

export function JoinEventSheet({
  open,
  onClose,
  eventTitle,
  onJoin,
  isJoining = false,
  errorMessage = '',
}) {
  const shouldReduceMotion = useReducedMotion()
  const titleId = useId()
  const promptId = useId()
  const inputId = useId()
  const helperId = useId()
  const inputRef = useRef(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(guestNameSchema),
    defaultValues: {
      displayName: '',
    },
  })

  const { ref: registerRef, ...displayNameField } = register('displayName')

  useEffect(() => {
    if (!open) return undefined

    reset({ displayName: '' })

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true })
    }, 120)

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !isJoining) {
        onClose?.()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, isJoining, onClose, reset])

  const handleBackdropClick = () => {
    if (!isJoining) {
      onClose?.()
    }
  }

  const submitWithName = handleSubmit(async (values) => {
    if (isJoining) return
    const sanitized = sanitizeGuestName(values.displayName)
    await onJoin?.(sanitized)
  })

  const handleJoinAnonymously = async () => {
    if (isJoining) return
    await onJoin?.('')
  }

  const fieldError = errors.displayName?.message
  const combinedError = errorMessage || ''

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={promptId}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.16 }}
            onClick={handleBackdropClick}
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.985 }}
            transition={{
              duration: shouldReduceMotion ? 0.01 : 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 w-full max-w-md rounded-t-3xl border-t border-line bg-surface shadow-[var(--shadow-overlay)] sm:rounded-2xl sm:border"
          >
            {/* Subtle drag handle indicator on mobile bottom sheet */}
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-line-strong" />
            </div>

            <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-1 sm:px-6 sm:pt-6">
              <div className="min-w-0">
                <p className="text-xs font-medium tracking-[0.04em] text-primary uppercase">
                  Welcome to
                </p>
                <h2
                  id={titleId}
                  className="mt-1 font-[var(--font-heading)] text-xl font-extrabold leading-tight tracking-[-0.025em] text-ink break-words sm:text-[1.375rem]"
                >
                  {eventTitle || 'this event'}
                </h2>
              </div>

              <IconButton
                label="Close dialog"
                variant="ghost"
                size="sm"
                onClick={onClose}
                disabled={isJoining}
                className="-mr-1 -mt-0.5 shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>

            <form
              onSubmit={submitWithName}
              noValidate
              className="space-y-4 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6"
            >
              <div className="space-y-1.5">
                <label
                  id={promptId}
                  htmlFor={inputId}
                  className="block text-sm font-medium text-ink"
                >
                  What should we call you?
                </label>

                <Input
                  id={inputId}
                  ref={(node) => {
                    registerRef(node)
                    inputRef.current = node
                  }}
                  type="text"
                  autoComplete="nickname"
                  placeholder="Your name — optional"
                  maxLength={MAX_GUEST_NAME_LENGTH}
                  disabled={isJoining}
                  error={Boolean(fieldError)}
                  aria-describedby={fieldError ? undefined : helperId}
                  className="h-11"
                  {...displayNameField}
                />

                {fieldError ? (
                  <p role="alert" className="text-xs font-medium text-error">
                    {fieldError}
                  </p>
                ) : (
                  <p id={helperId} className="text-xs text-ink-tertiary">
                    No account, email, or password needed.
                  </p>
                )}
              </div>

              {combinedError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-sm leading-snug text-error"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{combinedError}</span>
                </div>
              ) : null}

              <div className="flex flex-col gap-2 pt-1">
                <Button
                  type="submit"
                  size="lg"
                  disabled={isJoining}
                  className="w-full"
                >
                  {isJoining ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Joining...
                    </>
                  ) : (
                    'Continue'
                  )}
                </Button>

                <button
                  type="button"
                  disabled={isJoining}
                  onClick={handleJoinAnonymously}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink disabled:pointer-events-none disabled:opacity-50"
                >
                  Join without a name
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  )
}
