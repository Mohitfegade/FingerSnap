import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Globe,
  Info,
  Loader2,
  Lock,
  MapPin,
  MinusCircle,
  RefreshCw,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { ROUTES } from '@/constants/routes'
import { resolveEventCover } from '@/data/coverPresets'
import { getPublicPrivacyLabel, getPublishBlockers } from '@/utils/eventHelpers'
import { buildPublicEventUrl } from '@/utils/eventUrls'
import { formatEventDate } from '@/utils/formatters'

const PERMISSION_SUMMARIES = [
  { key: 'allow_uploads', label: 'Uploads', onLabel: 'On', offLabel: 'Off' },
  { key: 'allow_downloads', label: 'Downloads', onLabel: 'On', offLabel: 'Off' },
  { key: 'allow_likes', label: 'Likes', onLabel: 'Saved (not yet live)', offLabel: 'Off' },
  { key: 'require_approval', label: 'Approval', onLabel: 'Required', offLabel: 'Off' },
]

function formatPublishErrorMessage(rawMessage) {
  if (!rawMessage) return ''
  if (rawMessage.includes('MODULE_04_MIGRATION_REQUIRED')) {
    return import.meta.env.DEV
      ? 'Publishing requires the latest FingerSnap database update (Module 04 migration). Apply the migration in Supabase and try again.'
      : 'Event publishing is temporarily unavailable. Please try again in a moment.'
  }
  return rawMessage
}

