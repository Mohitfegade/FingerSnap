import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Trash2,
  X,
} from 'lucide-react'
import { formatRelativeTime, getInitials } from '@/utils/formatters'
import { cn } from '@/lib/cn'

export function ImageViewer({
  items,
  activeIndex,
  onClose,
  onNavigate,
  onToggleLike,
  onDownload,
  onDelete,
}) {
  const touchStartX = useRef(null)
  const item = activeIndex !== null && activeIndex >= 0 ? items[activeIndex] : null
  const isOpen = Boolean(item)
  const hasPrev = activeIndex > 0
  const hasNext = activeIndex !== null && activeIndex < items.length - 1

  useEffect(() => {
    if (!isOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      } else if (event.key === 'ArrowLeft' && hasPrev) {
        onNavigate(activeIndex - 1)
      } else if (event.key === 'ArrowRight' && hasNext) {
        onNavigate(activeIndex + 1)
      } else if ((event.key === 'l' || event.key === 'L') && item) {
        onToggleLike(item.id)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, activeIndex, hasPrev, hasNext, item, onClose, onNavigate, onToggleLike])

  const onTouchStart = (event) => {
    touchStartX.current = event.touches?.[0]?.clientX ?? null
  }

  const onTouchEnd = (event) => {
    if (touchStartX.current === null) return
    const endX = event.changedTouches?.[0]?.clientX
    if (typeof endX !== 'number') return
    const delta = endX - touchStartX.current
    touchStartX.current = null
    if (delta > 52 && hasPrev) {
      onNavigate(activeIndex - 1)
    } else if (delta < -52 && hasNext) {
      onNavigate(activeIndex + 1)
    }
  }

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={item.caption || 'Media viewer'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[80] flex flex-col bg-[#0B0B0E]/96 text-white backdrop-blur-md"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {/* Top toolbar */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/12 text-xs font-bold text-white">
                {getInitials(item.contributor)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{item.contributor}</p>
                <p className="truncate text-xs text-white/65">
                  {item.contributorRole} · {formatRelativeTime(item.capturedAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden text-xs font-medium text-white/65 tabular-nums sm:inline">
                {activeIndex + 1} / {items.length}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Main media stage */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-14">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={() => hasPrev && onNavigate(activeIndex - 1)}
              aria-label="Previous item"
              className="absolute left-3 z-10 hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-25 sm:inline-flex"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <AnimatePresence mode="wait">
              <motion.div
                key={item.id}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.18 }}
                className="flex max-h-full w-full max-w-5xl items-center justify-center"
              >
                {item.type === 'video' ? (
                  <video
                    src={item.src}
                    poster={item.poster}
                    controls
                    playsInline
                    autoPlay
                    className="max-h-[calc(100vh-13rem)] w-auto max-w-full rounded-xl bg-black shadow-2xl"
                  />
                ) : (
                  <img
                    src={item.src}
                    alt={item.alt}
                    className="max-h-[calc(100vh-13rem)] w-auto max-w-full rounded-xl object-contain shadow-2xl"
                  />
                )}
              </motion.div>
            </AnimatePresence>

            <button
              type="button"
              disabled={!hasNext}
              onClick={() => hasNext && onNavigate(activeIndex + 1)}
              aria-label="Next item"
              className="absolute right-3 z-10 hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-25 sm:inline-flex"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Bottom caption & interaction bar */}
          <div className="shrink-0 border-t border-white/10 px-4 py-3.5 sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {item.caption || item.alt}
                </p>
                <p className="mt-0.5 text-xs text-white/55">
                  Use arrow keys or swipe to browse · Esc to close
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <div className="flex items-center gap-1.5 sm:hidden">
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={() => hasPrev && onNavigate(activeIndex - 1)}
                    aria-label="Previous item"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="min-w-[44px] text-center text-xs text-white/70 tabular-nums">
                    {activeIndex + 1} / {items.length}
                  </span>
                  <button
                    type="button"
                    disabled={!hasNext}
                    onClick={() => hasNext && onNavigate(activeIndex + 1)}
                    aria-label="Next item"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleLike(item.id)}
                    aria-pressed={item.isLiked}
                    className={cn(
                      'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors',
                      item.isLiked
                        ? 'bg-like text-white'
                        : 'bg-white/12 text-white hover:bg-white/20',
                    )}
                  >
                    <Heart
                      className={cn('h-4 w-4', item.isLiked && 'fill-white')}
                      aria-hidden="true"
                    />
                    <span className="tabular-nums">{item.likeCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDownload(item)}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white/12 px-3.5 text-sm font-medium text-white transition-colors hover:bg-white/20"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Download</span>
                  </button>

                  {item.isUserUpload && onDelete ? (
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-error/85 px-3 text-sm font-medium text-white transition-colors hover:bg-error"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
