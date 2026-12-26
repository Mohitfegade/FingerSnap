import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { USE_CASES } from '@/data/useCases'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/cn'

export function UseCasesSection() {
  const [searchParams, setSearchParams] = useSearchParams()
  const paramCategory = searchParams.get('useCase')
  const matchedParam = USE_CASES.find((item) => item.id === paramCategory)?.id
  const [localActiveId, setLocalActiveId] = useState(USE_CASES[0].id)
  const activeId = matchedParam || localActiveId

  const activeCase = USE_CASES.find((item) => item.id === activeId) || USE_CASES[0]

  const handleSelect = (id) => {
    setLocalActiveId(id)
    const next = new URLSearchParams(searchParams)
    next.set('useCase', id)
    setSearchParams(next, { replace: true })
  }

  return (
    <section id="use-cases" className="scroll-mt-20 border-b border-line bg-bg py-20 sm:py-24">
      <Container>
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.08em] text-primary uppercase">
            Use cases
          </p>
          <h2 className="mt-3 font-[var(--font-heading)] text-[clamp(1.85rem,3.4vw,2.65rem)] font-bold leading-[1.12] tracking-[-0.03em] text-ink">
            One gallery engine. Every kind of gathering.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            From intimate haldi ceremonies to campus hackathons, every event runs on the same
            fast QR gallery workflow.
          </p>
        </div>

        {/* Category pills */}
        <div
          role="tablist"
          aria-label="Event use cases"
          className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-2"
        >
          {USE_CASES.map((item) => {
            const selected = item.id === activeCase.id
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => handleSelect(item.id)}
                className={cn(
                  'shrink-0 cursor-pointer rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap transition-[background-color,color,border-color] duration-150',
                  selected
                    ? 'border-ink bg-ink text-bg'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        {/* Interactive showcase panel */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-bg-secondary">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeCase.id}
              role="tabpanel"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12"
            >
              <div className="relative overflow-hidden lg:col-span-7">
                <img
                  src={activeCase.image}
                  alt={activeCase.alt}
                  className="aspect-[16/10] h-full w-full object-cover object-center lg:aspect-[16/11]"
                />
              </div>

              <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-5 lg:p-10">
                <span className="text-xs font-semibold tracking-[0.06em] text-primary uppercase">
                  {activeCase.label}
                </span>
                <h3 className="mt-3 font-[var(--font-heading)] text-2xl font-bold leading-snug tracking-[-0.025em] text-ink">
                  {activeCase.headline}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary sm:text-[0.9375rem]">
                  {activeCase.description}
                </p>

                <div className="mt-5 rounded-xl border border-line bg-surface p-4">
                  <p className="text-[11px] font-semibold tracking-[0.05em] text-ink-tertiary uppercase">
                    Example setup
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink">{activeCase.example}</p>
                </div>

                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                  <Link to={`${ROUTES.createEvent}?category=${activeCase.id}`}>
                    <Button className="w-full sm:w-auto">
                      {activeCase.ctaLabel}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to={ROUTES.demo}>
                    <Button variant="outline" className="w-full sm:w-auto">
                      Explore demo
                    </Button>
                  </Link>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </Container>
    </section>
  )
}
