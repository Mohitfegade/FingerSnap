import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, Film, ImagePlus, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import {
  demoUploadSchema,
  isSupportedMediaFile,
  isVideoMediaFile,
  MAX_DEMO_FILE_BYTES,
} from '@/schemas/demoUploadSchema'
import { formatFileSize } from '@/utils/formatters'
import { cn } from '@/lib/cn'

function makeFileId(file) {
  return `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 6)}`
}

export function DemoUploadModal({ open, onClose, onUpload }) {
  const [entries, setEntries] = useState([]) // [{ id, file, url, isVideo }]
  const [validationWarnings, setValidationWarnings] = useState([])
  const [dragging, setDragging] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef(null)
  const entriesRef = useRef([])
  const cancelledRef = useRef(false)

  useEffect(() => {
    entriesRef.current = entries
  }, [entries])

  useEffect(() => {
    return () => {
      entriesRef.current.forEach((entry) => URL.revokeObjectURL(entry.url))
    }
  }, [])

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(demoUploadSchema),
    defaultValues: {
      uploaderName: '',
      caption: '',
    },
  })

  const clearEntries = () => {
    entriesRef.current.forEach((entry) => URL.revokeObjectURL(entry.url))
    entriesRef.current = []
    setEntries([])
  }

  const handleClose = () => {
    cancelledRef.current = true
    clearEntries()
    setValidationWarnings([])
    setDragging(false)
    setSubmitting(false)
    reset()
    onClose()
  }

  const acceptFiles = (fileList) => {
    const incoming = Array.from(fileList || [])
    if (incoming.length === 0) return

    const nextWarnings = []
    const accepted = []

    incoming.forEach((file) => {
      if (!isSupportedMediaFile(file)) {
        nextWarnings.push(
          `“${file.name}” skipped — unsupported format. Use JPG, PNG, WebP, GIF, MP4, WebM, or MOV.`,
        )
        return
      }
      if (file.size > MAX_DEMO_FILE_BYTES) {
        nextWarnings.push(
          `“${file.name}” skipped — exceeds the 25 MB local demo limit (${formatFileSize(file.size)}).`,
        )
        return
      }
      accepted.push({
        id: makeFileId(file),
        file,
        url: URL.createObjectURL(file),
        isVideo: isVideoMediaFile(file),
      })
    })

    setValidationWarnings(nextWarnings)
    if (accepted.length > 0) {
      setEntries((prev) => [...prev, ...accepted])
    }
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  const removeEntry = (id) => {
    setEntries((prev) => {
      const target = prev.find((item) => item.id === id)
      if (target) URL.revokeObjectURL(target.url)
      return prev.filter((item) => item.id !== id)
    })
  }

  const onSubmit = async (values) => {
    if (entries.length === 0) {
      setValidationWarnings(['Select at least one supported photo or video file to preview.'])
      return
    }
    cancelledRef.current = false
    setSubmitting(true)
    setValidationWarnings([])

    try {
      const files = entries.map((item) => item.file)
      await onUpload({
        files,
        uploaderName: values.uploaderName,
        caption: values.caption,
        shouldAbort: () => cancelledRef.current,
      })
      if (!cancelledRef.current) {
        handleClose()
      }
    } catch (err) {
      if (!cancelledRef.current) {
        setValidationWarnings([
          err?.message || 'Could not store these files locally in your browser.',
        ])
      }
    } finally {
      if (!cancelledRef.current) {
        setSubmitting(false)
      }
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Add media to local demo"
      description="Stored only in this browser via IndexedDB. Not uploaded to a server or shared with other devices."
    >
      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event)
        }}
        className="space-y-5"
        noValidate
      >
        {/* Dropzone (always available to add more files) */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            acceptFiles(e.dataTransfer.files)
          }}
          className={cn(
            'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-6 text-center transition-colors',
            dragging
              ? 'border-primary bg-primary-light/50'
              : 'border-line-strong bg-bg-secondary/70',
          )}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface text-primary shadow-[var(--shadow-subtle)]">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-sm font-semibold text-ink">
            {entries.length > 0 ? 'Add more photos or videos' : 'Drag & drop photos or videos'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            JPG, PNG, WebP, GIF, MP4, WebM, MOV · up to 25 MB each
          </p>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime"
            data-testid="demo-upload-input"
            className="sr-only"
            onChange={(e) => acceptFiles(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3.5"
            onClick={() => inputRef.current?.click()}
          >
            Browse files
          </Button>
        </div>

        {/* Selected files preview list */}
        {entries.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-ink-secondary">
              <span className="font-medium text-ink">
                {entries.length} {entries.length === 1 ? 'file' : 'files'} ready to add
              </span>
              <button
                type="button"
                onClick={clearEntries}
                className="cursor-pointer font-medium text-ink-tertiary hover:text-error"
              >
                Clear all
              </button>
            </div>
            <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center gap-3 rounded-xl border border-line bg-bg-secondary p-2"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                    {entry.isVideo ? (
                      <video
                        src={entry.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={entry.url}
                        alt={entry.file.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-xs font-medium text-ink">
                      {entry.isVideo ? (
                        <Film className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      ) : null}
                      <span className="truncate">{entry.file.name}</span>
                    </p>
                    <p className="text-[11px] text-ink-tertiary tabular-nums">
                      {formatFileSize(entry.file.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.id)}
                    aria-label={`Remove ${entry.file.name}`}
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-tertiary hover:bg-surface-muted hover:text-error"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {validationWarnings.length > 0 ? (
          <div
            role="alert"
            className="space-y-1 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-3.5 py-2.5 text-xs text-ink"
          >
            {validationWarnings.map((msg) => (
              <p key={msg} className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-error" aria-hidden="true" />
                <span>{msg}</span>
              </p>
            ))}
          </div>
        ) : null}

        <Field
          label="Your display name"
          htmlFor="demo-uploader-name"
          error={errors.uploaderName?.message}
        >
          <Input
            id="demo-uploader-name"
            placeholder="e.g. Rohan K."
            error={errors.uploaderName?.message}
            {...register('uploaderName')}
          />
        </Field>

        <Field
          label="Caption (optional)"
          htmlFor="demo-caption"
          error={errors.caption?.message}
        >
          <Textarea
            id="demo-caption"
            rows={2}
            placeholder="Golden hour view from the back table..."
            error={errors.caption?.message}
            {...register('caption')}
          />
        </Field>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || entries.length === 0}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            {submitting
              ? 'Saving locally...'
              : entries.length > 1
                ? `Add ${entries.length} files`
                : 'Add to demo gallery'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
