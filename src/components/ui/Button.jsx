import { forwardRef } from 'react'
import { cn } from '@/lib/cn'

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-white hover:bg-primary-hover active:scale-[0.985] shadow-[var(--shadow-subtle)] disabled:opacity-55',
  secondary:
    'bg-surface-muted text-ink hover:bg-line active:scale-[0.985] border border-transparent disabled:opacity-55',
  outline:
    'bg-surface text-ink border border-line hover:bg-bg-secondary hover:border-line-strong active:scale-[0.985] disabled:opacity-55',
  ghost:
    'bg-transparent text-ink-secondary hover:text-ink hover:bg-surface-muted active:scale-[0.985] disabled:opacity-55',
  danger:
    'bg-error text-white hover:opacity-90 active:scale-[0.985] disabled:opacity-55',
  light:
    'bg-white text-[#111114] hover:bg-[#F2F2F7] active:scale-[0.985] shadow-[var(--shadow-subtle)] disabled:opacity-55',
  'outline-light':
    'bg-white/10 text-white border border-white/25 hover:bg-white/18 active:scale-[0.985] backdrop-blur-sm disabled:opacity-55',
}

const SIZE_CLASSES = {
  sm: 'h-9 px-3.5 text-sm gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-12 px-6 text-[0.9375rem] gap-2 rounded-xl',
}

export const Button = forwardRef(function Button(
  { className, variant = 'primary', size = 'md', type = 'button', children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center font-medium whitespace-nowrap transition-[background-color,color,border-color,transform,opacity] duration-150 select-none disabled:pointer-events-none',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
})
