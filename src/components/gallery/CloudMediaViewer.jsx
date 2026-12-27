import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { fetchAuthorizedOriginalUrl } from '@/services/mediaService'
import { formatRelativeTime, getInitials } from '@/utils/formatters'
import { formatBytes } from '@/utils/mediaValidation'

function buildDownloadFilename(item) {
  const mime = String(item?.mime_type || '').toLowerCase()
  const extMap = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  }
  const fallbackExt = item?.media_type === 'video' ? 'mp4' : 'jpg'
  const ext = extMap[mime] || fallbackExt
  if (typeof item?.original_filename === 'string' && item.original_filename.trim()) {
    const cleaned = item.original_filename.trim()
    const base = cleaned.replace(/\.[^./\\]+$/, '') || cleaned
    return `${base}.${ext}`
  }
  const shortId = String(item?.id || 'media').slice(0, 8)
  return `fingersnap-${shortId}.${ext}`
}

function getStatusPill(item) {
  if (!item) return null
  if (item.upload_status === 'pending' || item.upload_status === 'uploading') {
    return { label: 'Processing', variant: 'overlay' }
  }
  if (item.moderation_status === 'pending') {
    return { label: 'Pending approval', variant: 'warning' }
  }
  if (item.moderation_status === 'rejected') {
    return { label: 'Rejected', variant: 'error' }
  }
  return null
}

