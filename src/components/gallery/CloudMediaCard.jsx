import { useState } from 'react'
import { Film, ImageIcon, Play, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/cn'
import { formatRelativeTime, getInitials } from '@/utils/formatters'
import { formatDuration } from '@/utils/mediaValidation'

function getStatusBadgeConfig(item) {
  if (!item) return null
  if (item.upload_status === 'pending' || item.upload_status === 'uploading') {
    return { label: 'Processing', variant: 'neutral' }
  }
  if (item.moderation_status === 'pending') {
    return { label: 'Pending approval', variant: 'warning' }
  }
  if (item.moderation_status === 'approved') {
    return { label: 'Approved', variant: 'success' }
  }
  if (item.moderation_status === 'rejected') {
    return { label: 'Rejected', variant: 'error' }
  }
  return null
}

export function CloudMediaCard({
  item,
  onOpen,
  onDelete,
  showStatus = false,
  showContributor = true,
}) {
  const [failedThumbUrl, setFailedThumbUrl] = useState(null)
  const [loadedThumbUrl, setLoadedThumbUrl] = useState(null)

  const thumbnailUrl = item?.thumbnail_url || ''
  const isVideo = item?.media_type === 'video'
  const showThumbnail = Boolean(thumbnailUrl) && failedThumbUrl !== thumbnailUrl
  const isLoaded = showThumbnail && loadedThumbUrl === thumbnailUrl

  const contributorName =
    typeof item?.contributor_name === 'string' && item.contributor_name.trim()
      ? item.contributor_name.trim()
      : 'Guest'

  const relativeTime = item?.created_at ? formatRelativeTime(item.created_at) : ''
  const durationLabel =
    isVideo && Number(item?.video_duration) > 0 ? formatDuration(item.video_duration) : ''
  const statusConfig = showStatus ? getStatusBadgeConfig(item) : null
  const labelText = isVideo
    ? `Open video by ${contributorName}`
    : `Open photo by ${contributorName}`

  const canDelete = typeof onDelete === 'function'

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-[var(--shadow-subtle)]">
      {/* Primary preview button — never nests other interactive controls */}
      <button
        type="button"
        onClick={() => onOpen?.(item)}
        aria-label={labelText}
        className="relative block aspect-[4/5] w-full cursor-pointer overflow-hidden bg-surface-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:aspect-square"
      >
        {showThumbnail ? (
          <>
            {!isLoaded ? (
              <span
                aria-hidden="true"
                className="absolute inset-0 animate-pulse bg-surface-muted"
              />
            ) : null}
            <img
              src={thumbnailUrl}
              alt={isVideo ? `Video shared by ${contributorName}` : `Photo shared by ${contributorName}`}
              loading="lazy"
              decoding="async"
              onLoad={() => setLoadedThumbUrl(thumbnailUrl)}
              onError={() => setFailedThumbUrl(thumbnailUrl)}
              className={cn(
                'h-full w-full object-cover object-center transition-[transform,opacity] duration-300 group-hover:scale-[1.03]',
                isLoaded ? 'opacity-100' : 'opacity-0',
              )}
            />
          </>
        ) : (
          <span
            aria-hidden="true"
            className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-muted text-ink-tertiary"
          >
            {isVideo ? (
              <Film className="h-7 w-7 opacity-70" />
            ) : (
              <ImageIcon className="h-7 w-7 opacity-70" />
            )}
            <span className="text-[11px] font-medium">
              {item?.upload_status === 'pending' || item?.upload_status === 'uploading'
                ? 'Processing'
                : 'Preview unavailable'}
            </span>
          </span>
        )}

        {/* Video play indicator + duration badge */}
        {isVideo ? (
          <>
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/30">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/92 text-[#111114] shadow-md transition-transform duration-200 group-hover:scale-105">
                <Play className="h-4 w-4 fill-current pl-0.5" aria-hidden="true" />
              </span>
            </span>
            {durationLabel ? (
              <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tracking-tight text-white tabular-nums backdrop-blur-sm">
                {durationLabel}
              </span>
            ) : null}
          </>
        ) : null}

        {/* Optional moderation / processing status badge */}
        {statusConfig ? (
          <span className="pointer-events-none absolute top-2.5 left-2.5 max-w-[calc(100%-1.25rem)]">
            <Badge
              variant={statusConfig.variant}
              className="border-white/15 bg-surface/92 px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm"
            >
              {statusConfig.label}
            </Badge>
          </span>
        ) : null}
      </button>

      {/* Card footer: contributor metadata + optional delete action */}
      {showContributor || canDelete ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          {showContributor ? (
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-[10px] font-bold text-ink-secondary"
              >
                {getInitials(contributorName) || 'G'}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-ink">{contributorName}</p>
                {relativeTime ? (
                  <p className="truncate text-[11px] text-ink-tertiary">{relativeTime}</p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              {relativeTime ? (
                <p className="truncate text-[11px] text-ink-tertiary">{relativeTime}</p>
              ) : null}
            </div>
          )}

          {canDelete ? (
            <button
              type="button"
              onClick={() => onDelete(item)}
              aria-label={`Delete ${isVideo ? 'video' : 'photo'} by ${contributorName}`}
              title="Delete"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-[var(--color-error-soft)] hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
