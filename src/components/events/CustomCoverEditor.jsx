import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ImagePlus,
  Loader2,
  Move,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import {
  COVER_ACCEPT_ATTR,
  COVER_PREFIX,
  MEDIA_LIMITS,
  MODULE_06_MIGRATION_FILE,
  STORAGE_BUCKETS,
} from '@/constants/media'
import {
  COVER_PRESETS,
  getDefaultPresetForCategory,
  resolveEventCover,
  toPresetPath,
} from '@/data/coverPresets'
import { useUpdateEventCover } from '@/hooks/useEventMedia'
import { useResolvedCover } from '@/hooks/useResolvedCover'
import { cn } from '@/lib/cn'
import { mapAuthError } from '@/utils/authErrors'
import {
  createObjectUrlSafe,
  processCoverFile,
  revokeObjectUrlSafe,
} from '@/utils/imageProcessor'
import { formatBytes, validateCoverFile } from '@/utils/mediaValidation'
import { uploadCoverObject } from '@/services/storageService'

const FOCAL_PRESETS = [
  { id: 'top', label: 'Top', focalY: 15 },
  { id: 'center', label: 'Center', focalY: 50 },
  { id: 'bottom', label: 'Bottom', focalY: 85 },
]

function isMigrationRequiredError(err) {
  if (!err) return false
  const code = String(err.code || err.error_code || '').toUpperCase()
  const message = String(err.message || '').toUpperCase()
  return (
    code === 'MODULE_06_MIGRATION_REQUIRED' ||
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('MODULE_06_MIGRATION_REQUIRED') ||
    message.includes('BUCKET NOT FOUND')
  )
}

function clampPercent(num) {
  if (!Number.isFinite(num)) return 50
  return Math.max(0, Math.min(100, Math.round(num)))
}

function extractUploadedCoverPath(uploadResult) {
  const raw =
    typeof uploadResult === 'string'
      ? uploadResult
      : uploadResult?.coverPath || uploadResult?.cover_image_path || uploadResult?.path || ''
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''
  return trimmed.startsWith(COVER_PREFIX) ? trimmed : `${COVER_PREFIX}${trimmed}`
}

