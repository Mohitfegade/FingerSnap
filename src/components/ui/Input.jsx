import { forwardRef } from 'react'
import { cn } from '@/lib/cn'

const FIELD_BASE =
  'w-full rounded-lg border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-tertiary transition-[border-color,box-shadow,background-color] duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-ring)] disabled:cursor-not-allowed disabled:opacity-60'

export const Input = forwardRef(function Input({ className, error, ...props }, ref) {
  return (
    <input
      ref={ref}
      aria-invalid={error ? 'true' : undefined}
      className={cn(FIELD_BASE, 'h-10', error && 'border-error focus:border-error', className)}
      {...props}
    />
  )
})

export const Textarea = forwardRef(function Textarea({ className, error, rows = 3, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={error ? 'true' : undefined}
      className={cn(
        FIELD_BASE,
        'py-2.5 leading-relaxed resize-y',
        error && 'border-error focus:border-error',
        className,
      )}
      {...props}
    />
  )
})

export const Select = forwardRef(function Select({ className, error, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      aria-invalid={error ? 'true' : undefined}
      className={cn(FIELD_BASE, 'h-10 pr-8', error && 'border-error focus:border-error', className)}
      {...props}
    >
      {children}
    </select>
  )
})

export function Field({ label, htmlFor, hint, error, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-tertiary">{hint}</p>
      ) : null}
    </div>
  )
}
