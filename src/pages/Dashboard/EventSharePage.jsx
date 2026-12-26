import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ChevronRight,
  Download,
  ExternalLink,
  FileImage,
  FileQuestion,
  Lock,
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { EventQRCode } from '@/components/events/EventQRCode'
import { QRPosterPreview } from '@/components/events/QRPosterPreview'
import { ShareActionsPanel } from '@/components/events/ShareActionsPanel'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Input'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { BRAND } from '@/constants/brand'
import { ROUTES } from '@/constants/routes'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useEvent } from '@/hooks/useEvents'
import { useResolvedCover } from '@/hooks/useResolvedCover'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { mapAuthError } from '@/utils/authErrors'
import { EVENT_STATUS_META, getCategoryLabel } from '@/utils/eventHelpers'
import { buildPublicEventUrl } from '@/utils/eventUrls'
import { formatEventDate } from '@/utils/formatters'
import {
  downloadQrPng,
  downloadQrSvg,
  exportPosterPng,
  isQrColorReadable,
} from '@/utils/qrExport'

const PRIMARY_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:bg-primary-hover active:scale-[0.985]'

const OUTLINE_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]'

const COLOR_PRESETS = [
  { id: 'black', label: 'Default Black', hex: '#111114' },
  { id: 'violet', label: 'FingerSnap Violet', hex: BRAND.primaryColor },
]

const EXPORT_SIZES = [512, 1024, 2048]

const POSTER_TEMPLATES = [
  {
    id: 'minimal',
    label: 'Minimal',
    description: 'Clean white paper & crisp rule',
    swatchClass: 'bg-white border-[#E6E6EC]',
    accentClass: 'bg-[#111114]',
  },
  {
    id: 'celebration',
    label: 'Celebration',
    description: 'Ivory frame, gold trim & cover',
    swatchClass: 'bg-[#FBF8F3] border-[#D4A853]',
    accentClass: 'bg-[#D4A853]',
  },
  {
    id: 'modern',
    label: 'Modern',
    description: 'Charcoal & electric violet',
    swatchClass: 'bg-[#101014] border-[#6C47FF]',
    accentClass: 'bg-[#6C47FF]',
  },
]

const DEFAULT_PREFERENCES = {
  fgColor: '#111114',
  showLogo: false,
  showTitle: true,
  instructionText: 'Scan to open the event album',
  exportSize: 1024,
  templateId: 'minimal',
}

function isValidHexColor(value) {
  return typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim())
}

