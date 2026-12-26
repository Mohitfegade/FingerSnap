import { Link } from 'react-router-dom'
import { CalendarOff, CloudOff, RefreshCw, Sparkles, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/cn'

const PRIMARY_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:bg-primary-hover active:scale-[0.985]'

const OUTLINE_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]'

const VARIANT_CONTENT = {
  unavailable: {
    icon: CalendarOff,
    iconWrapClass: 'border-line bg-surface-muted text-ink-secondary',
    heading: "This event isn't available right now.",
    description: 'Check the link or contact your event organiser.',
    role: 'status',
  },
  offline: {
    icon: WifiOff,
    iconWrapClass: 'border-warning/25 bg-[var(--color-warning-soft)] text-warning',
    heading: 'Connection interrupted',
    description: 'You appear to be offline. Reconnect to the internet and try again.',
    role: 'alert',
  },
  network: {
    icon: CloudOff,
    iconWrapClass: 'border-warning/25 bg-[var(--color-warning-soft)] text-warning',
    heading: 'Connection interrupted',
    description: "We couldn't reach this event gallery right now. Please try again in a moment.",
    role: 'alert',
  },
  config: {
    icon: Sparkles,
    iconWrapClass: 'border-primary/20 bg-primary-light text-primary',
    heading: 'Event gallery unavailable',
    description:
      'This gallery is temporarily unavailable while the service is being updated. Please check back shortly.',
    role: 'status',
  },
}

export function EventUnavailableState({ variant = 'unavailable', onRetry }) {
  const safeVariant = Object.prototype.hasOwnProperty.call(VARIANT_CONTENT, variant)
    ? variant
    : 'unavailable'
  const config = VARIANT_CONTENT[safeVariant]
  const Icon = config.icon
  const showRetry = (safeVariant === 'offline' || safeVariant === 'network') && typeof onRetry === 'function'

  return (
    <Container className="flex flex-1 items-center justify-center py-16 sm:py-24">
      <div
        role={config.role}
        aria-live="polite"
        className="mx-auto flex w-full max-w-md flex-col items-center rounded-2xl border border-line bg-surface px-6 py-12 text-center shadow-[var(--shadow-subtle)] sm:px-8 sm:py-14"
      >
        <span
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-2xl border',
            config.iconWrapClass,
          )}
        >
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>

        <h1 className="mt-6 font-[var(--font-heading)] text-[clamp(1.375rem,3vw,1.75rem)] font-extrabold leading-tight tracking-[-0.025em] text-ink">
          {config.heading}
        </h1>

        <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-ink-secondary sm:text-[0.9375rem]">
          {config.description}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {showRetry ? (
            <Button onClick={onRetry}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          ) : null}

          <Link
            to={ROUTES.home}
            className={showRetry ? OUTLINE_LINK_CLASS : PRIMARY_LINK_CLASS}
          >
            Back to FingerSnap
          </Link>
        </div>
      </div>
    </Container>
  )
}
