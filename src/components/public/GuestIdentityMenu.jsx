import { useEffect, useId, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  Loader2,
  LogOut,
  Moon,
  Pencil,
  Sun,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/cn'
import { MAX_GUEST_NAME_LENGTH, guestNameSchema, sanitizeGuestName } from '@/schemas/guestSchema'
import { mapAuthError } from '@/utils/authErrors'
import { getInitials } from '@/utils/formatters'

export function GuestIdentityMenu({
  eventTitle,
  membership,
  onUpdateName,
  onLeave,
  isUpdating = false,
  isLeaving = false,
}) {
  const { isDark, toggleTheme } = useTheme()
  const shouldReduceMotion = useReducedMotion()
  const menuId = useId()
  const editInputId = useId()
  const containerRef = useRef(null)

  const [menuOpen, setMenuOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [editError, setEditError] = useState('')
  const [leaveError, setLeaveError] = useState('')

  const rawName = typeof membership?.display_name === 'string' ? membership.display_name.trim() : ''
  const displayName = rawName || 'Guest'
  const initials = getInitials(displayName) || 'G'
  const isOwner = Boolean(membership?.is_owner)
  const isActive = membership?.membership_status === 'active'

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(guestNameSchema),
    defaultValues: {
      displayName,
    },
  })

  useEffect(() => {
    if (!menuOpen) return undefined

    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setMenuOpen(false)
      }
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  useEffect(() => {
    if (editOpen) {
      reset({ displayName: rawName })
    }
  }, [editOpen, rawName, reset])

  const handleOpenEdit = () => {
    setMenuOpen(false)
    setEditError('')
    setEditOpen(true)
  }

  const handleCloseEdit = () => {
    if (isUpdating) return
    setEditOpen(false)
    setEditError('')
  }

  const handleOpenLeave = () => {
    setMenuOpen(false)
    setLeaveError('')
    setLeaveOpen(true)
  }

  const handleCloseLeave = () => {
    if (isLeaving) return
    setLeaveOpen(false)
    setLeaveError('')
  }

  const handleScrollToDetails = () => {
    setMenuOpen(false)
    const target = document.getElementById('public-event-top')
    if (target) {
      target.scrollIntoView({
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
        block: 'start',
      })
    }
  }

  const handleToggleTheme = () => {
    toggleTheme()
  }

  const handleSubmitEdit = handleSubmit(async (values) => {
    if (isUpdating) return
    setEditError('')
    try {
      const sanitized = sanitizeGuestName(values.displayName)
      await onUpdateName?.(sanitized)
      setEditOpen(false)
    } catch (err) {
      setEditError(mapAuthError(err, 'Could not update your display name. Please try again.'))
    }
  })

  const handleConfirmLeave = async () => {
    if (isLeaving) return
    setLeaveError('')
    try {
      await onLeave?.()
      setLeaveOpen(false)
    } catch (err) {
      setLeaveError(mapAuthError(err, 'Could not leave this event right now. Please try again.'))
    }
  }

  const nameError = errors.displayName?.message

  return (
    <>
      <div ref={containerRef} className="relative inline-block">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={() => setMenuOpen((prev) => !prev)}
          className="inline-flex h-9 max-w-[220px] cursor-pointer items-center gap-2 rounded-full border border-line bg-surface pl-1 pr-2.5 text-sm font-medium text-ink shadow-[var(--shadow-subtle)] transition-[border-color,background-color] duration-150 hover:border-line-strong hover:bg-bg-secondary sm:max-w-[260px]"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-light text-[11px] font-bold text-primary"
          >
            {initials}
          </span>
          <span className="min-w-0 truncate">{displayName}</span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-ink-tertiary transition-transform duration-150',
              menuOpen && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>

        <AnimatePresence>
          {menuOpen ? (
            <motion.div
              id={menuId}
              role="menu"
              aria-label="Guest options"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: shouldReduceMotion ? 0.01 : 0.14 }}
              className="absolute right-0 z-40 mt-2 w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-[var(--shadow-card)]"
            >
              <div className="border-b border-line px-4 py-3.5">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-bold text-primary"
                  >
                    {initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug text-ink break-words">
                      {displayName}
                    </p>
                    <div className="mt-1">
                      <Badge variant={isOwner ? 'primary' : 'neutral'} className="text-[11px]">
                        {isOwner ? 'Event organiser' : 'Joined guest'}
                      </Badge>
                    </div>
                  </div>
                </div>
                {eventTitle ? (
                  <p className="mt-2.5 truncate text-xs text-ink-tertiary">
                    {eventTitle}
                  </p>
                ) : null}
              </div>

              <div className="p-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleOpenEdit}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <Pencil className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
                  <span>Edit display name</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleScrollToDetails}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <Calendar className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
                  <span>Event details</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleToggleTheme}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  {isDark ? (
                    <Sun className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
                  )}
                  <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
                </button>

                {isActive ? (
                  <>
                    <div className="my-1 border-t border-line" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleOpenLeave}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-error transition-colors hover:bg-[var(--color-error-soft)]"
                    >
                      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Leave event</span>
                    </button>
                  </>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Edit display name modal */}
      <Modal
        open={editOpen}
        onClose={isUpdating ? undefined : handleCloseEdit}
        size="sm"
        title="Edit display name"
        description="Choose how your name appears in this event."
      >
        <form onSubmit={handleSubmitEdit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor={editInputId} className="block text-sm font-medium text-ink">
              Display name
            </label>
            <Input
              id={editInputId}
              type="text"
              autoComplete="nickname"
              placeholder="Your name — leave blank for Guest"
              maxLength={MAX_GUEST_NAME_LENGTH}
              disabled={isUpdating}
              error={Boolean(nameError)}
              className="h-11"
              {...register('displayName')}
            />
            {nameError ? (
              <p role="alert" className="text-xs font-medium text-error">
                {nameError}
              </p>
            ) : (
              <p className="text-xs text-ink-tertiary">
                Up to {MAX_GUEST_NAME_LENGTH} characters. Leave blank to appear as Guest.
              </p>
            )}
          </div>

          {editError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-sm text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{editError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isUpdating}
              onClick={handleCloseEdit}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isUpdating}
              className="w-full sm:w-auto"
            >
              {isUpdating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                'Save name'
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Leave event confirmation modal */}
      <Modal
        open={leaveOpen}
        onClose={isLeaving ? undefined : handleCloseLeave}
        size="sm"
        title="Leave this event?"
        description={eventTitle ? `Remove yourself from “${eventTitle}”.` : undefined}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-ink-secondary">
            Leaving removes you from this event only. Any other events you joined stay untouched,
            and it does not sign out a permanent organiser account.
          </p>

          {leaveError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-sm text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{leaveError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isLeaving}
              onClick={handleCloseLeave}
              className="w-full sm:w-auto"
            >
              Stay
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={isLeaving}
              onClick={handleConfirmLeave}
              className="w-full sm:w-auto"
            >
              {isLeaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Leaving...
                </>
              ) : (
                'Leave event'
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
