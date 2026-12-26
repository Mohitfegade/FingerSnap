import { cn } from '@/lib/cn'

const VARIANT_CLASSES = {
  neutral: 'bg-surface-muted text-ink-secondary border-line',
  primary: 'bg-primary-light text-primary border-primary/15',
  success: 'bg-[var(--color-success-soft)] text-success border-success/20',
  warning: 'bg-[var(--color-warning-soft)] text-warning border-warning/20',
  error: 'bg-[var(--color-error-soft)] text-error border-error/20',
  like: 'bg-[var(--color-like-soft)] text-like border-like/20',
  overlay: 'bg-black/55 text-white border-white/15 backdrop-blur-sm',
}

export function Badge({ className, variant = 'neutral', children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral,
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}