function normalizeColorInput(value) {
  const cleaned = String(value || '').trim()
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase()
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned
      .slice(1)
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase()}`
  }
  return cleaned
}

function readStoredPreferences(storageKey) {
  if (typeof window === 'undefined' || !storageKey) return DEFAULT_PREFERENCES
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return DEFAULT_PREFERENCES
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PREFERENCES

    const templateValid = POSTER_TEMPLATES.some((tpl) => tpl.id === parsed.templateId)
    const sizeValid = EXPORT_SIZES.includes(Number(parsed.exportSize))

    return {
      fgColor: isValidHexColor(parsed.fgColor)
        ? normalizeColorInput(parsed.fgColor)
        : DEFAULT_PREFERENCES.fgColor,
      showLogo: typeof parsed.showLogo === 'boolean' ? parsed.showLogo : DEFAULT_PREFERENCES.showLogo,
      showTitle:
        typeof parsed.showTitle === 'boolean' ? parsed.showTitle : DEFAULT_PREFERENCES.showTitle,
      instructionText:
        typeof parsed.instructionText === 'string'
          ? parsed.instructionText.slice(0, 80)
          : DEFAULT_PREFERENCES.instructionText,
      exportSize: sizeValid ? Number(parsed.exportSize) : DEFAULT_PREFERENCES.exportSize,
      templateId: templateValid ? parsed.templateId : DEFAULT_PREFERENCES.templateId,
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

function toFileStem(title, fallback = 'fingersnap-event') {
  const cleaned = String(title || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || fallback
}

function ToggleRow({ id, label, description, checked, onChange }) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line bg-bg-secondary/50 px-3.5 py-3 transition-colors hover:border-line-strong"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        {description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">{description}</p>
        ) : null}
      </div>
      <span className="relative mt-0.5 inline-flex shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span className="h-5 w-9 rounded-full border border-line-strong bg-surface-muted transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--color-primary-ring)] peer-focus-visible:ring-offset-2" />
        <span className="pointer-events-none absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  )
}

export function EventSharePage() {
  const { id } = useParams()
  const { addToast } = useToast()
  const { data: event, isLoading, isError, error, refetch } = useEvent(id)

  const storageKey = id ? `${BRAND.storageKeys.qrCustomizationPrefix}${id}` : ''
  const [prefs, setPrefs] = useState(() => readStoredPreferences(storageKey))
  const [hexDraft, setHexDraft] = useState(() => prefs.fgColor)
  const [activePreview, setActivePreview] = useState('qr')
  const [exportingKind, setExportingKind] = useState(null)

  const qrSvgRef = useRef(null)
  const printTimeoutRef = useRef(null)
  const pendingPrintRef = useRef(false)
  const hydratedKeyRef = useRef(storageKey)

  useDocumentTitle(
    event?.title ? `Share ${event.title}` : 'Share & QR kit',
    'Generate local QR codes, copy share links, and print A4 event posters.',
  )

  // Re-hydrate preferences when switching between event IDs
  useEffect(() => {
    if (!storageKey || hydratedKeyRef.current === storageKey) return
    const loaded = readStoredPreferences(storageKey)
    hydratedKeyRef.current = storageKey
    setPrefs(loaded)
    setHexDraft(loaded.fgColor)
  }, [storageKey])

  // Persist style preferences locally per event
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(prefs))
    } catch {
      // Ignore quota / privacy mode storage failures
    }
  }, [prefs, storageKey])

  // Clean up any lingering print class or timer on unmount
  useEffect(() => {
    const cleanupPrintClass = () => {
      document.body.classList.remove('printing-poster')
      if (printTimeoutRef.current) {
        window.clearTimeout(printTimeoutRef.current)
        printTimeoutRef.current = null
      }
      pendingPrintRef.current = false
    }

    window.addEventListener('afterprint', cleanupPrintClass)
    return () => {
      window.removeEventListener('afterprint', cleanupPrintClass)
      cleanupPrintClass()
    }
  }, [])

  const eventSlug = event?.slug || ''
  const coverImagePath = event?.cover_image_path || ''
  const eventType = event?.event_type || ''

  const publicUrlMeta = useMemo(
    () => (eventSlug ? buildPublicEventUrl(eventSlug) : null),
    [eventSlug],
  )
  const shareUrl = publicUrlMeta?.url || ''
  const isLocalhost = Boolean(publicUrlMeta?.isLocalhost)
  const cover = useResolvedCover(coverImagePath, eventType)

  const contrast = useMemo(
    () => isQrColorReadable(hexDraft, '#FFFFFF'),
    [hexDraft],
  )

  const safeFgColor = useMemo(
    () => (isValidHexColor(hexDraft) ? normalizeColorInput(hexDraft) : prefs.fgColor),
    [hexDraft, prefs.fgColor],
  )

  const triggerWindowPrint = useCallback(() => {
    document.body.classList.add('printing-poster')
    if (printTimeoutRef.current) window.clearTimeout(printTimeoutRef.current)
    printTimeoutRef.current = window.setTimeout(() => {
      document.body.classList.remove('printing-poster')
      printTimeoutRef.current = null
      pendingPrintRef.current = false
    }, 3000)

    try {
      window.print()
    } catch {
      document.body.classList.remove('printing-poster')
      pendingPrintRef.current = false
      addToast({
        variant: 'error',
        title: 'Print dialog unavailable',
        description: 'Download the A4 poster PNG instead and print it from your device.',
      })
    }
  }, [addToast])

  // If user pressed Print while viewing the QR Code tab, wait for #printable-poster to mount
  useEffect(() => {
    if (!pendingPrintRef.current || activePreview !== 'poster') return undefined
    let frameTwo = 0
    const frameOne = window.requestAnimationFrame(() => {
      frameTwo = window.requestAnimationFrame(() => {
        if (pendingPrintRef.current) {
          triggerWindowPrint()
        }
      })
    })
    return () => {
      window.cancelAnimationFrame(frameOne)
      if (frameTwo) window.cancelAnimationFrame(frameTwo)
    }
  }, [activePreview, triggerWindowPrint])

  const updatePref = (key, value) => {
    setPrefs((prev) => ({ ...prev, [key]: value }))
  }

  const handleSelectColor = (nextHex) => {
    const normalized = normalizeColorInput(nextHex)
    setHexDraft(normalized)
    if (isValidHexColor(normalized)) {
      updatePref('fgColor', normalized)
    }
  }

  const handleHexInputChange = (raw) => {
    const formatted = raw.startsWith('#') ? raw : `#${raw}`
    const capped = formatted.slice(0, 7)
    setHexDraft(capped)
    if (isValidHexColor(capped)) {
      updatePref('fgColor', normalizeColorInput(capped))
    }
  }

  const handleReset = () => {
    setPrefs(DEFAULT_PREFERENCES)
    setHexDraft(DEFAULT_PREFERENCES.fgColor)
    addToast({
      variant: 'info',
      title: 'QR style reset to defaults',
    })
  }

  const fileStem = toFileStem(event?.slug || event?.title)

  const handleDownloadSvg = async () => {
    if (!contrast.readable) return
    try {
      await downloadQrSvg(qrSvgRef.current, `${fileStem}-qr.svg`)
      addToast({
        variant: 'success',
        title: 'QR code SVG downloaded',
      })
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not export SVG',
        description: err?.message || 'Please try again.',
      })
    }
  }

  const handleDownloadPng = async () => {
    if (!contrast.readable || exportingKind) return
    setExportingKind('png')
    try {
      await downloadQrPng(qrSvgRef.current, `${fileStem}-qr-${prefs.exportSize}px.png`, prefs.exportSize)
      addToast({
        variant: 'success',
        title: `QR code PNG downloaded (${prefs.exportSize}px)`,
      })
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not export PNG',
        description: err?.message || 'Please try again.',
      })
    } finally {
      setExportingKind(null)
    }
  }

  const handleDownloadPosterPng = async () => {
    if (!contrast.readable || exportingKind || !event) return
    setExportingKind('poster')
    try {
      await exportPosterPng({
        templateId: prefs.templateId,
        eventTitle: event.title,
        eventDate: event.event_date ? formatEventDate(event.event_date) : '',
        location: event.location || '',
        coverSrc: cover.src,
        instructionText: prefs.instructionText,
        showTitle: prefs.showTitle,
        fgColor: safeFgColor,
        showLogo: prefs.showLogo,
        qrSvgNode: qrSvgRef.current,
        fileName: `${fileStem}-poster-${prefs.templateId}-a4.png`,
      })
      addToast({
        variant: 'success',
        title: 'A4 poster PNG downloaded',
        description: 'Ready to print at 1240×1754px (150 DPI).',
      })
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not export A4 poster',
        description: err?.message || 'Please try again.',
      })
    } finally {
      setExportingKind(null)
    }
  }

  const handlePrintPoster = () => {
    if (!contrast.readable) return
    pendingPrintRef.current = true
    if (activePreview !== 'poster') {
      setActivePreview('poster')
      return
    }
    triggerWindowPrint()
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton className="h-5 w-72 rounded-md" />
        <LoadingSkeleton className="h-20 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <LoadingSkeleton className="h-64 rounded-2xl" />
            <LoadingSkeleton className="h-80 rounded-2xl" />
          </div>
          <LoadingSkeleton className="h-[560px] rounded-2xl lg:col-span-7" />
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-tertiary">
          <Link to={ROUTES.dashboard} className="hover:text-ink">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link to={ROUTES.dashboardEvents} className="hover:text-ink">
            My events
          </Link>
        </nav>

        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-14 text-center"
        >
          <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Could not load sharing kit</h1>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {mapAuthError(error, 'We could not load this event right now. Please retry.')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
            <Link to={ROUTES.dashboardEvents} className={OUTLINE_LINK_CLASS}>
              Back to My events
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!event) {
    return (
      <div className="space-y-6">
        <EmptyState
          icon={FileQuestion}
          title="Event not found"
          description="This event does not exist, was deleted, or belongs to a different account."
          action={
            <Link to={ROUTES.dashboardEvents} className={PRIMARY_LINK_CLASS}>
              Back to My events
            </Link>
          }
        />
      </div>
    )
  }

  const statusMeta = EVENT_STATUS_META[event.status] || EVENT_STATUS_META.draft
  const categoryLabel = getCategoryLabel(event.event_type)

  if (event.status !== 'published') {
    return (
      <div className="space-y-6">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-tertiary"
        >
          <Link to={ROUTES.dashboard} className="transition-colors hover:text-ink">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link to={ROUTES.dashboardEvents} className="transition-colors hover:text-ink">
            My events
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link
            to={ROUTES.dashboardEventDetail(event.id)}
            className="truncate transition-colors hover:text-ink"
          >
            {event.title}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="text-ink" aria-current="page">
            Share &amp; QR
          </span>
        </nav>

        <section className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-8 text-center sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-bg-secondary text-primary">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="mt-4 flex items-center justify-center gap-2">
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
          </div>

          <h1 className="mt-3 font-[var(--font-heading)] text-2xl font-extrabold tracking-[-0.025em] text-ink">
            Sharing is locked until published
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            “{event.title}” is currently <span className="font-medium text-ink">{statusMeta.label.toLowerCase()}</span>.
            Production sharing links, scannable QR codes, and printable A4 posters are enabled only
            once an event is published.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link to={ROUTES.dashboardEventDetail(event.id)} className={PRIMARY_LINK_CLASS}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to event details
            </Link>
            <Link to={ROUTES.dashboardEvents} className={OUTLINE_LINK_CLASS}>
              My events
            </Link>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-tertiary"
      >
        <Link to={ROUTES.dashboard} className="transition-colors hover:text-ink">
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link to={ROUTES.dashboardEvents} className="transition-colors hover:text-ink">
          My events
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link
          to={ROUTES.dashboardEventDetail(event.id)}
          className="max-w-[180px] truncate transition-colors hover:text-ink sm:max-w-xs"
        >
          {event.title}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="text-ink" aria-current="page">
          Share &amp; QR
        </span>
      </nav>

      {/* Header */}
      <header className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
            <Badge variant="neutral">{categoryLabel}</Badge>
          </div>
          <h1 className="font-[var(--font-heading)] text-[clamp(1.35rem,2.4vw,1.9rem)] font-extrabold tracking-[-0.03em] text-ink break-words">
            Share &amp; QR kit
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary sm:text-sm">
            <span className="font-medium text-ink">{event.title}</span>
            {event.event_date ? (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-ink-tertiary" aria-hidden="true" />
                {formatEventDate(event.event_date)}
              </span>
            ) : null}
            {event.location ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-ink-tertiary" aria-hidden="true" />
                {event.location}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link to={ROUTES.publicEvent(event.slug)} className={OUTLINE_LINK_CLASS}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Open public album
          </Link>
          <Link to={ROUTES.dashboardEventDetail(event.id)} className={OUTLINE_LINK_CLASS}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Event details
          </Link>
        </div>
      </header>

      {/* Main studio layout: Preview first on mobile, sticky right column on desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Controls column (Left on desktop, second on mobile) */}
        <div className="order-2 space-y-6 lg:order-1 lg:col-span-5">
          <ShareActionsPanel
            eventTitle={event.title}
            shareUrl={shareUrl}
            isLocalhost={isLocalhost}
          />

          {/* QR customisation */}
          <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">
                  QR customisation
                </h2>
                <p className="mt-0.5 text-xs text-ink-tertiary">
                  Style preferences save on this browser only.
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            </div>

            {/* Foreground colour */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">QR colour</span>
                <Badge
                  variant={
                    !contrast.readable
                      ? 'error'
                      : contrast.warning
                        ? 'warning'
                        : 'success'
                  }
                >
                  {contrast.ratio}:1 contrast
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PRESETS.map((preset) => {
                  const active = safeFgColor.toUpperCase() === preset.hex.toUpperCase()
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectColor(preset.hex)}
                      aria-pressed={active}
                      className={cn(
                        'inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary-light text-primary'
                          : 'border-line bg-bg-secondary text-ink-secondary hover:border-line-strong hover:text-ink',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.hex }}
                      />
                      {preset.label}
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <label
                  htmlFor="qr-color-picker"
                  className="sr-only"
                >
                  Pick custom QR colour
                </label>
                <input
                  id="qr-color-picker"
                  type="color"
                  value={isValidHexColor(hexDraft) ? normalizeColorInput(hexDraft) : safeFgColor}
                  onChange={(e) => handleSelectColor(e.target.value)}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-surface p-1"
                />
                <Input
                  id="qr-color-hex"
                  aria-label="Custom QR hex colour"
                  value={hexDraft}
                  onChange={(e) => handleHexInputChange(e.target.value)}
                  placeholder="#111114"
                  error={!contrast.readable}
                  className="font-mono text-xs uppercase"
                />
              </div>

              {contrast.warning ? (
                <div
                  role={contrast.readable ? 'status' : 'alert'}
                  className={cn(
                    'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed',
                    contrast.readable
                      ? 'border-warning/30 bg-[var(--color-warning-soft)] text-ink'
                      : 'border-error/30 bg-[var(--color-error-soft)] text-ink',
                  )}
                >
                  <AlertTriangle
                    className={cn(
                      'mt-0.5 h-3.5 w-3.5 shrink-0',
                      contrast.readable ? 'text-warning' : 'text-error',
                    )}
                    aria-hidden="true"
                  />
                  <span>
                    {contrast.warning}
                    {!contrast.readable ? ' Exports are paused until contrast improves.' : ''}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Toggles */}
            <div className="space-y-2.5">
              <ToggleRow
                id="qr-show-logo"
                label="Show FingerSnap mark in center"
                description="Automatically upgrades error correction to Level H so phones still scan reliably."
                checked={prefs.showLogo}
                onChange={(checked) => updatePref('showLogo', checked)}
              />
              <ToggleRow
                id="poster-show-title"
                label="Show event title on poster"
                description="Display the event name prominently above the QR code."
                checked={prefs.showTitle}
                onChange={(checked) => updatePref('showTitle', checked)}
              />
            </div>

            {/* Editable instruction text */}
            <Field
              label="Poster instruction text"
              htmlFor="poster-instruction"
              hint="Shown underneath the QR code on both live preview and A4 exports."
            >
              <Input
                id="poster-instruction"
                maxLength={80}
                value={prefs.instructionText}
                onChange={(e) => updatePref('instructionText', e.target.value)}
                placeholder="Scan to open the event album"
              />
            </Field>

            {/* Export size selector */}
            <div className="space-y-2">
              <span className="block text-sm font-medium text-ink">QR PNG export size</span>
              <div className="grid grid-cols-3 gap-2">
                {EXPORT_SIZES.map((sz) => {
                  const selected = prefs.exportSize === sz
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => updatePref('exportSize', sz)}
                      aria-pressed={selected}
                      className={cn(
                        'h-9 cursor-pointer rounded-lg border text-xs font-medium transition-colors',
                        selected
                          ? 'border-primary bg-primary-light text-primary'
                          : 'border-line bg-bg-secondary text-ink-secondary hover:border-line-strong hover:text-ink',
                      )}
                    >
                      {sz} px
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* Poster template picker & export */}
          <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div>
              <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">
                Printable A4 poster &amp; downloads
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Generated locally in your browser — no third-party QR services.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {POSTER_TEMPLATES.map((tpl) => {
                const selected = prefs.templateId === tpl.id
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      updatePref('templateId', tpl.id)
                      setActivePreview('poster')
                    }}
                    aria-pressed={selected}
                    className={cn(
                      'flex cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition-colors',
                      selected
                        ? 'border-primary bg-primary-light/60 ring-1 ring-primary/30'
                        : 'border-line bg-bg-secondary/50 hover:border-line-strong',
                    )}
                  >
                    <div
                      className={cn(
                        'mb-2.5 flex h-10 w-full items-start overflow-hidden rounded-md border',
                        tpl.swatchClass,
                      )}
                    >
                      <span className={cn('h-1.5 w-full', tpl.accentClass)} />
                    </div>
                    <span className="text-xs font-bold text-ink">{tpl.label}</span>
                    <span className="mt-0.5 text-[11px] leading-tight text-ink-secondary">
                      {tpl.description}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                onClick={handleDownloadPng}
                disabled={!contrast.readable || Boolean(exportingKind)}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {exportingKind === 'png'
                  ? 'Exporting PNG...'
                  : `Download QR PNG (${prefs.exportSize}px)`}
              </Button>

              <Button
                variant="outline"
                onClick={handleDownloadSvg}
                disabled={!contrast.readable || Boolean(exportingKind)}
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                Download QR SVG
              </Button>

              <Button
                variant="secondary"
                onClick={handleDownloadPosterPng}
                disabled={!contrast.readable || Boolean(exportingKind)}
              >
                <FileImage className="h-4 w-4" aria-hidden="true" />
                {exportingKind === 'poster' ? 'Rendering A4...' : 'Download Poster PNG (A4)'}
              </Button>

              <Button
                variant="outline"
                onClick={handlePrintPoster}
                disabled={!contrast.readable || Boolean(exportingKind)}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print / Save PDF
              </Button>
            </div>
          </section>
        </div>

        {/* Sticky preview column (Right on desktop, first on mobile) */}
        <aside className="order-1 lg:sticky lg:top-24 lg:order-2 lg:col-span-7">
          <div className="rounded-2xl border border-line bg-bg-secondary p-4 sm:p-6">
            {/* Segmented preview toggle */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Preview mode"
                className="inline-flex rounded-xl border border-line bg-surface p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePreview === 'qr'}
                  onClick={() => setActivePreview('qr')}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors',
                    activePreview === 'qr'
                      ? 'bg-primary text-white shadow-[var(--shadow-subtle)]'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  QR Code
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePreview === 'poster'}
                  onClick={() => setActivePreview('poster')}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors',
                    activePreview === 'poster'
                      ? 'bg-primary text-white shadow-[var(--shadow-subtle)]'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  A4 Poster
                </button>
              </div>

              <span className="text-xs text-ink-tertiary">
                {activePreview === 'qr'
                  ? `Level ${prefs.showLogo ? 'H' : 'M'} error correction`
                  : `${POSTER_TEMPLATES.find((t) => t.id === prefs.templateId)?.label || 'Minimal'} · 210 × 297 mm`}
              </span>
            </div>

            {/* Preview surface */}
            <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-line bg-preview-grid p-5 sm:min-h-[540px] sm:p-8">
              {activePreview === 'qr' ? (
                <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-line bg-white p-6 text-center shadow-[var(--shadow-card)] sm:p-8">
                  <div className="rounded-xl bg-white p-2">
                    <EventQRCode
                      value={shareUrl}
                      size={240}
                      fgColor={safeFgColor}
                      bgColor="#FFFFFF"
                      showLogo={prefs.showLogo}
                      includeMargin
                      svgRef={qrSvgRef}
                      className="h-auto w-full max-w-[240px] [&_svg]:h-auto [&_svg]:w-full"
                    />
                  </div>
                  <p className="mt-4 font-[var(--font-heading)] text-base font-bold text-[#111114] break-words">
                    {prefs.instructionText.trim() || 'Scan to open the event album'}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[#62626D]">
                    Point your phone camera at this code to open the event album.
                  </p>
                  <code className="mt-4 w-full truncate rounded-lg border border-[#E6E6EC] bg-[#F7F7FA] px-3 py-1.5 font-mono text-[11px] text-[#62626D]">
                    {shareUrl}
                  </code>
                </div>
              ) : (
                <div className="w-full">
                  <QRPosterPreview
                    templateId={prefs.templateId}
                    event={event}
                    shareUrl={shareUrl}
                    fgColor={safeFgColor}
                    showLogo={prefs.showLogo}
                    showTitle={prefs.showTitle}
                    instructionText={prefs.instructionText}
                    qrRef={qrSvgRef}
                  />
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

export default EventSharePage
