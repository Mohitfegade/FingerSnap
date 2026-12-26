import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Film,
  ImagePlus,
  Loader2,
  RotateCcw,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import {
  MEDIA_LIMITS,
  PHOTO_ACCEPT_ATTR,
  PHOTO_AND_VIDEO_ACCEPT_ATTR,
  UPLOAD_TASK_STATUS,
  VIDEO_ACCEPT_ATTR,
} from '@/constants/media'
import { useUploadQueue } from '@/hooks/useUploadQueue'
import { cn } from '@/lib/cn'
import { formatBytes } from '@/utils/mediaValidation'

const STATUS_META = {
  [UPLOAD_TASK_STATUS.queued]: { label: 'Queued', variant: 'neutral' },
  [UPLOAD_TASK_STATUS.validating]: { label: 'Validating', variant: 'primary' },
  [UPLOAD_TASK_STATUS.optimising]: { label: 'Optimising', variant: 'primary' },
  [UPLOAD_TASK_STATUS.uploading]: { label: 'Uploading', variant: 'primary' },
  [UPLOAD_TASK_STATUS.finalising]: { label: 'Finalising', variant: 'primary' },
  [UPLOAD_TASK_STATUS.completed]: { label: 'Completed', variant: 'success' },
  [UPLOAD_TASK_STATUS.failed]: { label: 'Failed', variant: 'error' },
  [UPLOAD_TASK_STATUS.cancelled]: { label: 'Cancelled', variant: 'warning' },
}

const ACTIVE_STATUSES = new Set([
  UPLOAD_TASK_STATUS.validating,
  UPLOAD_TASK_STATUS.optimising,
  UPLOAD_TASK_STATUS.uploading,
  UPLOAD_TASK_STATUS.finalising,
])

function getNoticeText(notice) {
  if (typeof notice === 'string') return notice
  return notice?.message || notice?.reason || ''
}

function getTaskSizes(task) {
  const originalBytes = Number(
    task?.originalSize ?? task?.originalFileSize ?? task?.file?.size ?? 0,
  )
  const optimisedBytes = Number(
    task?.optimisedSize ?? task?.optimizedSize ?? task?.processedSize ?? task?.uploadSize ?? 0,
  )
  const hasDifferentOptimised =
    optimisedBytes > 0 && originalBytes > 0 && optimisedBytes !== originalBytes
  return { originalBytes, optimisedBytes, hasDifferentOptimised }
}

function getTaskProgressPercent(task) {
  const raw = Number(task?.progress)
  if (!Number.isFinite(raw)) return 0
  return Math.max(0, Math.min(100, Math.round(raw)))
}

