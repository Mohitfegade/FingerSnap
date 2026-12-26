import { Link, Outlet } from 'react-router-dom'
import { BrandLogo } from '@/components/common/BrandLogo'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Container } from '@/components/ui/Container'
import { ROUTES } from '@/constants/routes'

export function PublicEventLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <a
        href="#public-event-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to event
      </a>

      <header className="sticky top-0 z-30 border-b border-line/80 bg-bg/90 backdrop-blur-md">
        <Container className="flex h-14 items-center justify-between gap-4 sm:h-16">
          <Link
            to={ROUTES.home}
            aria-label="FingerSnap home"
            className="inline-flex shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <BrandLogo
              variant="wordmark"
              size={38}
              markClassName="h-[34px] w-[34px] sm:h-[38px] sm:w-[38px]"
              wordmarkClassName="text-[1rem] sm:text-[1.0625rem]"
            />
          </Link>

          <ThemeToggle />
        </Container>
      </header>

      <main id="public-event-content" className="flex flex-1 flex-col">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-bg">
        <Container className="flex items-center justify-center py-6 text-center sm:py-7">
          <p className="text-xs leading-relaxed text-ink-tertiary">
            Powered by{' '}
            <Link
              to={ROUTES.home}
              className="font-medium text-ink-secondary underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              FingerSnap
            </Link>
            <span aria-hidden="true" className="mx-1.5">
              ·
            </span>
            One event. Every perspective.
          </p>
        </Container>
      </footer>
    </div>
  )
}

export default PublicEventLayout
