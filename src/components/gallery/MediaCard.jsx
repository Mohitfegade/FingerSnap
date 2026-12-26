import { Download, Heart, Play, Trash2 } from 'lucide-react'
import { formatDuration, getInitials } from '@/utils/formatters'
import { cn } from '@/lib/cn'

const MASONRY_ASPECT_CLASSES = {
  portrait: 'aspect-[3/4]',
  landscape: 'aspect-[4/3]',
  wide: 'aspect-[16/10]',
  square: 'aspect-square',
}

export function MediaCard({
  item,
  layout = 'masonry',
  onOpen,
  onToggleLike,
  onDownload,
  onDelete,
}) {
  const aspectClass =
    layout === 'grid'
      ? 'aspect-[4/5] sm:aspect-square'
      : MASONRY_ASPECT_CLASSES[item.aspect] || 'aspect-[4/3]'

  return (
    <article
      className={cn(
        'group relative overflow-hidden rounded-xl border border-line bg-surface transition-[border-color,transform] duration-200 hover:border-line-strong',
        layout === 'masonry' && 'masonry-item',
      )}
    >
      {/* Media preview trigger */}
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        aria-label={`Open ${item.type}: ${item.caption || item.alt}`}
        className={cn(
          'relative block w-full cursor-pointer overflow-hidden bg-surface-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
          aspectClass,
        )}
      >
        {item.type === 'video' ? (
          item.poster ? (
            <img
              src={item.poster}
              alt={item.alt}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <video
              src={item.src}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          )
        ) : (
          <img
            src={item.src}
            alt={item.alt}
            loading="lazy"
            className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}

        {/* Video play badge + duration */}
        {item.type === 'video' ? (
          <>
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/22 transition-colors group-hover:bg-black/32">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#111114] shadow-md transition-transform duration-200 group-hover:scale-105">
                <Play className="h-4 w-4 fill-current pl-0.5" aria-hidden="true" />
              </span>
            </span>
            {item.durationSec > 0 ? (
              <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/72 px-1.5 py-0.5 text-[11px] font-semibold tracking-tight text-white tabular-nums backdrop-blur-sm">
                {formatDuration(item.durationSec)}
              </span>
            ) : null}
          </>
        ) : null}

        {/* Subtle local upload marker */}
        {item.isUserUpload ? (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
            My upload
          </span>
        ) : null}
      </button>

      {/* Card footer: contributor + actions */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-[10px] font-bold text-ink-secondary"
          >
            {getInitials(item.contributor)}
          </span>
          <span className="truncate text-xs font-medium text-ink">{item.contributor}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleLike(item.id)}
            aria-label={item.isLiked ? 'Unlike media' : 'Like media'}
            aria-pressed={item.isLiked}
            className={cn(
              'inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-medium transition-colors',
              item.isLiked
                ? 'bg-[var(--color-like-soft)] text-like'
                : 'text-ink-secondary hover:bg-surface-muted hover:text-ink',
            )}
          >
            <Heart
              className={cn('h-3.5 w-3.5', item.isLiked && 'fill-like text-like')}
              aria-hidden="true"
            />
            <span className="tabular-nums">{item.likeCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onDownload(item)}
            aria-label={`Download ${item.fileName || 'media'}`}
            title="Download"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {item.isUserUpload && onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(item)}
              aria-label="Remove your local upload"
              title="Remove local upload"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-[var(--color-error-soft)] hover:text-error"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  )
}
