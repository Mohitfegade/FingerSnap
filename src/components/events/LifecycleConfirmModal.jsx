import { AlertCircle, Archive, EyeOff, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

const LIFECYCLE_CONFIG = {
  unpublish: {
    title: 'Unpublish this event?',
    subtitle: 'Take the guest page offline immediately while keeping your setup.',
    body: 'Guest access will be disabled immediately. All existing event data is retained, you can publish again anytime, and your event URL and printed QR code stay preserved.',
    confirmLabel: 'Unpublish event',
    pendingLabel: 'Unpublishing...',
    variant: 'danger',
    icon: EyeOff,
    iconClass: 'text-warning',
  },
  archive: {
    title: 'Archive this event?',
    subtitle: 'Move this event out of active lists and store it for reference.',
    body: 'This moves the event to Archived and disables guest access immediately. All event data is retained and you can restore it to draft later.',
    confirmLabel: 'Archive event',
    pendingLabel: 'Archiving...',
    variant: 'danger',
    icon: Archive,
    iconClass: 'text-ink-secondary',
  },
  restore: {
    title: 'Restore event to draft?',
    subtitle: 'Bring this archived event back into your drafts.',
    body: 'This event will return to Draft status so you can review or update it. It will NOT publish automatically — guest access remains disabled until you publish it again.',
    confirmLabel: 'Restore to draft',
    pendingLabel: 'Restoring...',
    variant: 'primary',
    icon: RotateCcw,
    iconClass: 'text-primary',
  },
}

function formatLifecycleError(rawMessage) {
  if (!rawMessage) return ''
  if (rawMessage.includes('MODULE_04_MIGRATION_REQUIRED')) {
    return import.meta.env.DEV
      ? 'This action requires the latest FingerSnap database update (Module 04 migration). Apply the migration in Supabase and try again.'
      : 'This event action is temporarily unavailable. Please try again in a moment.'
  }
  return rawMessage
}

export function LifecycleConfirmModal({
  mode,
  event,
  open,
  onClose,
  onConfirm,
  isSubmitting = false,
  errorMessage = '',
}) {
  const config = LIFECYCLE_CONFIG[mode] || LIFECYCLE_CONFIG.archive
  const Icon = config.icon
  const title = event?.title || 'this event'
  const formattedError = formatLifecycleError(errorMessage)

  return (
    <Modal
      open={Boolean(open && event && mode)}
      onClose={isSubmitting ? undefined : onClose}
      size="sm"
      title={config.title}
      description={`“${title}” — ${config.subtitle}`}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-line bg-bg-secondary p-3.5 text-sm text-ink-secondary">
          <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${config.iconClass}`} aria-hidden="true" />
          <p className="leading-relaxed">{config.body}</p>
        </div>

        {formattedError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-sm text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formattedError}</span>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end sm:gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={config.variant}
            disabled={isSubmitting}
            onClick={() => onConfirm?.(event)}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {config.pendingLabel}
              </>
            ) : (
              config.confirmLabel
            )}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