export function CloudMediaViewer({
  items = [],
  activeIndex = null,
  onClose,
  onNavigate,
  allowDownloads = false,
  onDelete,
  isOrganiserMode = false,
}) {
  const shouldReduceMotion = useReducedMotion()
  const touchStartX = useRef(null)

  const item =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length
      ? items[activeIndex]
      : null
  const isOpen = Boolean(item)
  const hasPrev = isOpen && activeIndex > 0
  const hasNext = isOpen && activeIndex < items.length - 1

  const [fetchState, setFetchState] = useState({ key: null, url: '', error: '' })
  const [isDownloading, setIsDownloading] = useState(false)
  const [retryToken, setRetryToken] = useState(0)

  const itemId = item?.id ?? null
  const requestKey = itemId ? `${itemId}::${retryToken}` : null
  const isLoadingUrl = Boolean(requestKey && fetchState.key !== requestKey)
  const originalUrl = requestKey && fetchState.key === requestKey ? fetchState.url : ''
  const urlError = requestKey && fetchState.key === requestKey ? fetchState.error : ''

  useEffect(() => {
    if (!itemId || !requestKey) return undefined

    let cancelled = false

    const loadOriginal = async () => {
      try {
        const resolved = await fetchAuthorizedOriginalUrl(item)
        if (cancelled) return
        const nextUrl = typeof resolved === 'string' ? resolved : resolved?.url || ''
        if (!nextUrl) {
          throw new Error('Could not generate a secure link for this file.')
        }
        setFetchState({ key: requestKey, url: nextUrl, error: '' })
      } catch (err) {
        if (cancelled) return
        setFetchState({
          key: requestKey,
          url: '',
          error:
            err?.message ||
            "We couldn't load this file right now. The secure link may have expired.",
        })
      }
    }

    loadOriginal()

    return () => {
      cancelled = true
    }
    // Only re-fetch when active item ID changes or user clicks retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId, requestKey])

  useEffect(() => {
    if (!isOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.()
      } else if (event.key === 'ArrowLeft' && hasPrev) {
        onNavigate?.(activeIndex - 1)
      } else if (event.key === 'ArrowRight' && hasNext) {
        onNavigate?.(activeIndex + 1)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, activeIndex, hasPrev, hasNext, onClose, onNavigate])

  const handleTouchStart = (event) => {
    touchStartX.current = event.touches?.[0]?.clientX ?? null
  }

  const handleTouchEnd = (event) => {
    if (touchStartX.current === null) return
    const endX = event.changedTouches?.[0]?.clientX
    if (typeof endX !== 'number') return
    const delta = endX - touchStartX.current
    touchStartX.current = null
    if (delta > 52 && hasPrev) {
      onNavigate?.(activeIndex - 1)
    } else if (delta < -52 && hasNext) {
      onNavigate?.(activeIndex + 1)
    }
  }

  const handleRetry = useCallback(() => {
    setRetryToken((prev) => prev + 1)
  }, [])

  const handleMediaLoadError = useCallback(() => {
    if (!requestKey) return
    setFetchState({
      key: requestKey,
      url: '',
      error: 'This secure link expired or failed to load. Retry to fetch a fresh link.',
    })
  }, [requestKey])

  const handleDownload = useCallback(async () => {
    if (!allowDownloads || !item || !originalUrl || isDownloading) return
    const filename = buildDownloadFilename(item)
    setIsDownloading(true)
    try {
      const response = await fetch(originalUrl)
      if (!response.ok) throw new Error('Download failed')
      const blob = await response.blob()
      const blobUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = blobUrl
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
    } catch {
      const fallbackAnchor = document.createElement('a')
      fallbackAnchor.href = originalUrl
      fallbackAnchor.target = '_blank'
      fallbackAnchor.rel = 'noopener noreferrer'
      fallbackAnchor.download = filename
      document.body.appendChild(fallbackAnchor)
      fallbackAnchor.click()
      fallbackAnchor.remove()
    } finally {
      setIsDownloading(false)
    }
  }, [allowDownloads, isDownloading, item, originalUrl])

  const contributorName =
    typeof item?.contributor_name === 'string' && item.contributor_name.trim()
      ? item.contributor_name.trim()
      : 'Guest'
  const isVideo = item?.media_type === 'video'
  const canDelete = Boolean(onDelete && (isOrganiserMode || item?.is_mine))
  const statusPill = getStatusPill(item)
  const fileSizeLabel = Number(item?.file_size) > 0 ? formatBytes(item.file_size) : ''
  const dimensionsLabel =
    Number(item?.width) > 0 && Number(item?.height) > 0
      ? `${item.width} x ${item.height}`
      : ''

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={isVideo ? `Video by ${contributorName}` : `Photo by ${contributorName}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.01 : 0.18 }}
          className="fixed inset-0 z-[80] flex flex-col bg-[#0B0B0E]/96 text-white backdrop-blur-md"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Top toolbar */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/12 text-xs font-bold text-white"
              >
                {getInitials(contributorName) || 'G'}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold text-white">{contributorName}</p>
                  {statusPill ? (
                    <Badge variant={statusPill.variant} className="hidden text-[10px] sm:inline-flex">
                      {statusPill.label}
                    </Badge>
                  ) : null}
                </div>
                <p className="truncate text-xs text-white/65">
                  {isVideo ? 'Video' : 'Photo'}
                  {item.created_at ? ` · ${formatRelativeTime(item.created_at)}` : ''}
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
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Main stage */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-14">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={() => hasPrev && onNavigate?.(activeIndex - 1)}
              aria-label="Previous item"
              className="absolute left-3 z-10 hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-25 sm:inline-flex"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <AnimatePresence mode="wait">
              <motion.div
                key={item.id}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
                transition={{ duration: shouldReduceMotion ? 0.01 : 0.18 }}
                className="flex max-h-full w-full max-w-5xl items-center justify-center"
              >
                {isLoadingUrl ? (
                  <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                    {item.thumbnail_url ? (
                      <img
                        src={item.thumbnail_url}
                        alt=""
                        aria-hidden="true"
                        className="max-h-[55vh] w-auto max-w-full rounded-xl object-contain opacity-35 blur-[2px]"
                      />
                    ) : null}
                    <div className="flex items-center gap-2 rounded-full bg-white/12 px-4 py-2 text-xs font-medium text-white backdrop-blur-sm">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Loading original {isVideo ? 'video' : 'photo'}...</span>
                    </div>
                  </div>
                ) : urlError ? (
                  <div
                    role="alert"
                    className="flex max-w-md flex-col items-center rounded-2xl border border-white/15 bg-white/8 px-6 py-8 text-center backdrop-blur-sm"
                  >
                    <AlertCircle className="h-7 w-7 text-white/85" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-white">{urlError}</p>
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="mt-5 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-[#111114] transition-colors hover:bg-white/90"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Retry
                    </button>
                  </div>
                ) : originalUrl ? (
                  isVideo ? (
                    <video
                      key={originalUrl}
                      src={originalUrl}
                      poster={item.thumbnail_url || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      onError={handleMediaLoadError}
                      className="max-h-[calc(100vh-13rem)] w-auto max-w-full rounded-xl bg-black shadow-2xl"
                    />
                  ) : (
                    <img
                      key={originalUrl}
                      src={originalUrl}
                      alt={
                        item.original_filename ||
                        `Photo shared by ${contributorName}`
                      }
                      onError={handleMediaLoadError}
                      className="max-h-[calc(100vh-13rem)] w-auto max-w-full rounded-xl object-contain shadow-2xl"
                    />
                  )
                ) : null}
              </motion.div>
            </AnimatePresence>

            <button
              type="button"
              disabled={!hasNext}
              onClick={() => hasNext && onNavigate?.(activeIndex + 1)}
              aria-label="Next item"
              className="absolute right-3 z-10 hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-25 sm:inline-flex"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Bottom metadata & actions bar */}
          <div className="shrink-0 border-t border-white/10 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {item.original_filename || `${isVideo ? 'Video' : 'Photo'} by ${contributorName}`}
                </p>
                <p className="mt-0.5 text-xs text-white/55">
                  {[dimensionsLabel, fileSizeLabel, 'Use arrow keys or swipe · Esc to close']
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <div className="flex items-center gap-1.5 sm:hidden">
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={() => hasPrev && onNavigate?.(activeIndex - 1)}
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
                    onClick={() => hasNext && onNavigate?.(activeIndex + 1)}
                    aria-label="Next item"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {allowDownloads ? (
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={!originalUrl || isLoadingUrl || isDownloading}
                      aria-label={`Download ${isVideo ? 'video' : 'photo'}`}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white/12 px-3.5 text-sm font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {isDownloading ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline">Download</span>
                    </button>
                  ) : null}

                  {canDelete ? (
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      aria-label={`Delete ${isVideo ? 'video' : 'photo'}`}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-error/85 px-3 text-sm font-medium text-white transition-colors hover:bg-error"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Delete</span>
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