export function PublishConfirmModal({
  open,
  onClose,
  event,
  onConfirm,
  isPublishing = false,
  errorMessage = '',
}) {
  const blockers = useMemo(() => (event ? getPublishBlockers(event) : []), [event])
  const isBlocked = blockers.length > 0

  const cover = useMemo(
    () => (event ? resolveEventCover(event.cover_image_path, event.event_type) : null),
    [event],
  )

  const publicUrlInfo = useMemo(
    () => (event?.slug ? buildPublicEventUrl(event.slug) : null),
    [event],
  )

  const formattedError = formatPublishErrorMessage(errorMessage)
  const visibilityLabel = event ? getPublicPrivacyLabel(event.privacy_mode) : 'Link & QR code only'

  const handleConfirm = () => {
    if (!event || isBlocked || isPublishing) return
    onConfirm?.(event)
  }

  return (
    <Modal
      open={Boolean(open && event)}
      onClose={isPublishing ? undefined : onClose}
      size="md"
      title={isBlocked ? 'Finish setup before publishing' : 'Ready to publish your event?'}
      description={
        isBlocked
          ? 'Resolve the items below before your event page can go live. All saved details stay intact.'
          : 'Your event page will become available through its unique sharing link and QR code.'
      }
    >
      {event ? (
        <div className="space-y-5">
          {isBlocked ? (
            <>
              <div className="rounded-xl border border-warning/25 bg-[var(--color-warning-soft)] p-3.5 text-sm text-ink">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <p className="leading-relaxed text-ink-secondary">
                    This draft cannot be published yet. Jump to any item below to update it —
                    none of your saved input will be lost.
                  </p>
                </div>
              </div>

              <ul className="space-y-2.5">
                {blockers.map((blocker, index) => {
                  const key = blocker.id || blocker.code || `${blocker.step || 1}-${index}`
                  const title = blocker.label || blocker.title || 'Required setting'
                  const description =
                    blocker.description ||
                    blocker.message ||
                    blocker.reason ||
                    'Update this setting before publishing.'
                  const step =
                    blocker.step === 1 || blocker.step === 2 || blocker.step === 3
                      ? blocker.step
                      : null
                  const isPrivacyBlocker = String(blocker.id || blocker.code || '')
                    .toLowerCase()
                    .includes('privacy')

                  return (
                    <li
                      key={key}
                      className="flex flex-col gap-3 rounded-xl border border-line bg-bg-secondary p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        {isPrivacyBlocker ? (
                          <Lock
                            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">{title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                            {description}
                          </p>
                        </div>
                      </div>

                      {step ? (
                        <Link
                          to={ROUTES.dashboardEventEdit(event.id, step)}
                          onClick={onClose}
                          className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface px-3 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:border-line-strong hover:bg-surface-muted"
                        >
                          Go to step {step}
                        </Link>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <>
              {/* Photography-focused event summary card */}
              <div className="overflow-hidden rounded-xl border border-line bg-bg-secondary">
                <div className="flex flex-col gap-0 sm:flex-row">
                  {cover ? (
                    <div className="relative h-36 w-full shrink-0 overflow-hidden bg-surface-muted sm:h-auto sm:w-40">
                      <img
                        src={cover.src}
                        alt={cover.alt}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  ) : null}

                  <div className="min-w-0 flex-1 space-y-2.5 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary">
                        <Globe className="h-3 w-3" aria-hidden="true" />
                        {visibilityLabel}
                      </Badge>
                    </div>

                    <h3 className="font-[var(--font-heading)] text-base font-bold leading-snug text-ink break-words">
                      {event.title}
                    </h3>

                    <div className="space-y-1 text-xs text-ink-secondary">
                      <p className="flex items-center gap-1.5">
                        <Calendar
                          className="h-3.5 w-3.5 shrink-0 text-ink-tertiary"
                          aria-hidden="true"
                        />
                        <span>
                          {event.event_date ? formatEventDate(event.event_date) : 'Date not set'}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin
                          className="h-3.5 w-3.5 shrink-0 text-ink-tertiary"
                          aria-hidden="true"
                        />
                        <span className="truncate">{event.location || 'Location not set'}</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Guest permissions summary */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-ink-tertiary">Guest permissions</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PERMISSION_SUMMARIES.map((item) => {
                    const enabled = Boolean(event[item.key])
                    return (
                      <div
                        key={item.key}
                        className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs"
                      >
                        {enabled ? (
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-success"
                            aria-hidden="true"
                          />
                        ) : (
                          <MinusCircle
                            className="h-3.5 w-3.5 shrink-0 text-ink-tertiary"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{item.label}</p>
                          <p className="text-[11px] text-ink-tertiary">
                            {enabled ? item.onLabel : item.offLabel}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Public link preview */}
              {publicUrlInfo ? (
                <div className="space-y-1.5 rounded-xl border border-line bg-bg-secondary p-3.5">
                  <p className="text-[11px] font-medium tracking-[0.04em] text-ink-tertiary uppercase">
                    Public event link
                  </p>
                  <p className="font-mono text-xs text-ink break-all">{publicUrlInfo.url}</p>
                  <p className="text-[11px] text-ink-tertiary">
                    This URL slug stays permanently reserved so printed QR codes remain valid.
                  </p>
                </div>
              ) : null}

              {publicUrlInfo?.isLocalhost ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-warning/25 bg-[var(--color-warning-soft)] p-3 text-xs text-ink"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <p className="leading-relaxed text-ink-secondary">
                    This link points to a local address (<code className="font-mono">localhost</code>
                    ). Guests on other devices will not be able to scan or open it until you deploy
                    or configure a public site origin.
                  </p>
                </div>
              ) : null}

              <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-xs text-ink-secondary">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="leading-relaxed">
                  Guests can join immediately with your link or QR code — no account needed. Guest
                  uploads follow your event permissions and plan limits (Free: 30 photos, 0 videos).
                </p>
              </div>
            </>
          )}

          {formattedError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3.5 text-sm text-error sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="leading-relaxed">{formattedError}</span>
              </div>
              {!isBlocked ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPublishing}
                  onClick={handleConfirm}
                  className="shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={isPublishing}
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              Back to editing
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isBlocked || isPublishing}
              onClick={handleConfirm}
              className="w-full sm:w-auto"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Publishing...
                </>
              ) : (
                'Publish event'
              )}
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
