import { AlertCircle, Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

export function DeleteEventModal({
  event,
  open,
  onClose,
  onConfirm,
  isDeleting = false,
  errorMessage = '',
}) {
  const title = event?.title || 'Untitled draft'

  return (
    <Modal
      open={Boolean(open && event)}
      onClose={isDeleting ? undefined : onClose}
      size="sm"
      title="Delete draft permanently?"
      description={`Remove “${title}” from your FingerSnap account.`}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-line bg-bg-secondary p-3.5 text-sm text-ink-secondary">
          <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
          <p className="leading-relaxed">
            This permanently deletes this draft event, including its details, cover selection, and
            saved settings. Only draft events can be deleted, and this action cannot be undone.
          </p>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-sm text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end sm:gap-2.5">
          <Button
            variant="outline"
            disabled={isDeleting}
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={isDeleting}
            onClick={() => onConfirm?.(event)}
            className="w-full sm:w-auto"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Deleting...
              </>
            ) : (
              'Delete draft'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
