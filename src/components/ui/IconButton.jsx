import { forwardRef } from 'react'
import { cn } from '@/lib/cn'

const VARIANT_CLASSES = {
  ghost: 'bg-transparent text-ink-secondary hover:bg-surface-muted hover:text-ink',
  outline:
    'border border-line bg-surface text-ink-secondary hover:border-line-strong hover:bg-bg-secondary hover:text-ink',
  soft: 'bg-surface-muted text-ink hover:bg-line',
  overlay:
    'bg-black/45 text-white backdrop-blur-md hover:bg-black/65 border border-white/15',
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-lg',
  lg: 'h-11 w-11 rounded-xl',
}

export const IconButton = forwardRef(function IconButton(
  { className, variant = 'ghost', size = 'md', type = 'button', label, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.95] disabled:pointer-events-none disabled:opacity-50',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.ghost,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
})
