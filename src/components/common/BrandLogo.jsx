import { cn } from '@/lib/cn'

export const BRAND_LOGO_SRC = '/favicon/android-chrome-512x512.png'

const VARIANT_DEFAULTS = {
  icon: { size: 32, showWordmark: false, wordmarkClass: '' },
  wordmark: { size: 38, showWordmark: true, wordmarkClass: 'text-[1.0625rem]' },
  compact: { size: 34, showWordmark: true, wordmarkClass: 'text-[1rem]' },
  full: { size: 48, showWordmark: true, wordmarkClass: 'text-[1.25rem]' },
}

/**
 * Official FingerSnap logo mark rendered directly from `/favicon/android-chrome-512x512.png`.
 * Preserves original artwork, aspect ratio (`object-contain`), and zero borders, shadows,
 * gradients, or filters across both light and dark surfaces.
 */
export function LogoMark({ size = 38, alt = '', className }) {
  return (
    <img
      src={BRAND_LOGO_SRC}
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      aria-hidden={alt === '' ? true : undefined}
      className={cn('shrink-0 rounded-[22%] object-contain select-none', className)}
    />
  )
}

/**
 * Reusable FingerSnap branding component supporting:
 * - `variant="icon"` — icon only
 * - `variant="wordmark"` — icon + FingerSnap wordmark (default)
 * - `variant="compact"` — compact sidebar / drawer / header lockup
 * - `variant="full"` — full-size branding lockup (e.g. authentication pages)
 */
export function BrandLogo({
  size,
  variant = 'wordmark',
  iconOnly,
  alt = 'FingerSnap',
  className,
  markClassName,
  wordmarkClassName,
}) {
  const preset = VARIANT_DEFAULTS[variant] || VARIANT_DEFAULTS.wordmark
  const resolvedSize = size ?? preset.size
  const showWordmark = typeof iconOnly === 'boolean' ? !iconOnly : preset.showWordmark

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <LogoMark
        size={resolvedSize}
        alt={showWordmark ? '' : alt}
        className={markClassName}
      />
      {showWordmark ? (
        <span
          className={cn(
            'font-[var(--font-heading)] font-extrabold tracking-[-0.03em] text-ink',
            preset.wordmarkClass,
            wordmarkClassName,
          )}
        >
          FingerSnap
        </span>
      ) : null}
    </span>
  )
}