export function GuestUploadSheet({
  open,
  onClose,
  eventTitle,
  slug = null,
  eventId = null,
  allowPhotos = true,
  allowVideos = false,
  usage = null,
  onUploadComplete,
  requireApproval = false,
}) {
  const shouldReduceMotion = useReducedMotion()
  const titleId = useId()
  const descriptionId = useId()
  const fileInputRef = useRef(null)
  const cameraInputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)

  const canUploadVideos = Boolean(allowVideos) && (usage ? Number(usage.video_limit) > 0 : true)
  const canUploadPhotos = Boolean(allowPhotos)
  const maxPhotoBytes = Number(usage?.max_photo_bytes) || MEDIA_LIMITS.maxPhotoBytes
  const maxVideoBytes = Number(usage?.max_video_bytes) || MEDIA_LIMITS.maxVideoBytes

  const acceptAttr =
    canUploadPhotos && canUploadVideos
      ? PHOTO_AND_VIDEO_ACCEPT_ATTR
      : canUploadVideos
        ? VIDEO_ACCEPT_ATTR
        : PHOTO_ACCEPT_ATTR

  const chooseLabel =
    canUploadPhotos && canUploadVideos
      ? 'Choose photos & videos'
      : canUploadVideos
        ? 'Choose videos'
        : 'Choose photos'

  const {
    tasks = [],
    notices = [],
    clearNotices,
    addFiles,
    removeTask,
    startUploads,
    cancelTask,
    cancelAll,
    retryTask,
    retryAllFailed,
    clearCompleted,
    isUploading = false,
    summary = {},
  } = useUploadQueue({
    slug,
    eventId,
    allowPhotos: canUploadPhotos,
    allowVideos: canUploadVideos,
    maxPhotoBytes,
    maxVideoBytes,
    onBatchComplete: (result) => {
      onUploadComplete?.(result)
    },
  })

  const queuedCount =
    typeof summary.queued === 'number'
      ? summary.queued
      : tasks.filter((t) => t.status === UPLOAD_TASK_STATUS.queued).length
  const completedCount =
    typeof summary.completed === 'number'
      ? summary.completed
      : tasks.filter((t) => t.status === UPLOAD_TASK_STATUS.completed).length
  const failedCount =
    typeof summary.failed === 'number'
      ? summary.failed
      : tasks.filter((t) => t.status === UPLOAD_TASK_STATUS.failed).length
  const activeCount =
    typeof summary.active === 'number'
      ? summary.active
      : tasks.filter((t) => ACTIVE_STATUSES.has(t.status)).length
  const hasPendingApproval = Boolean(
    summary.hasPendingApproval ||
      (requireApproval &&
        tasks.some(
          (t) =>
            t.status === UPLOAD_TASK_STATUS.completed &&
            t.moderationStatus !== 'approved',
        )),
  )

  const allCompleted =
    !isUploading &&
    tasks.length > 0 &&
    completedCount > 0 &&
    queuedCount === 0 &&
    activeCount === 0 &&
    failedCount === 0

  const showConfirmClose = open && isUploading && confirmCloseOpen
  const showDragging = open && isDragging

  const requestClose = useCallback(() => {
    if (isUploading) {
      setConfirmCloseOpen(true)
      return
    }
    setConfirmCloseOpen(false)
    setIsDragging(false)
    onClose?.()
  }, [isUploading, onClose])

  const handleCancelAndClose = useCallback(() => {
    cancelAll?.()
    setConfirmCloseOpen(false)
    setIsDragging(false)
    onClose?.()
  }, [cancelAll, onClose])

  useEffect(() => {
    if (!open) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        requestClose()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, requestClose])

  const handleFilesPicked = useCallback(
    (fileList) => {
      if (!fileList || fileList.length === 0) return
      addFiles?.(Array.from(fileList))
    },
    [addFiles],
  )

  const handleFileInputChange = (event) => {
    handleFilesPicked(event.target.files)
    event.target.value = ''
  }

  const handleOpenFilePicker = () => {
    fileInputRef.current?.click()
  }

  const handleOpenCamera = () => {
    cameraInputRef.current?.click()
  }

  const handleAddMore = () => {
    if (completedCount > 0 && queuedCount === 0) {
      clearCompleted?.()
    }
    handleOpenFilePicker()
  }

  const handleDragEnter = (event) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(true)
  }

  const handleDragOver = (event) => {
    event.preventDefault()
    event.stopPropagation()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (event) => {
    event.preventDefault()
    event.stopPropagation()
    if (event.currentTarget.contains(event.relatedTarget)) return
    setIsDragging(false)
  }

  const handleDrop = (event) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
    handleFilesPicked(event.dataTransfer?.files)
  }

  const handleDropzoneKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handleOpenFilePicker()
    }
  }

  const photosRemaining =
    typeof usage?.photos_remaining === 'number' ? usage.photos_remaining : null
  const videosRemaining =
    typeof usage?.videos_remaining === 'number' ? usage.videos_remaining : null
  const hasCapacityStrip = Boolean(usage) && (photosRemaining !== null || Number(usage?.video_limit) > 0)

  const isGuestView = Boolean(slug) && !eventId
  const doneButtonLabel = isGuestView ? 'View album' : 'Done'

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.16 }}
            onClick={requestClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.985 }}
            transition={{
              duration: shouldReduceMotion ? 0.01 : 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border-t border-line bg-surface shadow-[var(--shadow-overlay)] sm:max-h-[88vh] sm:rounded-2xl sm:border"
          >
            {/* Mobile bottom-sheet drag handle */}
            <div className="flex shrink-0 justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-line-strong" />
            </div>

            {/* Header */}
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 pt-4 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="font-[var(--font-heading)] text-lg font-extrabold tracking-[-0.025em] text-ink sm:text-xl"
                >
                  {chooseLabel.replace('Choose ', 'Upload ')}
                </h2>
                <p id={descriptionId} className="mt-0.5 truncate text-xs text-ink-secondary sm:text-sm">
                  {eventTitle || 'Shared event album'}
                </p>
              </div>
              <IconButton
                label="Close upload dialog"
                variant="ghost"
                size="sm"
                onClick={requestClose}
                className="-mr-1 shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              {/* Confirm close banner while uploading */}
              {showConfirmClose ? (
                <div
                  role="alert"
                  className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-[var(--color-warning-soft)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">Uploads are still in progress</p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Keep this tab open until uploads finish, or cancel active uploads to close.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirmCloseOpen(false)}
                    >
                      Keep uploading
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={handleCancelAndClose}
                    >
                      Cancel &amp; close
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Real capacity strip */}
              {hasCapacityStrip ? (
                <div className="rounded-xl border border-line bg-bg-secondary/70 px-3.5 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
                    {photosRemaining !== null ? (
                      <span>
                        <strong className="font-semibold text-ink tabular-nums">
                          {photosRemaining}
                        </strong>{' '}
                        photo{photosRemaining === 1 ? '' : 's'} remaining
                      </span>
                    ) : null}
                    {Number(usage?.video_limit) > 0 && videosRemaining !== null ? (
                      <span>
                        <strong className="font-semibold text-ink tabular-nums">
                          {videosRemaining}
                        </strong>{' '}
                        video{videosRemaining === 1 ? '' : 's'} remaining
                      </span>
                    ) : null}
                    <span>
                      Max {formatBytes(maxPhotoBytes)}/photo
                      {canUploadVideos ? ` · ${formatBytes(maxVideoBytes)}/video` : ''}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-tertiary">
                    Photos are optimised in your browser (max {MEDIA_LIMITS.maxPhotoLongEdge}px long
                    edge, metadata stripped) before uploading.
                  </p>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-ink-tertiary">
                  Max {formatBytes(maxPhotoBytes)} per photo
                  {canUploadVideos ? `, ${formatBytes(maxVideoBytes)} per video` : ''}. Photos are
                  optimised in your browser (max {MEDIA_LIMITS.maxPhotoLongEdge}px long edge,
                  metadata stripped).
                </p>
              )}

              {/* File selection inputs (hidden) */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={acceptAttr}
                onChange={handleFileInputChange}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              />
              {canUploadPhotos ? (
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={handleFileInputChange}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                />
              ) : null}

              {/* Dropzone & picker controls */}
              <div
                role="button"
                tabIndex={0}
                onClick={handleOpenFilePicker}
                onKeyDown={handleDropzoneKeyDown}
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                aria-label={`${chooseLabel}. Drop files here or press Enter to browse.`}
                className={cn(
                  'flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:py-8',
                  showDragging
                    ? 'border-primary bg-primary-light/40'
                    : 'border-line-strong bg-bg-secondary/50 hover:border-primary/60 hover:bg-bg-secondary',
                )}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface text-primary shadow-[var(--shadow-subtle)]">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-ink">
                  {showDragging ? 'Drop files to add them' : 'Drag and drop files here'}
                </p>
                <p className="mt-1 text-xs text-ink-tertiary">
                  {canUploadVideos
                    ? 'JPG, PNG, WebP, MP4, WebM, or MOV'
                    : 'JPG, PNG, or WebP'}
                </p>
              </div>

              {/* Explicit touch-friendly buttons */}
              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleOpenFilePicker}
                  className="w-full sm:flex-1"
                >
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  {chooseLabel}
                </Button>
                {canUploadPhotos ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleOpenCamera}
                    className="w-full sm:w-auto"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Take a photo
                  </Button>
                ) : null}
              </div>

              {/* Validation / duplicate / limit notices */}
              {notices.length > 0 ? (
                <div
                  role="status"
                  className="rounded-xl border border-warning/25 bg-[var(--color-warning-soft)] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                      <ul className="min-w-0 space-y-1 text-xs leading-snug text-ink">
                        {notices.map((notice, index) => (
                          <li key={index} className="break-words">
                            {getNoticeText(notice)}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {clearNotices ? (
                      <button
                        type="button"
                        onClick={clearNotices}
                        aria-label="Dismiss notices"
                        className="shrink-0 cursor-pointer rounded-md p-1 text-ink-secondary transition-colors hover:bg-black/5 hover:text-ink"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* Status banners */}
              {isUploading ? (
                <div
                  role="status"
                  className="flex items-center gap-2.5 rounded-xl border border-primary/20 bg-primary-light/35 px-3.5 py-2.5 text-xs font-medium text-ink"
                >
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
                  <span>Keep this tab open until uploads finish.</span>
                </div>
              ) : allCompleted ? (
                <div
                  role="status"
                  className="rounded-xl border border-success/25 bg-[var(--color-success-soft)] px-3.5 py-3 text-sm text-ink"
                >
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-semibold">Uploads complete! Safe to close.</p>
                      {requireApproval && hasPendingApproval ? (
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          Your uploads have been submitted for approval.
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Selected batch preview grid */}
              {tasks.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink-secondary">
                      Selected files ({tasks.length})
                    </p>
                    {completedCount > 0 && (queuedCount > 0 || failedCount > 0) && clearCompleted ? (
                      <button
                        type="button"
                        onClick={clearCompleted}
                        className="cursor-pointer text-xs font-medium text-ink-secondary hover:text-ink"
                      >
                        Clear completed
                      </button>
                    ) : null}
                  </div>

                  <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" aria-label="Upload queue">
                    {tasks.map((task) => {
                      const status = task.status || UPLOAD_TASK_STATUS.queued
                      const statusMeta = STATUS_META[status] || STATUS_META[UPLOAD_TASK_STATUS.queued]
                      const isActive = ACTIVE_STATUSES.has(status)
                      const isVideo =
                        task.mediaType === 'video' || String(task.file?.type || '').startsWith('video/')
                      const previewUrl = task.previewUrl || task.thumbnailUrl || ''
                      const fileName = task.fileName || task.file?.name || 'Untitled file'
                      const { originalBytes, optimisedBytes, hasDifferentOptimised } = getTaskSizes(task)
                      const progressPct = getTaskProgressPercent(task)
                      const isIndeterminate =
                        Boolean(task.indeterminate) ||
                        status === UPLOAD_TASK_STATUS.validating ||
                        status === UPLOAD_TASK_STATUS.optimising ||
                        status === UPLOAD_TASK_STATUS.finalising

                      return (
                        <li
                          key={task.id}
                          className="flex items-start gap-3 rounded-xl border border-line bg-surface p-2.5"
                        >
                          {/* Preview thumbnail */}
                          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                            {previewUrl ? (
                              <img
                                src={previewUrl}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-ink-tertiary">
                                {isVideo ? (
                                  <Film className="h-5 w-5" aria-hidden="true" />
                                ) : (
                                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                                )}
                              </div>
                            )}
                          </div>

                          {/* Task metadata & progress */}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <p className="truncate text-xs font-semibold text-ink" title={fileName}>
                                {fileName}
                              </p>

                              {/* Per-item action button */}
                              {isActive ? (
                                <button
                                  type="button"
                                  onClick={() => cancelTask?.(task.id)}
                                  aria-label={`Cancel ${fileName}`}
                                  title="Cancel upload"
                                  className="shrink-0 cursor-pointer rounded-md p-0.5 text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-error"
                                >
                                  <XCircle className="h-4 w-4" aria-hidden="true" />
                                </button>
                              ) : status === UPLOAD_TASK_STATUS.queued ||
                                status === UPLOAD_TASK_STATUS.failed ||
                                status === UPLOAD_TASK_STATUS.cancelled ? (
                                <button
                                  type="button"
                                  onClick={() => removeTask?.(task.id)}
                                  aria-label={`Remove ${fileName}`}
                                  title="Remove"
                                  className="shrink-0 cursor-pointer rounded-md p-0.5 text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-error"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={statusMeta.variant} className="px-2 py-0 text-[10px]">
                                {statusMeta.label}
                              </Badge>
                              {originalBytes > 0 ? (
                                <span className="text-[11px] text-ink-tertiary tabular-nums">
                                  {hasDifferentOptimised
                                    ? `${formatBytes(originalBytes)} -> ${formatBytes(optimisedBytes)}`
                                    : formatBytes(originalBytes)}
                                </span>
                              ) : null}
                            </div>

                            {/* Real progress bar or honest indeterminate pulse */}
                            {isActive || status === UPLOAD_TASK_STATUS.completed ? (
                              <div
                                role="progressbar"
                                aria-label={`${fileName} upload progress`}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={
                                  status === UPLOAD_TASK_STATUS.completed
                                    ? 100
                                    : isIndeterminate
                                      ? undefined
                                      : progressPct
                                }
                                className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
                              >
                                {status === UPLOAD_TASK_STATUS.completed ? (
                                  <div className="h-full w-full rounded-full bg-success transition-[width] duration-200" />
                                ) : isIndeterminate ? (
                                  <div className="h-full w-2/3 animate-pulse rounded-full bg-primary/75" />
                                ) : (
                                  <div
                                    className="h-full rounded-full bg-primary transition-[width] duration-150"
                                    style={{ width: `${progressPct}%` }}
                                  />
                                )}
                              </div>
                            ) : null}

                            {status === UPLOAD_TASK_STATUS.failed ||
                            status === UPLOAD_TASK_STATUS.cancelled ? (
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                {task.error ? (
                                  <p className="min-w-0 truncate text-[11px] text-error" title={task.error}>
                                    {task.error}
                                  </p>
                                ) : (
                                  <span className="text-[11px] text-ink-tertiary">
                                    {status === UPLOAD_TASK_STATUS.cancelled ? 'Cancelled' : 'Upload failed'}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => retryTask?.(task.id)}
                                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                                >
                                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                  Retry
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}
            </div>

            {/* Footer actions */}
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line bg-surface px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                {isUploading ? (
                  <Button type="button" variant="outline" size="sm" onClick={cancelAll}>
                    Cancel all
                  </Button>
                ) : failedCount > 0 ? (
                  <Button type="button" variant="outline" size="sm" onClick={retryAllFailed}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry failed ({failedCount})
                  </Button>
                ) : allCompleted ? (
                  <Button type="button" variant="outline" size="sm" onClick={handleAddMore}>
                    Add more
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" size="sm" onClick={requestClose}>
                    Close
                  </Button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                {queuedCount > 0 && !isUploading ? (
                  <Button
                    type="button"
                    size="md"
                    onClick={startUploads}
                    className="w-full sm:w-auto"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Upload {queuedCount} {queuedCount === 1 ? 'file' : 'files'}
                  </Button>
                ) : allCompleted ? (
                  <Button
                    type="button"
                    size="md"
                    onClick={onClose}
                    className="w-full sm:w-auto"
                  >
                    {doneButtonLabel}
                  </Button>
                ) : null}
              </div>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  )
}
