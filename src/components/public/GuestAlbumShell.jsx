import { useCallback, useMemo, useState } from 'react'
import {
  AlertCircle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Heart,
  ImageIcon,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react'
import { CloudMediaCard } from '@/components/gallery/CloudMediaCard'
import { CloudMediaViewer } from '@/components/gallery/CloudMediaViewer'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { GallerySkeleton } from '@/components/ui/LoadingSkeleton'
import { Modal } from '@/components/ui/Modal'
import { MEDIA_LIMITS, MODULE_06_MIGRATION_FILE } from '@/constants/media'
import { useDeleteMedia, useEventGalleryMedia } from '@/hooks/useEventMedia'
import { useMyUploads } from '@/hooks/useMyUploads'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { mapAuthError } from '@/utils/authErrors'
import { formatBytes } from '@/utils/mediaValidation'

const FILTER_TABS = [
  { id: 'all', label: 'All media' },
  { id: 'photo', label: 'Photos' },
  { id: 'video', label: 'Videos' },
  { id: 'mine', label: 'My uploads' },
]

function isModule06MigrationError(error) {
  if (!error) return false
  const code = String(error?.code || '').toUpperCase()
  const message = String(error?.message || '')
  return (
    code === 'MODULE_06_MIGRATION_REQUIRED' ||
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('MODULE_06_MIGRATION_REQUIRED') ||
    /module 06 database migration/i.test(message)
  )
}

function normalizePagedResult(data, currentPage, pageSize) {
  const safePage = Math.max(0, Number(currentPage) || 0)
  if (!data) {
    return {
      items: [],
      totalCount: 0,
      totalPages: 1,
      page: safePage,
      hasNextPage: false,
      hasPreviousPage: safePage > 0,
    }
  }
  const items = Array.isArray(data) ? data : Array.isArray(data.items) ? data.items : []
  const totalCount = Array.isArray(data)
    ? Number(data[0]?.total_count ?? items.length)
    : Number(data.totalCount ?? data.total_count ?? items.length)
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  return {
    items,
    totalCount,
    totalPages,
    page: safePage,
    hasNextPage: safePage + 1 < totalPages,
    hasPreviousPage: safePage > 0,
  }
}

/**
 * Modular guest album boundary for `/e/:slug`.
 * Keeps the `data-album-slot="guest-album"` seam stable while rendering the
 * live Module 06 cloud gallery, upload triggers, capacity bar, and moderation-aware
 * "My uploads" view.
 */
export function GuestAlbumShell({
  event,
  slug,
  membership,
  usage,
  isUsageError = false,
  usageError = null,
  onOpenJoin,
  onOpenUpload,
  isJoining = false,
}) {
  const { addToast } = useToast()

  const allowUploads = event?.allow_uploads === true
  const hasUploadsFlag = typeof event?.allow_uploads === 'boolean'
  const allowDownloads = event?.allow_downloads === true
  const allowLikes = event?.allow_likes === true

  const membershipStatus = membership?.membership_status || null
  const isActiveMember = membershipStatus === 'active'
  const isRemoved = membershipStatus === 'removed'
  const isOwnerPreview = Boolean(membership?.is_owner) && !isActiveMember
  const canViewGallery = Boolean(slug) && (isActiveMember || isOwnerPreview)

  const [activeTab, setActiveTab] = useState('all')
  const [page, setPage] = useState(0)
  const [viewerIndex, setViewerIndex] = useState(null)
  const [itemToDelete, setItemToDelete] = useState(null)
  const [deleteError, setDeleteError] = useState('')

  const pageSize = MEDIA_LIMITS.galleryPageSize
  const isMyUploadsTab = activeTab === 'mine'

  const galleryQuery = useEventGalleryMedia(slug, {
    filter: isMyUploadsTab ? 'all' : activeTab,
    page,
    limit: pageSize,
    enabled: canViewGallery && !isMyUploadsTab,
  })

  const myUploadsQuery = useMyUploads(slug, {
    page,
    limit: pageSize,
    enabled: canViewGallery && isMyUploadsTab,
  })

  const deleteMediaMutation = useDeleteMedia({
    eventId: event?.id ?? null,
    slug,
  })

  const activeQuery = isMyUploadsTab ? myUploadsQuery : galleryQuery
  const paged = useMemo(
    () => normalizePagedResult(activeQuery?.data, page, pageSize),
    [activeQuery?.data, page, pageSize],
  )
  const items = paged.items

  const isModule06Missing =
    (isUsageError && isModule06MigrationError(usageError)) ||
    isModule06MigrationError(galleryQuery?.error) ||
    isModule06MigrationError(myUploadsQuery?.error)

  const allowVideos = Boolean(usage) && Number(usage.video_limit) > 0
  const uploadCtaLabel = allowVideos ? 'Upload photos & videos' : 'Upload photos'
  const canShowUploadCta =
    (isOwnerPreview || allowUploads) && !isModule06Missing && typeof onOpenUpload === 'function'

  const effectiveViewerIndex =
    viewerIndex === null
      ? null
      : items.length === 0
        ? null
        : Math.min(viewerIndex, items.length - 1)

  const handleSelectTab = (tabId) => {
    if (tabId === activeTab) return
    setActiveTab(tabId)
    setPage(0)
    setViewerIndex(null)
  }

  const handleRefresh = useCallback(() => {
    if (typeof activeQuery?.refetch === 'function') {
      activeQuery.refetch()
    }
  }, [activeQuery])

  const handleOpenItem = useCallback(
    (clickedItem) => {
      const idx = items.findIndex((entry) => entry.id === clickedItem?.id)
      if (idx >= 0) {
        setViewerIndex(idx)
      }
    },
    [items],
  )

  const handleRequestDelete = useCallback((item) => {
    setDeleteError('')
    setItemToDelete(item)
  }, [])

  const handleCloseDelete = useCallback(() => {
    if (deleteMediaMutation?.isPending) return
    setItemToDelete(null)
    setDeleteError('')
  }, [deleteMediaMutation?.isPending])

  const handleConfirmDelete = useCallback(async () => {
    if (!itemToDelete || deleteMediaMutation?.isPending) return
    setDeleteError('')
    try {
      await deleteMediaMutation.mutateAsync(itemToDelete.id)
      setItemToDelete(null)
      setViewerIndex(null)
      addToast({
        variant: 'success',
        title: itemToDelete.media_type === 'video' ? 'Video deleted' : 'Photo deleted',
      })
    } catch (err) {
      setDeleteError(
        mapAuthError(err, "We couldn't delete this item right now. Please try again."),
      )
    }
  }, [addToast, deleteMediaMutation, itemToDelete])

  const permissionChips = [
    hasUploadsFlag
      ? allowUploads
        ? { id: 'uploads', icon: Upload, label: 'Uploads enabled' }
        : { id: 'uploads', icon: Lock, label: 'Uploads disabled' }
      : null,
    allowDownloads ? { id: 'downloads', icon: Download, label: 'Downloads enabled' } : null,
    allowLikes ? { id: 'likes', icon: Heart, label: 'Likes enabled' } : null,
  ].filter(Boolean)

  const storageUsed = Number(usage?.storage_used_bytes || 0)
  const storageLimit = Number(usage?.storage_limit_bytes || 0)
  const storageRatio = storageLimit > 0 ? Math.min(100, Math.round((storageUsed / storageLimit) * 100)) : 0
  const photosUsed = Number(usage?.photos_used || 0)
  const photoLimit = Number(usage?.photo_limit || 0)
  const photosRemaining = Number(usage?.photos_remaining ?? Math.max(0, photoLimit - photosUsed))
  const videosUsed = Number(usage?.videos_used || 0)
  const videoLimit = Number(usage?.video_limit || 0)

  const emptyConfig = (() => {
    if (activeTab === 'mine') {
      return {
        icon: Upload,
        title: 'No uploads from you yet',
        description: allowUploads || isOwnerPreview
          ? 'Photos and videos you upload to this event will appear here with their status.'
          : 'Uploads are currently turned off for this event.',
      }
    }
    if (activeTab === 'video') {
      return {
        icon: Film,
        title: 'No videos yet',
        description:
          usage && videoLimit <= 0
            ? 'Video uploads are not included in this event plan.'
            : 'Short clips shared by guests will appear here.',
      }
    }
    if (activeTab === 'photo') {
      return {
        icon: ImageIcon,
        title: 'No photos yet',
        description: allowUploads || isOwnerPreview
          ? 'Be the first to add a photo to this album.'
          : 'Approved event photos will appear here as they are added.',
      }
    }
    return {
      icon: Camera,
      title: 'No photos or videos yet',
      description: allowUploads || isOwnerPreview
        ? 'Start capturing memories by uploading the first moment.'
        : 'Approved memories will appear here once added by the organiser.',
    }
  })()

  return (
    <section
      aria-labelledby="guest-album-heading"
      data-album-slot="guest-album"
      className="space-y-5 sm:space-y-6"
    >
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h2
            id="guest-album-heading"
            className="font-[var(--font-heading)] text-base font-bold tracking-[-0.02em] text-ink sm:text-lg"
          >
            Guest album
          </h2>

          {canViewGallery && !isModule06Missing && paged.totalCount > 0 ? (
            <span className="text-xs font-medium text-ink-tertiary tabular-nums">
              {paged.totalCount} {paged.totalCount === 1 ? 'item' : 'items'}
            </span>
          ) : null}
        </div>

        {permissionChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2" aria-label="Event album settings">
            {permissionChips.map((chip) => {
              const ChipIcon = chip.icon
              return (
                <Badge
                  key={chip.id}
                  variant="neutral"
                  className="text-[11px] font-medium text-ink-secondary"
                >
                  <ChipIcon className="h-3 w-3 text-ink-tertiary" aria-hidden="true" />
                  {chip.label}
                </Badge>
              )
            })}
          </div>
        ) : null}
      </div>

      {isRemoved ? (
        <div
          role="status"
          className="flex flex-col items-center justify-center rounded-2xl border border-line bg-bg-secondary/60 px-6 py-14 text-center sm:px-10 sm:py-20"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-surface shadow-[var(--shadow-subtle)]">
            <ShieldAlert className="h-6 w-6 text-ink-secondary" aria-hidden="true" />
          </div>

          <h3 className="mt-5 font-[var(--font-heading)] text-xl font-bold tracking-[-0.02em] text-ink sm:text-[1.375rem]">
            Participation restricted
          </h3>

          <p className="mt-2.5 max-w-md text-sm leading-relaxed text-ink-secondary sm:text-[0.9375rem]">
            Participation in this event has been restricted by the organiser.
          </p>
        </div>
      ) : canViewGallery ? (
        <div className="space-y-5">
          {/* Action bar: real filter tabs + refresh + upload CTA */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="tablist"
              aria-label="Gallery filters"
              className="flex items-center gap-1 overflow-x-auto rounded-xl border border-line bg-bg-secondary/75 p-1"
            >
              {FILTER_TABS.map((tab) => {
                const selected = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleSelectTab(tab.id)}
                    className={cn(
                      'shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:px-3.5 sm:text-sm',
                      selected
                        ? 'bg-surface text-ink shadow-[var(--shadow-subtle)]'
                        : 'text-ink-secondary hover:text-ink',
                    )}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={Boolean(activeQuery?.isFetching) || isModule06Missing}
                aria-label="Refresh gallery"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5', activeQuery?.isFetching && 'animate-spin')}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </Button>

              {canShowUploadCta ? (
                <Button type="button" size="sm" onClick={onOpenUpload}>
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploadCtaLabel}</span>
                </Button>
              ) : null}
            </div>
          </div>

          {/* Explanatory notice when uploads are disabled for guests */}
          {!allowUploads && !isOwnerPreview && !isModule06Missing ? (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-line bg-bg-secondary/70 px-3.5 py-2.5 text-xs text-ink-secondary sm:text-sm"
            >
              <Lock className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
              <span>Uploads are currently turned off for this event.</span>
            </div>
          ) : null}

          {/* Honest compact capacity bar */}
          {usage && !isModule06Missing ? (
            <div className="rounded-xl border border-line bg-surface px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Photos:{' '}
                    <strong className="font-semibold text-ink tabular-nums">
                      {photosUsed} / {photoLimit}
                    </strong>{' '}
                    <span className="text-ink-tertiary">({photosRemaining} left)</span>
                  </span>
                  {videoLimit > 0 ? (
                    <span>
                      Videos:{' '}
                      <strong className="font-semibold text-ink tabular-nums">
                        {videosUsed} / {videoLimit}
                      </strong>
                    </span>
                  ) : null}
                </div>
                {storageLimit > 0 ? (
                  <span className="tabular-nums">
                    {formatBytes(storageUsed)} / {formatBytes(storageLimit)}
                  </span>
                ) : null}
              </div>
              {storageLimit > 0 ? (
                <div
                  role="progressbar"
                  aria-label="Event storage usage"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={storageRatio}
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
                >
                  <div
                    className={cn(
                      'h-full rounded-full transition-[width] duration-200',
                      storageRatio >= 100
                        ? 'bg-error'
                        : storageRatio >= 90
                          ? 'bg-warning'
                          : 'bg-primary',
                    )}
                    style={{ width: `${storageRatio}%` }}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Honest ownership note inside My uploads */}
          {isMyUploadsTab && !isModule06Missing ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-bg-secondary/70 px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
              <span>
                Anonymous guest ownership is linked to this browser session and may be lost if
                browser storage is cleared.
              </span>
            </div>
          ) : null}

          {/* Module 06 migration required state — honest, zero fake uploads */}
          {isModule06Missing ? (
            <div
              role="status"
              className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-bg-secondary/60 px-6 py-14 text-center sm:px-10 sm:py-16"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-[var(--font-heading)] text-lg font-bold text-ink">
                {import.meta.env.DEV ? 'Cloud gallery awaiting setup' : 'Uploads temporarily unavailable'}
              </h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
                {import.meta.env.DEV ? (
                  <>
                    Cloud photo and video uploads require the Module 06 database migration (
                    <code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">
                      {MODULE_06_MIGRATION_FILE}
                    </code>
                    ) and private Supabase storage buckets.
                  </>
                ) : (
                  'Photo and video uploads for this event are temporarily unavailable. Please check back shortly.'
                )}
              </p>
              <div className="mt-5">
                <Button type="button" size="sm" disabled>
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Uploads unavailable
                </Button>
              </div>
            </div>
          ) : activeQuery?.isLoading ? (
            <GallerySkeleton count={8} />
          ) : activeQuery?.isError ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-12 text-center"
            >
              <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-ink">
                {mapAuthError(
                  activeQuery.error,
                  "We couldn't load the album right now. Please try again.",
                )}
              </p>
              <Button type="button" size="sm" variant="outline" className="mt-4" onClick={handleRefresh}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={emptyConfig.icon}
              title={emptyConfig.title}
              description={emptyConfig.description}
              action={
                canShowUploadCta && !(activeTab === 'video' && usage && videoLimit <= 0) ? (
                  <Button type="button" size="md" onClick={onOpenUpload}>
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {uploadCtaLabel}
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
                {items.map((item) => (
                  <CloudMediaCard
                    key={item.id}
                    item={item}
                    onOpen={handleOpenItem}
                    onDelete={
                      isMyUploadsTab || isOwnerPreview || item.is_mine
                        ? handleRequestDelete
                        : undefined
                    }
                    showStatus={isMyUploadsTab}
                    showContributor={!isMyUploadsTab}
                  />
                ))}
              </div>

              {/* Pagination */}
              {paged.totalPages > 1 ? (
                <nav
                  aria-label="Gallery pagination"
                  className="flex items-center justify-between gap-3 border-t border-line pt-4"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!paged.hasPreviousPage || Boolean(activeQuery?.isFetching)}
                    onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <span className="text-xs font-medium text-ink-secondary tabular-nums">
                    Page {paged.page + 1} of {paged.totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!paged.hasNextPage || Boolean(activeQuery?.isFetching)}
                    onClick={() => setPage((prev) => prev + 1)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </nav>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-bg-secondary/55 px-6 py-14 text-center sm:px-10 sm:py-20">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-surface shadow-[var(--shadow-subtle)]">
            <Camera className="h-6 w-6 text-primary" aria-hidden="true" />
          </div>

          <h3 className="mt-5 font-[var(--font-heading)] text-xl font-bold tracking-[-0.02em] text-ink sm:text-[1.375rem]">
            {allowUploads ? 'Join to view & upload' : 'Join to participate'}
          </h3>

          <p className="mt-2.5 max-w-md text-sm leading-relaxed text-ink-secondary sm:text-[0.9375rem]">
            {allowUploads
              ? 'Join this event to view shared photos and videos and add your own moments.'
              : 'Join this event to browse the shared album as photos and videos are added.'}
          </p>

          <div className="mt-6 flex flex-col items-center gap-2">
            <Button
              type="button"
              size="lg"
              onClick={allowUploads && onOpenUpload ? onOpenUpload : onOpenJoin}
              disabled={isJoining}
              className="w-full sm:w-auto"
            >
              {isJoining ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Joining...
                </>
              ) : allowUploads ? (
                'Join to view & upload'
              ) : (
                'Join to participate'
              )}
            </Button>
            <p className="text-xs text-ink-tertiary">No account needed.</p>
          </div>
        </div>
      )}

      {/* Fullscreen media viewer */}
      <CloudMediaViewer
        items={items}
        activeIndex={effectiveViewerIndex}
        onClose={() => setViewerIndex(null)}
        onNavigate={(nextIndex) => setViewerIndex(nextIndex)}
        allowDownloads={allowDownloads}
        onDelete={handleRequestDelete}
        isOrganiserMode={isOwnerPreview}
      />

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(itemToDelete)}
        onClose={deleteMediaMutation?.isPending ? undefined : handleCloseDelete}
        size="sm"
        title={`Delete this ${itemToDelete?.media_type === 'video' ? 'video' : 'photo'}?`}
        description="This permanently removes the file from the event album."
      >
        <div className="space-y-4">
          {deleteError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-sm text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{deleteError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(deleteMediaMutation?.isPending)}
              onClick={handleCloseDelete}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={Boolean(deleteMediaMutation?.isPending)}
              onClick={handleConfirmDelete}
              className="w-full sm:w-auto"
            >
              {deleteMediaMutation?.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
