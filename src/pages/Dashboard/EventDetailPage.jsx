import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  FileQuestion,
  Globe,
  Image as ImageIcon,
  Images,
  Info,
  Loader2,
  Lock,
  MapPin,
  MinusCircle,
  MoreVertical,
  QrCode,
  RefreshCw,
  Rocket,
  RotateCcw,
  Shield,
  Trash2,
  Users,
} from 'lucide-react'
import { DeleteEventModal } from '@/components/dashboard/DeleteEventModal'
import { EventCoverImage } from '@/components/events/EventCoverImage'
import { EventQRCode } from '@/components/events/EventQRCode'
import { LifecycleConfirmModal } from '@/components/events/LifecycleConfirmModal'
import { PublishConfirmModal } from '@/components/events/PublishConfirmModal'
import { PublishSuccessModal } from '@/components/events/PublishSuccessModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { COVER_PREFIX } from '@/constants/media'
import { ROUTES } from '@/constants/routes'
import { resolveEventCover } from '@/data/coverPresets'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  useArchiveEvent,
  useDeleteEvent,
  useDuplicateEvent,
  useEvent,
  usePublishEvent,
  useRestoreEvent,
  useUnpublishEvent,
} from '@/hooks/useEvents'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { PRIVACY_MODES } from '@/schemas/eventDraftSchema'
import { mapAuthError } from '@/utils/authErrors'
import {
  EVENT_STATUS_META,
  getCategoryLabel,
  getEventReadiness,
  getPublicPrivacyLabel,
  getPublishBlockers,
} from '@/utils/eventHelpers'
import { buildPublicEventUrl } from '@/utils/eventUrls'
import { formatEventDate, formatRelativeTime } from '@/utils/formatters'
import { downloadQrPng } from '@/utils/qrExport'

const PRIMARY_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:bg-primary-hover active:scale-[0.985]'

const OUTLINE_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]'

const PERMISSION_ROWS = [
  {
    key: 'allow_uploads',
    label: 'Guest uploads',
    description:
      'Guests can upload photos and permitted videos without an account (Free plan: 30 photos, 0 videos).',
  },
  {
    key: 'allow_downloads',
    label: 'Permitted downloads',
    description: 'Guests can save media files from the gallery.',
  },
  {
    key: 'allow_likes',
    label: 'Photo likes',
    description: 'Saved for when likes and favourites become available on live albums.',
  },
  {
    key: 'require_approval',
    label: 'Approval before showing',
    description: 'New uploads wait for organiser review before appearing.',
  },
]

function getPrivacyDisplayLabel(mode, isPublished) {
  if (isPublished) return getPublicPrivacyLabel(mode)
  const match = PRIVACY_MODES.find((item) => item.value === mode)
  return match ? match.label : 'Link & QR code only'
}

function getActionErrorMessage(err, fallback) {
  const code = String(err?.code || '')
  const message = String(err?.message || '')
  if (
    code === 'MODULE_04_MIGRATION_REQUIRED' ||
    message.includes('MODULE_04_MIGRATION_REQUIRED')
  ) {
    return 'MODULE_04_MIGRATION_REQUIRED'
  }
  return mapAuthError(err, fallback)
}

async function copyTextWithFallback(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy fallback
    }
  }
  if (typeof document === 'undefined') return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  } catch {
    return false
  }
}

function formatDateWithRelative(isoDate) {
  if (!isoDate) return '—'
  const dateLabel = formatEventDate(isoDate)
  const relLabel = formatRelativeTime(isoDate)
  return relLabel && relLabel !== dateLabel ? `${dateLabel} · ${relLabel}` : dateLabel
}

