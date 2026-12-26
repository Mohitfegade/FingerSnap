import { useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'
import { cn } from '@/lib/cn'

export function Drawer({
  open,
  onClose,
  title,
  ariaLabel = 'Navigation menu',
  side = 'right',
  children,
  className,
}) {
  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  const initialX = side === 'left' ? '-100%' : '100%'

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-[75] flex"
          role="dialog"
          aria-modal="true"
          aria-label={typeof title === 'string' ? title : ariaLabel}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ x: initialX }}
            animate={{ x: 0 }}
            exit={{ x: initialX }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              'relative z-10 flex h-full w-full max-w-[320px] flex-col border-line bg-surface shadow-[var(--shadow-overlay)]',
              side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r',
              className,
            )}
          >
            <div className="flex h-[var(--nav-height)] items-center justify-between border-b border-line px-4 sm:px-5">
              {title ? (
                <div className="font-[var(--font-heading)] text-base font-bold text-ink">
                  {title}
                </div>
              ) : (
                <span />
              )}
              <IconButton label="Close menu" variant="ghost" size="sm" onClick={onClose}>
                <X className="h-5 w-5" aria-hidden="true" />
              </IconButton>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">{children}</div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  )
}