export function CustomCoverEditor({
  eventId = null,
  eventType = 'other',
  value,
  onChange,
  onPendingCoverChange,
  pendingCover = null,
  disabled = false,
}) {
  const fileInputRef = useRef(null)
  const previewBoxRef = useRef(null)
  const isDraggingFocalRef = useRef(false)
  const validationSeqRef = useRef(0)
  const [lastPresetPath, setLastPresetPath] = useState(() =>
    typeof value === 'string' && value.startsWith('preset:')
      ? value
      : toPresetPath(getDefaultPresetForCategory(eventType).id),
  )

  const updateEventCover = useUpdateEventCover(eventId)
  const resolvedRemote = useResolvedCover(value, eventType)

  // Local staged cover state used when editing a saved event before clicking "Save cover"
  // or mirroring an unsaved event's pendingCover so focal controls stay interactive.
  const [stagedFile, setStagedFile] = useState(() => (eventId ? null : pendingCover?.file || null))
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState(() =>
    eventId ? '' : pendingCover?.previewUrl || '',
  )
  const [focalX, setFocalX] = useState(() =>
    !eventId && pendingCover ? clampPercent(pendingCover.focalX) : 50,
  )
  const [focalY, setFocalY] = useState(() =>
    !eventId && pendingCover ? clampPercent(pendingCover.focalY) : 50,
  )

  const [isDragOver, setIsDragOver] = useState(false)
  const [validationError, setValidationError] = useState('')
  const [actionError, setActionError] = useState('')
  const [migrationMissing, setMigrationMissing] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const [statusNote, setStatusNote] = useState('')

  const ownedPreviewUrlRef = useRef('')

  const activeLastPreset =
    typeof value === 'string' && value.startsWith('preset:') ? value : lastPresetPath

  // Revoke locally owned blob URLs on unmount (only when eventId exists;
  // for unsaved events the parent owns pendingCover.previewUrl across wizard steps).
  useEffect(() => {
    return () => {
      if (ownedPreviewUrlRef.current) {
        revokeObjectUrlSafe(ownedPreviewUrlRef.current)
        ownedPreviewUrlRef.current = ''
      }
    }
  }, [])

  const isSavedCustomCover =
    typeof value === 'string' && value.startsWith(COVER_PREFIX)
  const hasStagedCustom = Boolean(stagedFile && stagedPreviewUrl)
  const hasAnyCustom = hasStagedCustom || isSavedCustomCover
  const isBusy = disabled || isUploading || isRemoving || updateEventCover.isPending

  const fallbackPreset = useMemo(
    () => resolveEventCover(activeLastPreset, eventType),
    [activeLastPreset, eventType],
  )

  const activePreviewSrc = hasStagedCustom
    ? stagedPreviewUrl
    : resolvedRemote.src || fallbackPreset.src
  const activePreviewAlt = hasStagedCustom
    ? `Selected custom cover preview (${stagedFile?.name || 'image'})`
    : resolvedRemote.alt || fallbackPreset.alt

  const clearLocalStaged = useCallback(
    ({ notifyParent = true, revoke = true } = {}) => {
      if (revoke && stagedPreviewUrl) {
        revokeObjectUrlSafe(stagedPreviewUrl)
      }
      if (ownedPreviewUrlRef.current === stagedPreviewUrl) {
        ownedPreviewUrlRef.current = ''
      }
      setStagedFile(null)
      setStagedPreviewUrl('')
      setFocalX(50)
      setFocalY(50)
      if (!eventId && notifyParent) {
        onPendingCoverChange?.(null)
      }
    },
    [eventId, onPendingCoverChange, stagedPreviewUrl],
  )

  const updateFocalPoint = useCallback(
    (nextX, nextY) => {
      const clampedX = clampPercent(nextX)
      const clampedY = clampPercent(nextY)
      setFocalX(clampedX)
      setFocalY(clampedY)
      if (!eventId && stagedFile && stagedPreviewUrl) {
        onPendingCoverChange?.({
          file: stagedFile,
          focalX: clampedX,
          focalY: clampedY,
          previewUrl: stagedPreviewUrl,
        })
      }
    },
    [eventId, onPendingCoverChange, stagedFile, stagedPreviewUrl],
  )

  const handleFileSelection = useCallback(
    async (file) => {
      if (!file || isBusy) return
      const seq = ++validationSeqRef.current
      setValidationError('')
      setActionError('')
      setStatusNote('')

      const validation = await validateCoverFile(file)
      if (seq !== validationSeqRef.current) return
      if (!validation?.ok) {
        setValidationError(
          validation?.error ||
            `Choose a JPG, PNG, or WebP image up to ${formatBytes(MEDIA_LIMITS.maxCoverBytes)}.`,
        )
        return
      }

      const nextUrl = createObjectUrlSafe(file)
      if (!nextUrl) {
        setValidationError('Could not preview this image in your browser. Try another file.')
        return
      }

      // Revoke previous preview URL safely
      if (stagedPreviewUrl) {
        revokeObjectUrlSafe(stagedPreviewUrl)
      } else if (!eventId && pendingCover?.previewUrl) {
        revokeObjectUrlSafe(pendingCover.previewUrl)
      }

      if (eventId) {
        ownedPreviewUrlRef.current = nextUrl
      }

      setStagedFile(file)
      setStagedPreviewUrl(nextUrl)
      setFocalX(50)
      setFocalY(50)

      if (!eventId) {
        onPendingCoverChange?.({
          file,
          focalX: 50,
          focalY: 50,
          previewUrl: nextUrl,
        })
      }
    },
    [eventId, isBusy, onPendingCoverChange, pendingCover, stagedPreviewUrl],
  )

  const handleInputChange = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    void handleFileSelection(file)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
    if (isBusy) return
    const file = e.dataTransfer?.files?.[0]
    void handleFileSelection(file)
  }

  const handleSaveCustomCover = async () => {
    if (!eventId || !stagedFile || isBusy) return
    setActionError('')
    setStatusNote('')
    setMigrationMissing(false)
    setIsUploading(true)

    try {
      const processed = await processCoverFile(stagedFile, {
        focalX: focalX / 100,
        focalY: focalY / 100,
      })
      const blob = processed?.blob || processed
      const extension = processed?.extension || 'webp'
      const mimeType = processed?.mimeType || blob?.type || 'image/webp'

      const uploadResult = await uploadCoverObject(eventId, blob, extension, mimeType)
      const nextCoverPath = extractUploadedCoverPath(uploadResult)
      if (!nextCoverPath) {
        throw new Error('Could not determine uploaded cover storage path.')
      }

      await updateEventCover.mutateAsync(nextCoverPath)

      clearLocalStaged({ notifyParent: false, revoke: true })
      onChange?.(nextCoverPath, { persisted: true })
      setStatusNote('Custom cover saved to your event.')
    } catch (err) {
      if (isMigrationRequiredError(err)) {
        setMigrationMissing(true)
        setActionError(
          import.meta.env.DEV
            ? `Custom cover uploads require the Module 06 database migration (${MODULE_06_MIGRATION_FILE}) and private storage bucket (${STORAGE_BUCKETS.covers}) in Supabase. You can keep using all 9 built-in presets below.`
            : 'Custom cover uploads are temporarily unavailable. You can keep using all 9 built-in cover presets below.',
        )
      } else {
        setActionError(
          mapAuthError(err, 'Could not upload and save this cover image. Please try again.'),
        )
      }
    } finally {
      setIsUploading(false)
    }
  }

  const handleRestoreOrRemoveCustom = async (presetId = null) => {
    if (isBusy) return
    setActionError('')
    setValidationError('')
    setStatusNote('')

    const targetPresetPath = presetId
      ? toPresetPath(presetId)
      : activeLastPreset || toPresetPath(getDefaultPresetForCategory(eventType).id)

    // If only a local unsaved preview is active, clear it immediately
    if (!isSavedCustomCover) {
      clearLocalStaged({ notifyParent: true, revoke: true })
      if (presetId) {
        setLastPresetPath(targetPresetPath)
        onChange?.(targetPresetPath)
      }
      setStatusNote(presetId ? 'Restored preset cover.' : 'Removed staged custom cover.')
      return
    }

    // Saved custom cover on an existing event — swap atomically via RPC so old object
    // is removed only after DB update succeeds.
    if (eventId) {
      setIsRemoving(true)
      try {
        await updateEventCover.mutateAsync(targetPresetPath)
        clearLocalStaged({ notifyParent: false, revoke: true })
        setLastPresetPath(targetPresetPath)
        onChange?.(targetPresetPath, { persisted: true })
        setStatusNote('Custom cover removed and preset restored.')
      } catch (err) {
        if (isMigrationRequiredError(err)) {
          setMigrationMissing(true)
          setActionError(
            import.meta.env.DEV
              ? `Updating custom covers requires the Module 06 database migration (${MODULE_06_MIGRATION_FILE}). You can still choose a preset when saving this event.`
              : 'Custom cover updates are temporarily unavailable. You can still choose a preset cover when saving this event.',
          )
        } else {
          setActionError(mapAuthError(err, 'Could not remove the custom cover. Please try again.'))
        }
      } finally {
        setIsRemoving(false)
      }
      return
    }

    onChange?.(targetPresetPath)
  }

  const handleSelectPreset = (presetId) => {
    if (isBusy) return
    const nextPath = toPresetPath(presetId)
    setLastPresetPath(nextPath)
    setValidationError('')
    setActionError('')
    setStatusNote('')

    if (hasStagedCustom) {
      clearLocalStaged({ notifyParent: true, revoke: true })
    }

    onChange?.(nextPath)
  }

  const updateFocalFromPointer = (clientX, clientY) => {
    const rect = previewBoxRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return
    const nextX = ((clientX - rect.left) / rect.width) * 100
    const nextY = ((clientY - rect.top) / rect.height) * 100
    updateFocalPoint(nextX, nextY)
  }

  const handlePreviewPointerDown = (e) => {
    if (!hasStagedCustom || isBusy) return
    isDraggingFocalRef.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    updateFocalFromPointer(e.clientX, e.clientY)
  }

  const handlePreviewPointerMove = (e) => {
    if (!isDraggingFocalRef.current || !hasStagedCustom || isBusy) return
    updateFocalFromPointer(e.clientX, e.clientY)
  }

  const handlePreviewPointerUp = () => {
    isDraggingFocalRef.current = false
  }

  const activeBadgeLabel = hasStagedCustom
    ? eventId
      ? 'Preview — not saved yet'
      : 'Staged custom cover'
    : isSavedCustomCover
      ? 'Custom cover'
      : resolvedRemote.label || fallbackPreset.label

  return (
    <div className="space-y-6">
      {/* Live 16:10 cover preview */}
      <div className="overflow-hidden rounded-xl border border-line bg-surface-muted">
        <div
          ref={previewBoxRef}
          onPointerDown={handlePreviewPointerDown}
          onPointerMove={handlePreviewPointerMove}
          onPointerUp={handlePreviewPointerUp}
          onPointerCancel={handlePreviewPointerUp}
          className={cn(
            'relative aspect-[16/10] w-full overflow-hidden select-none',
            hasStagedCustom && !isBusy && 'cursor-crosshair touch-none',
          )}
        >
          <img
            src={activePreviewSrc}
            alt={activePreviewAlt}
            draggable={false}
            style={{
              objectPosition: hasStagedCustom ? `${focalX}% ${focalY}%` : '50% 50%',
            }}
            className="h-full w-full object-cover transition-[object-position] duration-75"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15" />

          {/* Focal point marker while positioning a staged image */}
          {hasStagedCustom ? (
            <span
              aria-hidden="true"
              style={{ left: `${focalX}%`, top: `${focalY}%` }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/80 p-1.5 text-white shadow-md"
            >
              <Move className="h-3 w-3" />
            </span>
          ) : null}

          <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2">
            <Badge variant="overlay">{activeBadgeLabel}</Badge>
            <Badge variant="overlay">
              {hasStagedCustom
                ? formatBytes(stagedFile.size)
                : isSavedCustomCover
                  ? 'Stored in private cloud'
                  : 'Built-in preset'}
            </Badge>
          </div>
        </div>

        {/* Focal-point reposition controls when a local cover is staged */}
        {hasStagedCustom ? (
          <div className="space-y-4 border-t border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">Reposition framing (16:10)</p>
                <p className="text-xs text-ink-secondary">
                  Click or drag on the preview, or use the sliders below to choose the focal point.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {FOCAL_PRESETS.map((preset) => {
                  const isActive = Math.abs(focalY - preset.focalY) <= 5 && focalX === 50
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateFocalPoint(50, preset.focalY)}
                      className={cn(
                        'cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50',
                        isActive
                          ? 'border-primary bg-primary-light text-primary'
                          : 'border-line bg-bg-secondary text-ink-secondary hover:border-line-strong hover:text-ink',
                      )}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs">
                <span className="flex items-center justify-between font-medium text-ink">
                  <span>Horizontal</span>
                  <span className="tabular-nums text-ink-tertiary">{focalX}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={focalX}
                  disabled={isBusy}
                  onChange={(e) => updateFocalPoint(Number(e.target.value), focalY)}
                  className="h-2 w-full cursor-pointer accent-[#6C47FF]"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="flex items-center justify-between font-medium text-ink">
                  <span>Vertical</span>
                  <span className="tabular-nums text-ink-tertiary">{focalY}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={focalY}
                  disabled={isBusy}
                  onChange={(e) => updateFocalPoint(focalX, Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-[#6C47FF]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3">
              {eventId ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => {
                      clearLocalStaged({ notifyParent: false, revoke: true })
                      setActionError('')
                    }}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isBusy}
                    onClick={handleSaveCustomCover}
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Optimising &amp; saving...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Save custom cover
                      </>
                    )}
                  </Button>
                </>
              ) : (
                <p className="text-xs text-ink-secondary">
                  Ready to upload — this cover will be optimised and saved automatically right after
                  your draft is created.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Upload custom cover dropzone & actions */}
      <div className="space-y-3">
        <input
          ref={fileInputRef}
          type="file"
          accept={COVER_ACCEPT_ATTR}
          disabled={isBusy}
          onChange={handleInputChange}
          className="sr-only"
          aria-label="Upload custom cover image"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault()
            if (!isBusy) setIsDragOver(true)
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col gap-3 rounded-xl border border-dashed px-4 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between',
            isDragOver
              ? 'border-primary bg-primary-light/40'
              : 'border-line-strong bg-bg-secondary/60',
            isBusy && 'opacity-70',
          )}
        >
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-primary">
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Custom event cover</p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Drag and drop a JPG, PNG, or WebP up to {formatBytes(MEDIA_LIMITS.maxCoverBytes)}.
                Optimised automatically to 16:10.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {hasAnyCustom ? 'Replace cover' : 'Upload custom cover'}
            </Button>

            {hasAnyCustom ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() =>
                    handleRestoreOrRemoveCustom(getDefaultPresetForCategory(eventType).id)
                  }
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore preset
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => handleRestoreOrRemoveCustom(null)}
                  className="text-error hover:bg-[var(--color-error-soft)] hover:text-error"
                >
                  {isRemoving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Removing...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove custom cover
                    </>
                  )}
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {/* Migration missing warning */}
        {migrationMissing ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-[var(--color-warning-soft)] p-3 text-xs text-ink"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <p className="leading-relaxed">
              {actionError ||
                (import.meta.env.DEV
                  ? `Custom cover uploads require the Module 06 database migration (${MODULE_06_MIGRATION_FILE}) in Supabase. Built-in presets remain fully usable below.`
                  : 'Custom cover uploads are temporarily unavailable. Built-in cover presets remain available below.')}
            </p>
          </div>
        ) : validationError || actionError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] p-3 text-xs text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{validationError || actionError}</p>
          </div>
        ) : statusNote ? (
          <p className="text-xs font-medium text-success">{statusNote}</p>
        ) : null}
      </div>

      {/* All 9 built-in cover presets */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-ink">Cover presets</p>
          <p className="text-xs text-ink-tertiary">
            Choose any curated preset below or upload your own photo above.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {COVER_PRESETS.map((preset) => {
            const presetPath = toPresetPath(preset.id)
            const isSelected =
              !hasAnyCustom &&
              (value === presetPath ||
                (!value && fallbackPreset.presetId === preset.id))
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isBusy}
                onClick={() => handleSelectPreset(preset.id)}
                aria-pressed={isSelected}
                className={cn(
                  'group relative cursor-pointer overflow-hidden rounded-xl border text-left transition-all disabled:cursor-not-allowed disabled:opacity-60',
                  isSelected
                    ? 'border-primary ring-2 ring-[var(--color-primary-ring)]'
                    : 'border-line hover:border-line-strong',
                )}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted">
                  <img
                    src={preset.src}
                    alt={preset.alt}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  {isSelected ? (
                    <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white shadow-sm">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  ) : null}
                </div>
                <div className="bg-surface px-2.5 py-2">
                  <p className="truncate text-xs font-semibold text-ink">{preset.label}</p>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default CustomCoverEditor
