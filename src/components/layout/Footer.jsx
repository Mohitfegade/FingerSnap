import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BrandLogo } from '@/components/common/BrandLogo'
import { Container } from '@/components/ui/Container'
import { BRAND } from '@/constants/brand'
import { ROUTES } from '@/constants/routes'

const PRODUCT_LINKS = [
  { label: 'How it works', sectionId: 'how-it-works' },
  { label: 'Features', sectionId: 'features' },
  { label: 'Pricing', to: ROUTES.pricing },
  { label: 'Live demo', to: ROUTES.demo },
  { label: 'Create event', to: ROUTES.createEvent },
]

const USE_CASE_LINKS = [
  { label: 'Weddings', category: 'wedding' },
  { label: 'Birthdays', category: 'birthday' },
  { label: 'Hackathons', category: 'hackathon' },
  { label: 'College festivals', category: 'college-festival' },
  { label: 'Concerts', category: 'concert' },
]

const CURRENT_YEAR = new Date().getFullYear()

const RESOURCE_LINKS = [
  { label: 'FAQ', sectionId: 'faq' },
  { label: 'Dashboard', to: ROUTES.dashboard },
  { label: 'Log in', to: ROUTES.login },
  { label: 'Sign up', to: ROUTES.signup },
  { label: 'Contact', to: ROUTES.contact },
]

export function Footer() {
  const location = useLocation()
  const navigate = useNavigate()

  const jumpToSection = (event, sectionId, hashExtra = '') => {
    event.preventDefault()
    if (location.pathname !== ROUTES.home) {
      navigate(`${ROUTES.home}#${sectionId}${hashExtra}`)
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
      }, 120)
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <footer className="border-t border-line bg-bg-secondary/50">
      <Container className="py-14 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand column */}
          <div className="lg:col-span-4">
            <Link to={ROUTES.home} className="inline-flex items-center">
              <BrandLogo variant="wordmark" size={36} />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-secondary">
              {BRAND.tagline} Collect photos and videos from every guest into one shared gallery
              using a single QR code.
            </p>
            <p className="mt-4 text-xs text-ink-tertiary">
              Built for events across India and ready for international gatherings.
            </p>
          </div>

          {/* Product */}
          <div className="lg:col-span-2">
            <h3 className="font-[var(--font-heading)] text-xs font-semibold tracking-[0.08em] text-ink uppercase">
              Product
            </h3>
            <ul className="mt-4 space-y-2.5">
              {PRODUCT_LINKS.map((item) => (
                <li key={item.label}>
                  {item.to ? (
                    <Link
                      to={item.to}
                      className="text-sm text-ink-secondary transition-colors hover:text-ink"
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <a
                      href={`/#${item.sectionId}`}
                      onClick={(e) => jumpToSection(e, item.sectionId)}
                      className="text-sm text-ink-secondary transition-colors hover:text-ink"
                    >
                      {item.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Use cases */}
          <div className="lg:col-span-2">
            <h3 className="font-[var(--font-heading)] text-xs font-semibold tracking-[0.08em] text-ink uppercase">
              Use cases
            </h3>
            <ul className="mt-4 space-y-2.5">
              {USE_CASE_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    to={`/?useCase=${item.category}#use-cases`}
                    onClick={(e) => {
                      if (location.pathname === ROUTES.home) {
                        e.preventDefault()
                        navigate(`/?useCase=${item.category}#use-cases`, { replace: true })
                        document.getElementById('use-cases')?.scrollIntoView({ behavior: 'smooth' })
                      }
                    }}
                    className="text-sm text-ink-secondary transition-colors hover:text-ink"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources */}
          <div className="lg:col-span-2">
            <h3 className="font-[var(--font-heading)] text-xs font-semibold tracking-[0.08em] text-ink uppercase">
              Resources
            </h3>
            <ul className="mt-4 space-y-2.5">
              {RESOURCE_LINKS.map((item) => (
                <li key={item.label}>
                  {item.to ? (
                    <Link
                      to={item.to}
                      className="text-sm text-ink-secondary transition-colors hover:text-ink"
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <a
                      href={`/#${item.sectionId}`}
                      onClick={(e) => jumpToSection(e, item.sectionId)}
                      className="text-sm text-ink-secondary transition-colors hover:text-ink"
                    >
                      {item.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div className="lg:col-span-2">
            <h3 className="font-[var(--font-heading)] text-xs font-semibold tracking-[0.08em] text-ink uppercase">
              Legal
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link
                  to={ROUTES.privacy}
                  className="text-sm text-ink-secondary transition-colors hover:text-ink"
                >
                  Privacy
                </Link>
              </li>
              <li>
                <Link
                  to={ROUTES.terms}
                  className="text-sm text-ink-secondary transition-colors hover:text-ink"
                >
                  Terms
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-xs text-ink-tertiary sm:flex-row sm:items-center sm:justify-between">
          <p>© {CURRENT_YEAR} FingerSnap. All rights reserved.</p>
          <p>Demo gallery runs locally; live events, accounts, and cloud uploads run on Supabase.</p>
        </div>
      </Container>
    </footer>
  )
}
