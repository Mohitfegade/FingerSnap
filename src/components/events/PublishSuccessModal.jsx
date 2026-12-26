import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
} from 'lucide-react'
import { EventQRCode } from '@/components/events/EventQRCode'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { ROUTES } from '@/constants/routes'
import { resolveEventCover } from '@/data/coverPresets'
import { useToast } from '@/hooks/useToast'
import { buildPublicEventUrl } from '@/utils/eventUrls'
import { downloadQrPng } from '@/utils/qrExport'

async function copyTextWithFallback(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to execCommand fallback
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

export function PublishSuccessModal({ open, onClose, event }) {
  const { addToast } = useToast()
  const prefersReducedMotion = useReducedMotion()
  const qrSvgRef = useRef(null)
  const copyTimerRef = useRef(null)

  const [copied, setCopied] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const cover = useMemo(
    () => (event ? resolveEventCover(event.cover_image_path, event.event_type) : null),
    [event],
  )
  const publicUrlInfo = useMemo(
    () => (event?.slug ? buildPublicEventUrl(event.slug) : null),
    [event],
  )

  const handleCopyLink = async () => {
    if (!publicUrlInfo?.url) return
    const ok = await copyTextWithFallback(publicUrlInfo.url)
    if (ok) {
      setCopied(true)
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2200)
      addToast({
        variant: 'success',
        title: 'Event link copied',
        description: publicUrlInfo.url,
      })
      return
    }
    addToast({
      variant: 'warning',
      title: 'Copy unavailable',
      description: 'Select and copy the URL manually from the box.',
    })
  }

  const handleDownloadQr = async () => {
    if (!event || !qrSvgRef.current || isDownloading) return
    setIsDownloading(true)
    const slugPart = String(event.slug || 'event').replace(/[^a-z0-9-_]/gi, '-')
    try {
      await downloadQrPng(qrSvgRef.current, `${slugPart}-qr`, 1024)
      addToast({
        variant: 'success',
        title: 'QR code downloaded',
        description: 'Saved as a high-resolution PNG file.',
      })
    } catch {
      addToast({
        variant: 'error',
        title: 'Could not download QR code',
        description: 'Open Share QR & posters to retry or save the SVG version.',
      })
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <Modal
      open={Boolean(open && event)}
      onClose={onClose}
      size="md"
      title="Your event is live!"
      description="Share this link or scannable QR code so guests can open your event page."
    >
      {event && publicUrlInfo ? (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
          }
          className="space-y-5"
        >
          {/* Event identity strip */}
          <div className="flex items-center gap-3.5 rounded-xl border border-line bg-bg-secondary p-3">
            {cover ? (
              <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                <img
                  src={cover.src}
                  alt={cover.alt}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-success">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Published
              </div>
              <p className="mt-0.5 truncate font-[var(--font-heading)] text-sm font-bold text-ink">
                {event.title}
              </p>
            </div>
          </div>

          {/* Scannable QR preview */}
          <div className="flex flex-col items-center rounded-2xl border border-line bg-bg-secondary p-5 text-center">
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

            <div className="mt-4 flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2">
              <input
                type="text"
                readOnly
                value={publicUrlInfo.url}
                aria-label="Published event URL"
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-ink focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                aria-label="Copy published event link"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {publicUrlInfo.isLocalhost ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-warning/25 bg-[var(--color-warning-soft)] p-3 text-xs text-ink"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <p className="leading-relaxed text-ink-secondary">
                This QR code currently points to <code className="font-mono">localhost</code>.
                Phones on another network cannot open it until the site is deployed or a public
                origin is configured.
              </p>
            </div>
          ) : null}

          {/* Primary actions grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Button type="button" variant="outline" onClick={handleCopyLink}>
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-success" aria-hidden="true" />
                  Copied link
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy link
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isDownloading}
              onClick={handleDownloadQr}
            >
              {isDownloading ? (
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

            <Link
              to={ROUTES.dashboardEventShare(event.id)}
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.985]"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              Share QR &amp; posters
            </Link>

            <Link
              to={ROUTES.publicEvent(event.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,border-color,transform] duration-150 hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              View event
            </Link>
          </div>

          <div className="flex justify-end border-t border-line pt-4">
            <Link
              to={ROUTES.dashboardEventDetail(event.id)}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
            >
              Manage event
            </Link>
          </div>
        </motion.div>
      ) : null}
    </Modal>
  )
}
