import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  FileQuestion,
  Film,
  HardDrive,
  Image as ImageIcon,
  Images,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { CloudMediaCard } from '@/components/gallery/CloudMediaCard'
import { CloudMediaViewer } from '@/components/gallery/CloudMediaViewer'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { Modal } from '@/components/ui/Modal'
import { GuestUploadSheet } from '@/components/upload/GuestUploadSheet'
import { MEDIA_LIMITS, MODULE_06_MIGRATION_FILE, STORAGE_BUCKETS } from '@/constants/media'
import { ROUTES } from '@/constants/routes'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  useDeleteMedia,
  useEventUsage,
  useModerateMedia,
  useOrganiserMedia,
} from '@/hooks/useEventMedia'
import { useEvent } from '@/hooks/useEvents'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { mapAuthError } from '@/utils/authErrors'
import { formatEventDate } from '@/utils/formatters'
import { formatBytes } from '@/utils/mediaValidation'

const PAGE_SIZE = MEDIA_LIMITS.galleryPageSize

const FILTER_TABS = [
  { id: 'all', label: 'All media' },
  { id: 'photo', label: 'Photos' },
  { id: 'video', label: 'Videos' },
  { id: 'pending', label: 'Pending approval' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
]

const OUTLINE_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]'

const PRIMARY_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:bg-primary-hover active:scale-[0.985]'

function isMigrationRequiredError(error) {
  if (!error) return false
  const code = String(error.code || error.error_code || '').toUpperCase()
  const message = String(error.message || '').toUpperCase()
  return (
    code === 'MODULE_06_MIGRATION_REQUIRED' ||
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('MODULE_06_MIGRATION_REQUIRED') ||
    (message.includes('LIST_ORGANISER_MEDIA') && message.includes('COULD NOT FIND')) ||
    (message.includes('GET_EVENT_USAGE') && message.includes('COULD NOT FIND'))
  )
}

function getMediaErrorMessage(error, fallback) {
  if (isMigrationRequiredError(error)) {
    return import.meta.env.DEV
      ? `Media management requires the Module 06 database migration (${MODULE_06_MIGRATION_FILE}) and private storage buckets (${STORAGE_BUCKETS.media}, ${STORAGE_BUCKETS.thumbnails}, ${STORAGE_BUCKETS.covers}) in Supabase.`
      : 'Media management is temporarily unavailable. Please try again shortly.'
  }
  return mapAuthError(error, fallback)
}

function MediaGridSkeleton({ count = 8 }) {
  return (
    <div
      aria-label="Loading event media"
      aria-busy="true"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="space-y-2.5 rounded-2xl border border-line bg-surface p-2.5">
          <LoadingSkeleton className="aspect-[4/3] w-full rounded-xl" />
          <div className="space-y-1.5 px-1 pb-1">
            <LoadingSkeleton className="h-3.5 w-2/3 rounded" />
            <LoadingSkeleton className="h-8 w-full rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  )
}

function StatCard({ icon: Icon, label, value, sublabel }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-ink-tertiary">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-2 font-[var(--font-heading)] text-xl font-bold tracking-[-0.02em] text-ink tabular-nums">
        {value}
      </p>
      {sublabel ? (
        <p className="mt-0.5 truncate text-[11px] text-ink-tertiary tabular-nums">{sublabel}</p>
      ) : null}
    </div>
  )
}

