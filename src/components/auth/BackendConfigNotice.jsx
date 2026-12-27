import { AlertCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '@/constants/routes'
import { getBackendStatus } from '@/services/supabaseClient'
import { cn } from '@/lib/cn'

export function BackendConfigNotice({ className, compact = false }) {
  const status = getBackendStatus()
  if (status.configured) return null

  return (
    <div
      role="status"
      className={cn(
        'rounded-xl border border-warning/35 bg-[var(--color-warning-soft)] p-4 text-left text-xs leading-relaxed text-ink sm:text-[0.8125rem]',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <div className="space-y-1.5">
          <p className="font-semibold text-ink">
            {import.meta.env.DEV
              ? 'Supabase environment not configured'
              : 'Account services temporarily unavailable'}
          </p>
          <p className="text-ink-secondary">
            {import.meta.env.DEV ? (
              <>
                Authentication and cloud drafts require{' '}
                <code className="rounded bg-surface/80 px-1 py-0.5 font-mono text-[11px] text-ink">
                  VITE_SUPABASE_URL
                </code>{' '}
                and{' '}
                <code className="rounded bg-surface/80 px-1 py-0.5 font-mono text-[11px] text-ink">
                  VITE_SUPABASE_PUBLISHABLE_KEY
                </code>{' '}
                in{' '}
                <code className="rounded bg-surface/80 px-1 py-0.5 font-mono text-[11px] text-ink">
                  .env.local
                </code>
                . See <span className="font-medium text-ink">SUPABASE_SETUP.md</span> for exact
                setup steps.
              </>
            ) : (
              'Sign-in and cloud event management are temporarily unavailable. Please check back shortly.'
            )}
          </p>
          {!compact ? (
            <p className="text-ink-secondary">
              The landing page and{' '}
              <Link to={ROUTES.demo} className="font-medium text-primary underline underline-offset-2">
                Sunset Sessions live demo
              </Link>{' '}
              continue working independently without backend credentials.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