export function EventDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast } = useToast()

  const { data: event, isLoading, isError, error, refetch } = useEvent(id)
  const deleteEvent = useDeleteEvent()
  const duplicateEvent = useDuplicateEvent()
  const publishEvent = usePublishEvent()
  const unpublishEvent = useUnpublishEvent()
  const archiveEvent = useArchiveEvent()
  const restoreEvent = useRestoreEvent()

  const [menuOpen, setMenuOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const [publishModalOpen, setPublishModalOpen] = useState(false)
  const [publishError, setPublishError] = useState('')
  const [publishedSuccessEvent, setPublishedSuccessEvent] = useState(null)

  const [lifecycleMode, setLifecycleMode] = useState(null)
  const [lifecycleError, setLifecycleError] = useState('')

  const [copiedLink, setCopiedLink] = useState(false)
  const [isDownloadingQr, setIsDownloadingQr] = useState(false)

  const menuContainerRef = useRef(null)
  const qrSvgRef = useRef(null)
  const copyTimerRef = useRef(null)

  useDocumentTitle(
    event?.title || 'Event details',
    'Manage event publishing, sharing links, QR codes, and lifecycle status in FingerSnap.',
  )

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return undefined
    const onPointerDown = (mouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(mouseEvent.target)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (keyEvent) => {
      if (keyEvent.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const readinessItems = useMemo(() => (event ? getEventReadiness(event) : []), [event])
  const publishBlockers = useMemo(() => (event ? getPublishBlockers(event) : []), [event])
  const requiredItems = useMemo(
    () => readinessItems.filter((item) => item.required),
    [readinessItems],
  )
  const requiredCompleteCount = useMemo(
    () => requiredItems.filter((item) => item.complete).length,
    [requiredItems],
  )

  const publicUrlInfo = useMemo(
    () => (event?.slug ? buildPublicEventUrl(event.slug) : null),
    [event],
  )

  const isLifecycleSubmitting =
    unpublishEvent.isPending || archiveEvent.isPending || restoreEvent.isPending

  const handleOpenPublishModal = () => {
    setMenuOpen(false)
    setPublishError('')
    setPublishModalOpen(true)
  }

  const handleConfirmPublish = async () => {
    if (!event || publishEvent.isPending) return
    setPublishError('')
    try {
      const published = await publishEvent.mutateAsync(event.id)
      setPublishModalOpen(false)
      setPublishedSuccessEvent(published)
    } catch (err) {
      setPublishError(
        getActionErrorMessage(err, 'Could not publish this event right now. Please try again.'),
      )
    }
  }

  const handleOpenLifecycle = (mode) => {
    setMenuOpen(false)
    setLifecycleError('')
    setLifecycleMode(mode)
  }

  const handleConfirmLifecycle = async () => {
    if (!event || !lifecycleMode || isLifecycleSubmitting) return
    setLifecycleError('')
    try {
      if (lifecycleMode === 'unpublish') {
        await unpublishEvent.mutateAsync(event.id)
        addToast({
          variant: 'info',
          title: 'Event unpublished',
          description: 'Guest access is now disabled. Your URL and event details are preserved.',
        })
      } else if (lifecycleMode === 'archive') {
        await archiveEvent.mutateAsync(event.id)
        addToast({
          variant: 'info',
          title: 'Event archived',
          description: 'Guest access is disabled and all event details are retained.',
        })
      } else if (lifecycleMode === 'restore') {
        await restoreEvent.mutateAsync(event.id)
        addToast({
          variant: 'success',
          title: 'Restored to draft',
          description: 'The event is now a private draft and will not publish automatically.',
        })
      }
      setLifecycleMode(null)
    } catch (err) {
      setLifecycleError(
        getActionErrorMessage(err, 'Could not update this event status. Please try again.'),
      )
    }
  }

  const handleDuplicate = async () => {
    if (!event || duplicateEvent.isPending) return
    setMenuOpen(false)
    try {
      const created = await duplicateEvent.mutateAsync(event)
      addToast({
        variant: 'success',
        title: 'Draft duplicated',
        description: `Opened “${created.title}”.`,
      })
      navigate(ROUTES.dashboardEventDetail(created.id))
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not duplicate draft',
        description: mapAuthError(err, 'Please try again in a moment.'),
      })
    }
  }

  const handleConfirmDelete = async () => {
    if (!event || deleteEvent.isPending) return
    setDeleteError('')
    try {
      await deleteEvent.mutateAsync(event.id)
      addToast({
        variant: 'info',
        title: 'Draft deleted',
        description: `“${event.title}” was permanently removed.`,
      })
      setDeleteModalOpen(false)
      navigate(ROUTES.dashboardEvents, { replace: true })
    } catch (err) {
      setDeleteError(mapAuthError(err, 'Could not delete this draft. Please try again.'))
    }
  }

  const handleCopyGuestUrl = async () => {
    if (!publicUrlInfo?.url) return
    const ok = await copyTextWithFallback(publicUrlInfo.url)
    if (ok) {
      setCopiedLink(true)
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopiedLink(false), 2200)
      addToast({
        variant: 'success',
        title: 'Guest link copied',
        description: publicUrlInfo.url,
      })
      return
    }
    addToast({
      variant: 'warning',
      title: 'Copy unavailable',
      description: 'Select and copy the URL manually from the field.',
    })
  }

  const handleDownloadQr = async () => {
    if (!event || !qrSvgRef.current || isDownloadingQr) return
    setIsDownloadingQr(true)
    const slugPart = String(event.slug || 'event').replace(/[^a-z0-9-_]/gi, '-')
    try {
      await downloadQrPng(qrSvgRef.current, `${slugPart}-qr`, 1024)
      addToast({
        variant: 'success',
        title: 'QR code downloaded',
        description: 'Saved as a PNG image.',
      })
    } catch {
      addToast({
        variant: 'error',
        title: 'Could not download QR code',
        description: 'Open Share & posters to retry or save the SVG file.',
      })
    } finally {
      setIsDownloadingQr(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton className="h-5 w-64 rounded-md" />
        <LoadingSkeleton className="h-72 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <LoadingSkeleton className="h-96 rounded-2xl lg:col-span-7" />
          <LoadingSkeleton className="h-96 rounded-2xl lg:col-span-5" />
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-tertiary">
          <Link to={ROUTES.dashboard} className="hover:text-ink">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link to={ROUTES.dashboardEvents} className="hover:text-ink">
            My events
          </Link>
        </nav>

        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-14 text-center"
        >
          <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Could not load this event</h1>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {mapAuthError(error, 'We could not fetch this event from your account. Please retry.')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
            <Link to={ROUTES.dashboardEvents} className={OUTLINE_LINK_CLASS}>
              Back to My events
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!event) {
    return (
      <div className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-tertiary">
          <Link to={ROUTES.dashboard} className="hover:text-ink">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link to={ROUTES.dashboardEvents} className="hover:text-ink">
            My events
          </Link>
        </nav>

        <EmptyState
          icon={FileQuestion}
          title="Event not found"
          description="This event does not exist, was deleted, or belongs to a different account."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Link to={ROUTES.dashboardEvents} className={PRIMARY_LINK_CLASS}>
                Back to My events
              </Link>
              <Link to={ROUTES.createEvent} className={OUTLINE_LINK_CLASS}>
                Create new draft
              </Link>
            </div>
          }
        />
      </div>
    )
  }

  const cover = resolveEventCover(event.cover_image_path, event.event_type)
  const isCustomCover =
    typeof event.cover_image_path === 'string' && event.cover_image_path.startsWith(COVER_PREFIX)
  const status = event.status || 'draft'
  const statusMeta = EVENT_STATUS_META[status] || EVENT_STATUS_META.draft
  const categoryLabel = getCategoryLabel(event.event_type)
  const isDraft = status === 'draft'
  const isPublished = status === 'published'
  const isArchived = status === 'archived'
  const isExpired = status === 'expired'
  const canEdit = isDraft || isPublished

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-tertiary"
      >
        <Link to={ROUTES.dashboard} className="transition-colors hover:text-ink">
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link to={ROUTES.dashboardEvents} className="transition-colors hover:text-ink">
          My events
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate text-ink" aria-current="page">
          {event.title}
        </span>
      </nav>

      {/* Event header card */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="relative h-48 w-full overflow-hidden bg-surface-muted sm:h-60 lg:h-64">
          <EventCoverImage
            coverImagePath={event.cover_image_path}
            eventType={event.event_type}
            alt={isCustomCover ? `${event.title} cover` : cover.alt}
            loading="eager"
            className="h-full w-full object-cover object-[50%_22%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
          <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2">
            <Badge variant="overlay">{categoryLabel}</Badge>
            <Badge variant="overlay">
              <ImageIcon className="h-3 w-3" aria-hidden="true" />
              {isCustomCover
                ? 'Custom cover'
                : cover.isPreset
                  ? cover.label
                  : `Default · ${cover.label}`}
            </Badge>
          </div>
        </div>

        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
              <span className="text-xs text-ink-tertiary">
                {isPublished && event.published_at
                  ? `Published ${formatDateWithRelative(event.published_at)}`
                  : statusMeta.description}
              </span>
            </div>

            <h1 className="font-[var(--font-heading)] text-[clamp(1.5rem,2.8vw,2.15rem)] font-extrabold leading-tight tracking-[-0.03em] text-ink break-words">
              {event.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
                {event.event_date ? formatEventDate(event.event_date) : 'Date not set'}
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
                <span className="truncate">{event.location || 'Location not set'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-tertiary">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Updated {formatRelativeTime(event.updated_at || event.created_at)}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isDraft ? (
              <>
                <Link to={ROUTES.dashboardEventEdit(event.id)} className={OUTLINE_LINK_CLASS}>
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  Edit event
                </Link>
                <Button type="button" onClick={handleOpenPublishModal}>
                  <Rocket className="h-4 w-4" aria-hidden="true" />
                  Publish event
                </Button>
              </>
            ) : null}

            {isPublished ? (
              <>
                <Link
                  to={ROUTES.dashboardEventMedia(event.id)}
                  className={OUTLINE_LINK_CLASS}
                >
                  <Images className="h-4 w-4" aria-hidden="true" />
                  Media
                </Link>
                <Link
                  to={ROUTES.dashboardEventParticipants(event.id)}
                  className={OUTLINE_LINK_CLASS}
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  Participants
                </Link>
                {event.slug ? (
                  <Link
                    to={ROUTES.publicEvent(event.slug)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={OUTLINE_LINK_CLASS}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    View guest page
                  </Link>
                ) : null}
                <Link to={ROUTES.dashboardEventShare(event.id)} className={PRIMARY_LINK_CLASS}>
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Share &amp; posters
                </Link>
              </>
            ) : null}

            {isArchived ? (
              <>
                <Link
                  to={ROUTES.dashboardEventMedia(event.id)}
                  className={OUTLINE_LINK_CLASS}
                >
                  <Images className="h-4 w-4" aria-hidden="true" />
                  Media
                </Link>
                <Link
                  to={ROUTES.dashboardEventParticipants(event.id)}
                  className={OUTLINE_LINK_CLASS}
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  Participants
                </Link>
                <Button type="button" onClick={() => handleOpenLifecycle('restore')}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Restore to draft
                </Button>
              </>
            ) : null}

            {isExpired ? (
              <>
                <Link
                  to={ROUTES.dashboardEventMedia(event.id)}
                  className={OUTLINE_LINK_CLASS}
                >
                  <Images className="h-4 w-4" aria-hidden="true" />
                  Media
                </Link>
                <Link
                  to={ROUTES.dashboardEventParticipants(event.id)}
                  className={OUTLINE_LINK_CLASS}
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  Participants
                </Link>
              </>
            ) : null}

            {isDraft || isPublished ? (
              <div ref={menuContainerRef} className="relative">
                <Button
                  variant="outline"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((prev) => !prev)}
                >
                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                  More actions
                </Button>

                <AnimatePresence>
                  {menuOpen ? (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 z-40 mt-2 w-52 rounded-xl border border-line bg-surface-elevated p-1.5 shadow-[var(--shadow-card)]"
                    >
                      {isDraft ? (
                        <>
                          <Link
                            role="menuitem"
                            to={ROUTES.dashboardEventMedia(event.id)}
                            onClick={() => setMenuOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <Images className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Media</span>
                          </Link>

                          <Link
                            role="menuitem"
                            to={ROUTES.dashboardEventParticipants(event.id)}
                            onClick={() => setMenuOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Participants</span>
                          </Link>

                          <button
                            type="button"
                            role="menuitem"
                            disabled={duplicateEvent.isPending}
                            onClick={handleDuplicate}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink disabled:pointer-events-none disabled:opacity-50"
                          >
                            <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>
                              {duplicateEvent.isPending ? 'Duplicating...' : 'Duplicate draft'}
                            </span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleOpenLifecycle('archive')}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Archive draft</span>
                          </button>

                          <div className="my-1 border-t border-line" />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false)
                              setDeleteError('')
                              setDeleteModalOpen(true)
                            }}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-error transition-colors hover:bg-[var(--color-error-soft)]"
                          >
                            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Delete draft</span>
                          </button>
                        </>
                      ) : null}

                      {isPublished ? (
                        <>
                          <Link
                            role="menuitem"
                            to={ROUTES.dashboardEventEdit(event.id)}
                            onClick={() => setMenuOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Edit details</span>
                          </Link>

                          <div className="my-1 border-t border-line" />

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleOpenLifecycle('unpublish')}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Unpublish</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleOpenLifecycle('archive')}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-error transition-colors hover:bg-[var(--color-error-soft)]"
                          >
                            <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Archive</span>
                          </button>
                        </>
                      ) : null}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Main two-column details */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Overview & permissions */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
              <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">
                Event overview
              </h2>
              {canEdit ? (
                <Link
                  to={ROUTES.dashboardEventEdit(event.id, 1)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Edit details
                </Link>
              ) : null}
            </div>

            <div className="mt-4">
              <p className="text-xs font-medium text-ink-tertiary">Description</p>
              {event.description ? (
                <p className="mt-1 text-sm leading-relaxed text-ink whitespace-pre-line">
                  {event.description}
                </p>
              ) : (
                <p className="mt-1 text-sm text-ink-tertiary">
                  No description added yet.{' '}
                  {canEdit ? (
                    <Link
                      to={ROUTES.dashboardEventEdit(event.id, 1)}
                      className="font-medium text-primary hover:underline"
                    >
                      Add a welcome note
                    </Link>
                  ) : null}
                </p>
              )}
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 border-t border-line pt-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-ink-tertiary">Event type</dt>
                <dd className="mt-1 text-sm font-medium text-ink">{categoryLabel}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-tertiary">Event date</dt>
                <dd className="mt-1 text-sm font-medium text-ink">
                  {event.event_date ? formatEventDate(event.event_date) : 'Not set'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-tertiary">Location</dt>
                <dd className="mt-1 text-sm font-medium text-ink break-words">
                  {event.location || 'Not set'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-tertiary">Privacy mode</dt>
                <dd className="mt-1 text-sm font-medium text-ink">
                  {getPrivacyDisplayLabel(event.privacy_mode, isPublished)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-ink-tertiary">
                  {isPublished
                    ? 'Public URL slug'
                    : isDraft
                      ? 'Reserved URL slug'
                      : 'Preserved URL slug'}
                </dt>
                <dd className="mt-1.5 flex flex-wrap items-center gap-2">
                  <code className="rounded-lg border border-line bg-bg-secondary px-2.5 py-1 font-mono text-xs text-ink break-all">
                    /e/{event.slug}
                  </code>
                  <Badge variant={isPublished ? 'success' : 'neutral'}>
                    {isDraft ? 'Unpublished' : statusMeta.label}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-tertiary">Created</dt>
                <dd className="mt-1 text-sm text-ink">
                  {event.created_at ? formatEventDate(event.created_at) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-tertiary">Last modified</dt>
                <dd className="mt-1 text-sm text-ink">
                  {formatDateWithRelative(event.updated_at)}
                </dd>
              </div>
              {event.published_at ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-ink-tertiary">Published</dt>
                  <dd className="mt-1 text-sm text-ink">
                    {formatDateWithRelative(event.published_at)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">
                  Guest permissions
                </h2>
              </div>
              {canEdit ? (
                <Link
                  to={ROUTES.dashboardEventEdit(event.id, 3)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Edit preferences
                </Link>
              ) : null}
            </div>

            <ul className="mt-4 divide-y divide-line">
              {PERMISSION_ROWS.map((row) => {
                const enabled = Boolean(event[row.key])
                return (
                  <li
                    key={row.key}
                    className="flex items-start justify-between gap-4 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {enabled ? (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-success"
                          aria-hidden="true"
                        />
                      ) : (
                        <MinusCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-ink-tertiary"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{row.label}</p>
                        <p className="text-xs text-ink-secondary">{row.description}</p>
                      </div>
                    </div>
                    <Badge variant={enabled ? 'success' : 'neutral'} className="shrink-0">
                      {enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </li>
                )
              })}
            </ul>

            <p className="mt-4 border-t border-line pt-3 text-xs text-ink-tertiary">
              {isPublished
                ? 'Upload, download, and approval rules apply immediately on your live event page (Free plan: 30 photos, 0 videos). Likes and favourites are not yet active on live albums.'
                : 'These preferences are saved with your event and apply once you publish your live gallery.'}
            </p>
          </section>
        </div>

        {/* Status-specific right rail */}
        <aside className="space-y-6 lg:col-span-5">
          {isDraft ? (
            <>
              <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
                  <div>
                    <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">
                      Draft readiness
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Select any item to jump straight to that step.
                    </p>
                  </div>
                  <Badge
                    variant={
                      requiredCompleteCount === requiredItems.length && publishBlockers.length === 0
                        ? 'success'
                        : 'warning'
                    }
                  >
                    {requiredCompleteCount} of {requiredItems.length} required complete
                  </Badge>
                </div>

                {publishBlockers.length > 0 ? (
                  <div className="mt-3 rounded-xl border border-warning/25 bg-[var(--color-warning-soft)] p-3 text-xs text-ink-secondary">
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                        aria-hidden="true"
                      />
                      <p className="leading-relaxed">
                        {publishBlockers.length}{' '}
                        {publishBlockers.length === 1 ? 'item needs' : 'items need'} attention
                        before publishing.
                      </p>
                    </div>
                  </div>
                ) : null}

                <ul className="mt-3 space-y-1.5">
                  {readinessItems.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={ROUTES.dashboardEventEdit(event.id, item.step)}
                        className="group flex items-start gap-3 rounded-xl border border-transparent px-3 py-2.5 transition-colors hover:border-line hover:bg-bg-secondary"
                      >
                        {item.complete ? (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-success"
                            aria-hidden="true"
                          />
                        ) : (
                          <Circle
                            className={cn(
                              'mt-0.5 h-4 w-4 shrink-0',
                              item.required ? 'text-warning' : 'text-ink-tertiary',
                            )}
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-ink">{item.label}</span>
                            <Badge
                              variant={
                                item.required
                                  ? item.complete
                                    ? 'neutral'
                                    : 'warning'
                                  : 'neutral'
                              }
                              className="px-2 py-0 text-[10px]"
                            >
                              {item.required ? 'Required' : 'Optional'}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-ink-secondary">{item.description}</p>
                        </div>
                        <ChevronRight
                          className="mt-0.5 h-4 w-4 shrink-0 text-ink-tertiary transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 border-t border-line pt-4">
                  <Button type="button" onClick={handleOpenPublishModal} className="w-full">
                    <Rocket className="h-4 w-4" aria-hidden="true" />
                    Publish event
                  </Button>
                </div>
              </section>

              <section className="rounded-2xl border border-line bg-bg-secondary p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                    <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
                    Draft status
                  </span>
                  <Badge variant="neutral">Unpublished</Badge>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                  This draft is private to your organiser account and unavailable to guests. Publish
                  when ready to activate your sharing link and scannable QR code.
                </p>

                <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3">
                  <p className="text-[11px] font-medium tracking-[0.04em] text-ink-tertiary uppercase">
                    Reserved slug preview
                  </p>
                  <p className="mt-1 font-mono text-xs text-ink break-all">/e/{event.slug}</p>
                </div>

                <div className="mt-4 pt-1">
                  <Link
                    to={ROUTES.demo}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                  >
                    Preview a sample guest gallery
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </section>
            </>
          ) : null}

          {isPublished && publicUrlInfo ? (
            <>
              <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-4">
                  <span className="inline-flex items-center gap-2 font-[var(--font-heading)] text-base font-bold text-ink">
                    <Globe className="h-4 w-4 text-success" aria-hidden="true" />
                    Live guest access
                  </span>
                  <Badge variant="success">Published</Badge>
                </div>

                {/* URL box */}
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-medium text-ink-tertiary">Guest link</p>
                  <div className="flex items-center gap-2 rounded-xl border border-line bg-bg-secondary px-3 py-2">
                    <input
                      type="text"
                      readOnly
                      value={publicUrlInfo.url}
                      aria-label="Live guest URL"
                      className="min-w-0 flex-1 bg-transparent font-mono text-xs text-ink focus:outline-none"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyGuestUrl}
                      className="h-8 px-2.5 text-xs"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy link
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {publicUrlInfo.isLocalhost ? (
                  <div
                    role="status"
                    className="mt-4 flex items-start gap-2.5 rounded-xl border border-warning/25 bg-[var(--color-warning-soft)] p-3 text-xs text-ink"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                      aria-hidden="true"
                    />
                    <p className="leading-relaxed text-ink-secondary">
                      This link uses <code className="font-mono">localhost</code>. Guests on other
                      devices cannot scan this QR code until the app is deployed or a public origin
                      is configured.
                    </p>
                  </div>
                ) : null}

                {/* Live QR preview */}
                <div className="mt-5 flex flex-col items-center rounded-2xl border border-line bg-bg-secondary p-5 text-center">
                  <div className="rounded-2xl border border-line bg-white p-4 shadow-[var(--shadow-subtle)]">
                    <EventQRCode
                      value={publicUrlInfo.url}
                      size={180}
                      fgColor="#111114"
                      showLogo={false}
                      includeMargin={true}
                      svgRef={qrSvgRef}
                    />
                  </div>
                  <p className="mt-3 text-xs text-ink-secondary">
                    Scan with any phone camera to open the live guest page.
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isDownloadingQr}
                    onClick={handleDownloadQr}
                  >
                    {isDownloadingQr ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Downloading...
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" aria-hidden="true" />
                        Download QR
                      </>
                    )}
                  </Button>

                  <Link to={ROUTES.dashboardEventShare(event.id)} className={PRIMARY_LINK_CLASS}>
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Share &amp; posters
                  </Link>
                </div>

                <div className="mt-2.5">
                  <Link
                    to={ROUTES.publicEvent(event.slug)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(OUTLINE_LINK_CLASS, 'w-full')}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    View guest page
                  </Link>
                </div>
              </section>

              <section className="rounded-2xl border border-line bg-bg-secondary p-5 sm:p-6">
                <div className="flex items-start gap-2.5">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="space-y-2 text-xs leading-relaxed text-ink-secondary">
                    <p className="text-sm font-bold text-ink">Manage availability</p>
                    <p>
                      Your event page is live now. Guests can join without an account and upload
                      according to your settings and plan limits.
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenLifecycle('unpublish')}
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Unpublish
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenLifecycle('archive')}
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </Button>
                </div>
              </section>
            </>
          ) : null}

          {isArchived ? (
            <section className="rounded-2xl border border-line bg-bg-secondary p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                  <Archive className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                  Event archived
                </span>
                <Badge variant="neutral">Archived</Badge>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                Guest access is disabled for archived events. All event details, cover selection,
                and preferences remain safely retained in your account.
              </p>

              <p className="mt-2.5 text-xs leading-relaxed text-ink-tertiary">
                Restoring returns this event to Draft status and will NOT publish automatically.
              </p>

              <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3">
                <p className="text-[11px] font-medium tracking-[0.04em] text-ink-tertiary uppercase">
                  Preserved URL slug
                </p>
                <p className="mt-1 font-mono text-xs text-ink break-all">/e/{event.slug}</p>
              </div>

              <Button
                type="button"
                onClick={() => handleOpenLifecycle('restore')}
                className="mt-5 w-full"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Restore to draft
              </Button>
            </section>
          ) : null}

          {isExpired ? (
            <section className="rounded-2xl border border-line bg-bg-secondary p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                  <Clock className="h-4 w-4 text-warning" aria-hidden="true" />
                  Event expired
                </span>
                <Badge variant="warning">Expired</Badge>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                Guest access is disabled because this event is past its retention period. All saved
                event details remain retained here for reference.
              </p>

              <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3">
                <p className="text-[11px] font-medium tracking-[0.04em] text-ink-tertiary uppercase">
                  Preserved URL slug
                </p>
                <p className="mt-1 font-mono text-xs text-ink break-all">/e/{event.slug}</p>
              </div>
            </section>
          ) : null}
        </aside>
      </div>

      <PublishConfirmModal
        open={publishModalOpen}
        onClose={() => {
          if (!publishEvent.isPending) {
            setPublishError('')
            setPublishModalOpen(false)
          }
        }}
        event={event}
        onConfirm={handleConfirmPublish}
        isPublishing={publishEvent.isPending}
        errorMessage={publishError}
      />

      <PublishSuccessModal
        open={Boolean(publishedSuccessEvent)}
        onClose={() => setPublishedSuccessEvent(null)}
        event={publishedSuccessEvent}
      />

      <LifecycleConfirmModal
        mode={lifecycleMode}
        event={event}
        open={Boolean(lifecycleMode)}
        onClose={() => {
          if (!isLifecycleSubmitting) {
            setLifecycleError('')
            setLifecycleMode(null)
          }
        }}
        onConfirm={handleConfirmLifecycle}
        isSubmitting={isLifecycleSubmitting}
        errorMessage={lifecycleError}
      />

      <DeleteEventModal
        event={event}
        open={deleteModalOpen}
        onClose={() => {
          if (!deleteEvent.isPending) {
            setDeleteError('')
            setDeleteModalOpen(false)
          }
        }}
        onConfirm={handleConfirmDelete}
        isDeleting={deleteEvent.isPending}
        errorMessage={deleteError}
      />
    </div>
  )
}

export default EventDetailPage
