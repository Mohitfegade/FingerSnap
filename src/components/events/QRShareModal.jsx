import { useMemo, useRef } from 'react'
import { Copy, Download } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/hooks/useToast'

export function QRShareModal({ open, onClose, eventTitle, eventLocation, sharePath = '/demo' }) {
  const qrWrapRef = useRef(null)
  const { addToast } = useToast()

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return `https://fingersnap.app${sharePath}`
    return `${window.location.origin}${sharePath}`
  }, [sharePath])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      addToast({
        variant: 'success',
        title: 'Event link copied',
        description: shareUrl,
      })
    } catch {
      addToast({
        variant: 'warning',
        title: 'Copy unavailable',
        description: 'Select and copy the URL manually from the box below.',
      })
    }
  }

  const handleDownloadSvg = () => {
    const svgNode = qrWrapRef.current?.querySelector('svg')
    if (!svgNode) return
    const serializer = new XMLSerializer()
    const source = serializer.serializeToString(svgNode)
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${eventTitle.toLowerCase().replace(/\s+/g, '-')}-qr.svg`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    addToast({
      variant: 'success',
      title: 'QR code SVG downloaded',
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Scan to open gallery"
      description={`${eventTitle} · ${eventLocation} (Sample demo QR code)`}
    >
      <div className="flex flex-col items-center text-center">
        <div
          ref={qrWrapRef}
          className="rounded-2xl border border-line bg-white p-5 shadow-[var(--shadow-subtle)]"
        >
          <QRCodeSVG
            value={shareUrl}
            size={200}
            level="M"
            fgColor="#111114"
            bgColor="#FFFFFF"
          />
        </div>

        <p className="mt-4 max-w-xs text-xs leading-relaxed text-ink-secondary">
          Open your phone camera and point at this QR code to jump directly into the Sunset
          Sessions demo album.
        </p>

        <div className="mt-5 flex w-full items-center gap-2 rounded-lg border border-line bg-bg-secondary px-3 py-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Event share link"
            className="min-w-0 flex-1 bg-transparent text-xs text-ink focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy link"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
          <Button variant="outline" onClick={handleCopy}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copy link
          </Button>
          <Button onClick={handleDownloadSvg}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Save SVG
          </Button>
        </div>
      </div>
    </Modal>
  )
}