export function EventMediaPage() {
  const { id } = useParams()
  const { addToast } = useToast()

  const [activeFilter, setActiveFilter] = useState('all')
  const [page, setPage] = useState(0)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [viewerIndex, setViewerIndex] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [moderatingId, setModeratingId] = useState('')

  const {
    data: event,
    isLoading: isEventLoading,
    isError: isEventError,
    error: eventError,
    refetch: refetchEvent,
  } = useEvent(id)

  const {
    data: usage,
    isLoading: isUsageLoading,
    isError: isUsageError,
    error: usageError,
    refetch: refetchUsage,
  } = useEventUsage({ eventId: event?.id, enabled: Boolean(event?.id) })

  const {
    data: mediaResponse,
    isLoading: isMediaLoading,
    isFetching: isMediaFetching,
    isError: isMediaError,
    error: mediaError,
    refetch: refetchMedia,
  } = useOrganiserMedia(event?.id, {
    filter: activeFilter,
    page,
    limit: PAGE_SIZE,
  })

  const moderateMedia = useModerateMedia(event?.id)
  const deleteMedia = useDeleteMedia({ eventId: event?.id })

  useDocumentTitle(
    event?.title ? `Media — ${event.title}` : 'Media',
    'Manage uploaded photos, videos, approvals, and storage usage for your FingerSnap event.',
  )

  const items = useMemo(
    () => (Array.isArray(mediaResponse?.items) ? mediaResponse.items : []),
    [mediaResponse],
  )
  const totalCount =
    typeof mediaResponse?.totalCount === 'number'
      ? mediaResponse.totalCount
      : items.length

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const offset = page * PAGE_SIZE
  const rangeStart = totalCount === 0 ? 0 : Math.min(offset + 1, totalCount)
  const rangeEnd = totalCount === 0 ? 0 : Math.min(offset + items.length, totalCount)

  const isMigrationMissing =
    isMigrationRequiredError(usageError) || isMigrationRequiredError(mediaError)

  const allowVideos = Boolean(usage?.video_limit > 0)
  const uploadButtonLabel = allowVideos ? 'Upload media' : 'Upload photos'

  const handleRefresh = () => {
    refetchUsage()
    refetchMedia()
  }

  const handleFilterChange = (nextFilter) => {
    setActiveFilter(nextFilter)
    setPage(0)
    setViewerIndex(null)
  }

  const handleUploadComplete = () => {
    refetchUsage()
    refetchMedia()
  }

  const handleModerate = async (item, decision) => {
    if (!item || moderateMedia.isPending) return
    setModeratingId(item.id)
    try {
      await moderateMedia.mutateAsync({ mediaId: item.id, decision })
      addToast({
        variant: decision === 'approved' ? 'success' : 'info',
        title: decision === 'approved' ? 'Submission approved' : 'Submission rejected',
        description:
          decision === 'approved'
            ? 'This item is now visible in the live event gallery.'
            : 'This item is hidden from guests and excluded from active quotas.',
      })
      refetchUsage()
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not update moderation status',
        description: getMediaErrorMessage(err, 'Please try again in a moment.'),
      })
    } finally {
      setModeratingId('')
    }
  }

  const handleOpenDelete = (item) => {
    if (!item) return
    setDeleteError('')
    setPendingDelete(item)
  }

  const handleCloseDelete = () => {
    if (deleteMedia.isPending) return
    setDeleteError('')
    setPendingDelete(null)
  }

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleteMedia.isPending) return
    setDeleteError('')
    const deletingId = pendingDelete.id
    try {
      await deleteMedia.mutateAsync(deletingId)
      if (viewerIndex !== null && items[viewerIndex]?.id === deletingId) {
        setViewerIndex(null)
      }
      setPendingDelete(null)
      addToast({
        variant: 'info',
        title: 'Media removed',
        description: 'The database record and private storage files were deleted.',
      })
      refetchUsage()
    } catch (err) {
      setDeleteError(
        getMediaErrorMessage(err, 'Could not remove this media item right now. Please retry.'),
      )
    }
  }

  if (isEventLoading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton className="h-5 w-72 max-w-full rounded-md" />
        <div className="space-y-2.5">
          <LoadingSkeleton className="h-4 w-40 rounded-md" />
          <LoadingSkeleton className="h-9 w-56 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <LoadingSkeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <MediaGridSkeleton count={8} />
      </div>
    )
  }

  if (isEventError) {
    return (
      <div className="space-y-6">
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
        </nav>

        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-14 text-center"
        >
          <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Could not load this event</h1>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {mapAuthError(
              eventError,
              'We could not fetch this event from your account. Please retry.',
            )}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={() => refetchEvent()}>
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
        </nav>

        <EmptyState
          icon={FileQuestion}
          title="Event not found"
          description="This event does not exist, was deleted, or belongs to a different account."
          action={
            <Link to={ROUTES.dashboardEvents} className={PRIMARY_LINK_CLASS}>
              Back to My events
            </Link>
          }
        />
      </div>
    )
  }

  const statsUnavailable = isUsageLoading || isUsageError || !usage
  const photosUploadedValue = statsUnavailable ? '—' : usage.photos_used ?? 0
  const photosUploadedSub = statsUnavailable
    ? undefined
    : usage.pending_photos > 0
      ? `${usage.pending_photos} uploading`
      : `Plan: ${usage.plan_name || 'Free'}`
  const photosRemainingValue = statsUnavailable ? '—' : usage.photos_remaining ?? 0
  const photosRemainingSub = statsUnavailable ? undefined : `of ${usage.photo_limit ?? 0} limit`
  const videosUploadedValue = statsUnavailable ? '—' : usage.videos_used ?? 0
  const videosUploadedSub = statsUnavailable
    ? undefined
    : usage.pending_videos > 0
      ? `${usage.pending_videos} uploading`
      : usage.video_limit > 0
        ? 'Active videos'
        : 'Not enabled'
  const videosRemainingValue = statsUnavailable ? '—' : usage.videos_remaining ?? 0
  const videosRemainingSub = statsUnavailable
    ? undefined
    : usage.video_limit > 0
      ? `of ${usage.video_limit} limit`
      : `Not on ${usage.plan_name || 'Free'} plan`
  const storageValue = statsUnavailable ? '—' : formatBytes(usage.storage_used_bytes || 0)
  const storageSub = statsUnavailable
    ? undefined
    : `of ${formatBytes(usage.storage_limit_bytes || 0)}`
  const maxFileValue = statsUnavailable
    ? '—'
    : formatBytes(usage.max_photo_bytes || MEDIA_LIMITS.maxPhotoBytes)
  const maxFileSub = statsUnavailable
    ? undefined
    : usage.video_limit > 0
      ? `Photos · ${formatBytes(usage.max_video_bytes || MEDIA_LIMITS.maxVideoBytes)} videos`
      : 'Per photo'

  return (
    <div className="min-w-0 space-y-6">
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
        <Link
          to={ROUTES.dashboardEventDetail(event.id)}
          className="max-w-[180px] truncate transition-colors hover:text-ink sm:max-w-[260px]"
        >
          {event.title}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="text-ink" aria-current="page">
          Media
        </span>
      </nav>

      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-ink-secondary">
            <span className="max-w-full truncate font-semibold text-ink-secondary">
              {event.title}
            </span>
            {event.event_date ? (
              <>
                <span className="text-ink-tertiary" aria-hidden="true">
                  ·
                </span>
                <span className="text-ink-tertiary">{formatEventDate(event.event_date)}</span>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-[var(--font-heading)] text-[clamp(1.5rem,2.8vw,2rem)] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              Media
            </h1>
            {!isMediaError && !isMediaLoading ? (
              <Badge variant="neutral" className="tabular-nums">
                <Images className="h-3 w-3" aria-hidden="true" />
                {totalCount} {totalCount === 1 ? 'item' : 'items'}
              </Badge>
            ) : null}
          </div>

          <p className="text-sm text-ink-secondary">
            Review uploaded photos and videos, moderate pending submissions, and track real cloud
            storage usage.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button type="button" onClick={() => setUploadOpen(true)}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            {uploadButtonLabel}
          </Button>
          <Link to={ROUTES.dashboardEventDetail(event.id)} className={OUTLINE_LINK_CLASS}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to event
          </Link>
          <Button
            type="button"
            variant="outline"
            disabled={isMediaFetching || isUsageLoading}
            onClick={handleRefresh}
          >
            <RefreshCw
              className={cn('h-4 w-4', isMediaFetching && 'animate-spin')}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>
      </header>

      {/* Migration-missing notice */}
      {isMigrationMissing ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-warning/30 bg-[var(--color-warning-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-ink">
                {import.meta.env.DEV
                  ? 'Module 06 database migration required'
                  : 'Media storage temporarily unavailable'}
              </p>
              <p className="text-xs leading-relaxed text-ink-secondary">
                {getMediaErrorMessage(
                  mediaError || usageError,
                  import.meta.env.DEV
                    ? 'Apply the Module 06 SQL migration and create the private storage buckets in Supabase to enable live media management.'
                    : 'Please refresh and try again shortly.',
                )}
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {/* Real usage stats row */}
      <section
        aria-label="Event media usage and limits"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
      >
        <StatCard
          icon={ImageIcon}
          label="Photos uploaded"
          value={photosUploadedValue}
          sublabel={photosUploadedSub}
        />
        <StatCard
          icon={ImageIcon}
          label="Photos remaining"
          value={photosRemainingValue}
          sublabel={photosRemainingSub}
        />
        <StatCard
          icon={Film}
          label="Videos uploaded"
          value={videosUploadedValue}
          sublabel={videosUploadedSub}
        />
        <StatCard
          icon={Film}
          label="Videos remaining"
          value={videosRemainingValue}
          sublabel={videosRemainingSub}
        />
        <StatCard
          icon={HardDrive}
          label="Storage consumed"
          value={storageValue}
          sublabel={storageSub}
        />
        <StatCard
          icon={ShieldCheck}
          label="Max file size"
          value={maxFileValue}
          sublabel={maxFileSub}
        />
      </section>

      {/* Filter tabs */}
      <section aria-label="Filter event media" className="overflow-x-auto pb-1">
        <div
          role="tablist"
          aria-label="Media filter"
          className="inline-flex min-w-full gap-1.5 rounded-2xl border border-line bg-surface p-1.5 sm:min-w-0"
        >
          {FILTER_TABS.map((tab) => {
            const isSelected = activeFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleFilterChange(tab.id)}
                className={cn(
                  'cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:text-sm',
                  isSelected
                    ? 'bg-primary text-white shadow-[var(--shadow-subtle)]'
                    : 'text-ink-secondary hover:bg-bg-secondary hover:text-ink',
                )}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </section>

      {/* Main media content */}
      {isMediaLoading ? (
        <MediaGridSkeleton count={8} />
      ) : isMediaError ? (
        isMigrationMissing ? null : (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-14 text-center"
          >
            <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
            <h2 className="mt-3 text-base font-bold text-ink">Could not load media</h2>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-ink-secondary">
              {getMediaErrorMessage(
                mediaError,
                'We could not fetch uploaded media for this event right now. Please try again.',
              )}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button type="button" variant="outline" onClick={handleRefresh}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry
              </Button>
              <Link to={ROUTES.dashboardEventDetail(event.id)} className={OUTLINE_LINK_CLASS}>
                Back to event
              </Link>
            </div>
          </div>
        )
      ) : items.length === 0 ? (
        page > 0 ? (
          <EmptyState
            icon={Images}
            title="No media on this page"
            description="Return to the first page to view uploaded media for this filter."
            action={
              <Button type="button" variant="outline" onClick={() => setPage(0)}>
                Back to first page
              </Button>
            }
          />
        ) : activeFilter !== 'all' ? (
          <EmptyState
            icon={Images}
            title="No items in this view"
            description="There are no uploads matching this filter yet."
            action={
              <Button type="button" variant="outline" onClick={() => handleFilterChange('all')}>
                Show all media
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Images}
            title="No media uploaded yet"
            description="Upload event photos directly or share your event link and QR code so guests can start contributing."
            action={
              <Button type="button" onClick={() => setUploadOpen(true)}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                {uploadButtonLabel}
              </Button>
            }
          />
        )
      ) : (
        <section aria-label="Event media gallery" className="space-y-4">
          <div
            className={cn(
              'grid grid-cols-1 gap-4 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
              isMediaFetching && 'opacity-75',
            )}
          >
            {items.map((item, idx) => {
              const status = item.moderation_status || 'approved'
              const isItemModerating = moderateMedia.isPending && moderatingId === item.id
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-1.5"
                >
                  <CloudMediaCard
                    item={item}
                    showStatus={true}
                    showContributor={true}
                    onOpen={() => setViewerIndex(idx)}
                    onDelete={() => handleOpenDelete(item)}
                  />

                  <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface p-1.5">
                    {status !== 'approved' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isItemModerating}
                        onClick={() => handleModerate(item, 'approved')}
                        className="h-8 flex-1 px-2.5 text-xs text-success hover:border-success/35 hover:bg-[var(--color-success-soft)] hover:text-success"
                      >
                        {isItemModerating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Approve
                      </Button>
                    ) : null}

                    {status !== 'rejected' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isItemModerating}
                        onClick={() => handleModerate(item, 'rejected')}
                        className="h-8 flex-1 px-2.5 text-xs text-ink-secondary hover:border-error/35 hover:bg-[var(--color-error-soft)] hover:text-error"
                      >
                        {isItemModerating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Reject
                      </Button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Pagination */}
          <nav
            aria-label="Media pagination"
            className="flex flex-col gap-3 rounded-2xl border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <p className="text-xs text-ink-secondary tabular-nums">
              Showing {rangeStart}–{rangeEnd} of {totalCount} {totalCount === 1 ? 'item' : 'items'}
            </p>

            {totalPages > 1 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                <span className="text-xs font-medium text-ink-tertiary tabular-nums">
                  Page {page + 1} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 0 || isMediaFetching}
                    onClick={() => {
                      setViewerIndex(null)
                      setPage((prev) => Math.max(0, prev - 1))
                    }}
                    className="h-8 px-3 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page + 1 >= totalPages || isMediaFetching}
                    onClick={() => {
                      setViewerIndex(null)
                      setPage((prev) => prev + 1)
                    }}
                    className="h-8 px-3 text-xs"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}
          </nav>
        </section>
      )}

      {/* Upload sheet */}
      <GuestUploadSheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        eventTitle={event.title}
        eventId={event.id}
        allowPhotos={true}
        allowVideos={allowVideos}
        usage={usage}
        requireApproval={Boolean(event.require_approval)}
        onUploadComplete={handleUploadComplete}
      />

      {/* Lightbox viewer */}
      {viewerIndex !== null && items.length > 0 ? (
        <CloudMediaViewer
          items={items}
          activeIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
          onNavigate={(nextIdx) => setViewerIndex(nextIdx)}
          allowDownloads={true}
          onDelete={(item) => handleOpenDelete(item)}
          isOrganiserMode={true}
        />
      ) : null}

      {/* Coordinated delete confirmation modal */}
      <Modal
        open={Boolean(pendingDelete)}
        onClose={handleCloseDelete}
        title="Remove media permanently?"
        description="Coordinated database and cloud storage deletion."
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-line bg-bg-secondary p-3.5 text-sm text-ink-secondary">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
            <p className="leading-relaxed">
              Removing this{' '}
              <span className="font-medium text-ink">
                {pendingDelete?.media_type === 'video' ? 'video' : 'photo'}
              </span>{' '}
              deletes both its PostgreSQL database record and its stored files (original media and
              thumbnail) from private Supabase Storage buckets. This frees up your event quota and
              cannot be undone.
            </p>
          </div>

          {deleteError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-sm text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{deleteError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end sm:gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={deleteMedia.isPending}
              onClick={handleCloseDelete}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={deleteMedia.isPending}
              onClick={handleConfirmDelete}
              className="w-full sm:w-auto"
            >
              {deleteMedia.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Removing...
                </>
              ) : (
                'Remove permanently'
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default EventMediaPage
