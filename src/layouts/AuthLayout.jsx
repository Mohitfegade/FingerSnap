import { Link } from 'react-router-dom'
import { QrCode } from 'lucide-react'
import { BrandLogo } from '@/components/common/BrandLogo'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { IMAGES } from '@/data/mediaAssets'
import { ROUTES } from '@/constants/routes'

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  image = IMAGES.sunsetCover,
  imageAlt = 'Friends gathered around wooden tables on a golden hour rooftop terrace',
}) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-bg text-ink lg:grid-cols-12">
      {/* Left column: logo + auth form */}
      <div className="flex flex-col justify-between px-5 py-6 sm:px-8 lg:col-span-6 lg:px-12 lg:py-8 xl:col-span-5">
        <div className="flex items-center justify-between gap-4">
          <Link
            to={ROUTES.home}
            aria-label="FingerSnap home"
            className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <BrandLogo variant="full" size={46} wordmarkClassName="text-[1.2rem]" />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to={ROUTES.demo}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
            >
              Live demo
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <main className="mx-auto w-full max-w-[420px] py-10 lg:py-12">
          <div>
            <h1 className="font-[var(--font-heading)] text-[clamp(1.75rem,3vw,2.15rem)] font-extrabold leading-[1.12] tracking-[-0.03em] text-ink">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary sm:text-[0.9375rem]">
                {subtitle}
              </p>
            ) : null}
          </div>

          <div className="mt-7">{children}</div>

          {footer ? <div className="mt-7 text-center text-sm text-ink-secondary">{footer}</div> : null}
        </main>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-tertiary">
          <span>Guests never need an account to upload.</span>
          <div className="flex items-center gap-4">
            <Link to={ROUTES.privacy} className="hover:text-ink">
              Privacy
            </Link>
            <Link to={ROUTES.terms} className="hover:text-ink">
              Terms
            </Link>
          </div>
        </div>
      </div>

      {/* Right column: editorial photography panel (desktop only) */}
      <aside className="relative hidden overflow-hidden bg-[#101014] lg:sticky lg:top-0 lg:col-span-6 lg:block lg:h-screen xl:col-span-7">
        <img
          src={image}
          alt={imageAlt}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
          loading="eager"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101014]/90 via-[#101014]/30 to-[#101014]/25"
        />

        <div className="relative z-10 flex h-full flex-col justify-end p-10 xl:p-14">
          <div className="max-w-md space-y-5">
            <div className="inline-flex items-center gap-2.5 rounded-xl border border-white/15 bg-black/45 px-3.5 py-2.5 backdrop-blur-md">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#6C47FF] text-white">
                <QrCode className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="text-xs leading-snug text-white">
                <p className="font-semibold">One QR code per event</p>
                <p className="text-white/75">Every guest uploads from their mobile browser</p>
              </div>
            </div>

            <p className="font-[var(--font-heading)] text-[clamp(1.65rem,2.4vw,2.25rem)] font-bold leading-[1.18] tracking-[-0.025em] text-white">
              One event. Every perspective — gathered cleanly in one album.
            </p>
          </div>
        </div>
      </aside>
    </div>
  )
}
