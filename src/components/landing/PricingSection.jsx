import { Link } from 'react-router-dom'
import { Check, Info } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { formatInr, PRICING_PLANS } from '@/constants/pricing'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/cn'

export function PricingSection({ standalone = false }) {
  const HeadingTag = standalone ? 'h1' : 'h2'

  return (
    <section
      id="pricing"
      className={cn(
        'scroll-mt-20 border-b border-line bg-bg-secondary/45 py-20 sm:py-24',
        standalone && 'border-b-0 bg-bg pt-12 pb-24 sm:pt-16',
      )}
    >
      <Container>
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.08em] text-primary uppercase">
            Pricing
          </p>
          <HeadingTag className="mt-3 font-[var(--font-heading)] text-[clamp(1.85rem,3.4vw,2.65rem)] font-bold leading-[1.12] tracking-[-0.03em] text-ink">
            Simple pay-per-event plans in Indian Rupees.
          </HeadingTag>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            Guests always join and upload for free. Organisers pick the storage and capacity that
            fits their event.
          </p>
        </div>

        {/* Transparent experimental launch notice */}
        <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-ink-secondary sm:items-center sm:text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary sm:mt-0" aria-hidden="true" />
          <span>
            These are proposed launch plans for initial rollout. Online payments are not enabled
            yet — selecting a plan starts a private organiser event draft.
          </span>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PRICING_PLANS.map((plan) => (
            <article
              key={plan.id}
              className={cn(
                'flex flex-col rounded-2xl border bg-surface p-6 transition-colors',
                plan.highlighted
                  ? 'border-primary ring-1 ring-primary/20'
                  : 'border-line hover:border-line-strong',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-[var(--font-heading)] text-base font-bold uppercase tracking-[0.04em] text-ink">
                  {plan.name}
                </h3>
                {plan.badge ? <Badge variant="primary">{plan.badge}</Badge> : null}
              </div>

              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="font-[var(--font-heading)] text-3xl font-extrabold tracking-[-0.03em] text-ink">
                  {formatInr(plan.priceInr)}
                </span>
                <span className="text-sm text-ink-secondary">{plan.periodLabel}</span>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-ink-secondary sm:min-h-[4.35rem]">
                {plan.summary}
              </p>

              <Link to={`${ROUTES.createEvent}?plan=${plan.id}`} className="mt-6 block">
                <Button
                  variant={plan.highlighted ? 'primary' : 'outline'}
                  className="w-full"
                >
                  {plan.ctaLabel}
                </Button>
              </Link>

              <ul className="mt-6 space-y-2.5 border-t border-line pt-5">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-sm text-ink-secondary">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <p className="mt-8 text-xs leading-relaxed text-ink-tertiary">
          Future recurring subscriptions for wedding photographers and event agencies are on the
          product roadmap. Prices and quotas remain configurable from a single pricing file before
          launch.
        </p>
      </Container>
    </section>
  )
}
