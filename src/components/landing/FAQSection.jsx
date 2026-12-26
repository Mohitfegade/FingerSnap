import { Link } from 'react-router-dom'
import { FAQAccordion } from '@/components/common/FAQAccordion'
import { Container } from '@/components/ui/Container'
import { FAQ_ITEMS } from '@/data/faqs'
import { ROUTES } from '@/constants/routes'

export function FAQSection() {
  return (
    <section id="faq" className="scroll-mt-20 bg-bg py-20 sm:py-24">
      <Container>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold tracking-[0.08em] text-primary uppercase">FAQ</p>
            <h2 className="mt-3 font-[var(--font-heading)] text-[clamp(1.85rem,3vw,2.35rem)] font-bold leading-[1.15] tracking-[-0.03em] text-ink">
              Straight answers before you launch an album.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary sm:text-[0.9375rem]">
              Everything below reflects our current demo build and planned launch capabilities
              honestly.
            </p>
            <Link
              to={ROUTES.contact}
              className="mt-5 inline-block text-sm font-semibold text-primary hover:text-primary-hover"
            >
              Read contact & feedback notes
            </Link>
          </div>

          <div className="lg:col-span-8">
            <FAQAccordion items={FAQ_ITEMS} defaultOpenId={FAQ_ITEMS[0].id} />
          </div>
        </div>
      </Container>
    </section>
  )
}
