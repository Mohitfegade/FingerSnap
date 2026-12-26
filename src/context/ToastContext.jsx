import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { ToastContext } from '@/context/toastContextObject'
import { cn } from '@/lib/cn'

const VARIANT_STYLES = {
  success: {
    icon: CheckCircle2,
    iconClass: 'text-success',
  },
  error: {
    icon: AlertCircle,
    iconClass: 'text-error',
  },
  warning: {
    icon: AlertCircle,
    iconClass: 'text-warning',
  },
  info: {
    icon: Info,
    iconClass: 'text-primary',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timersRef = useRef(new Map())

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const addToast = useCallback(
    ({ title, description, variant = 'info', duration = 3400 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-2), { id, title, description, variant }])
      if (duration > 0) {
        const timer = window.setTimeout(() => dismissToast(id), duration)
        timersRef.current.set(id, timer)
      }
      return id
    },
    [dismissToast],
  )

  const value = useMemo(() => ({ addToast, dismissToast }), [addToast, dismissToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed top-[calc(var(--nav-height,4rem)+0.75rem)] right-4 z-[85] flex w-[calc(100vw-2rem)] max-w-xs flex-col gap-2 sm:right-6 sm:max-w-sm"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const meta = VARIANT_STYLES[toast.variant] || VARIANT_STYLES.info
            const Icon = meta.icon
            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: -10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                role="status"
                className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-surface-elevated p-3.5 shadow-[var(--shadow-card)]"
              >
                <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', meta.iconClass)} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{toast.title}</p>
                  {toast.description ? (
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                      {toast.description}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="cursor-pointer rounded-md p-1 text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}
