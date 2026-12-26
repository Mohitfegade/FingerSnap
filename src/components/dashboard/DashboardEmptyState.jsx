import { Link } from 'react-router-dom'
import { ArrowUpRight, Plus } from 'lucide-react'
import { ROUTES } from '@/constants/routes'
import { IMAGES } from '@/data/mediaAssets'

const PREVIEW_PHOTOS = [
  {
    src: IMAGES.weddingHaldi1,
    alt: 'Guests celebrating a wedding haldi ceremony with marigold petals',
  },
  {
    src: IMAGES.sunsetCover,
    alt: 'Friends gathered on a warm lit rooftop terrace at golden hour',
  },
  {
    src: IMAGES.collegeFest1,
    alt: 'Students celebrating together beneath campus string lights',
  },
]

export function DashboardEmptyState() {
  return (
    <section
      aria-label="Create your first event"
      className="overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-10 lg:p-12"
    >
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(300px,430px)] lg:gap-12">
        <div className="max-w-lg">
          <h2 className="font-[var(--font-heading)] text-[clamp(1.5rem,2.6vw,2rem)] font-extrabold leading-[1.15] tracking-[-0.03em] text-ink">
            Your first event starts here.
          </h2>
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-secondary">
            Create an event and get ready to collect every perspective in one shared album.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
            <Link
              to={ROUTES.createEvent}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.985]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create your first event
            </Link>
            <Link
              to={ROUTES.demo}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,border-color,transform] duration-150 hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]"
            >
              Explore demo gallery
              <ArrowUpRight className="h-4 w-4 text-ink-tertiary" aria-hidden="true" />
            </Link>
          </div>

          <p className="mt-5 text-xs text-ink-tertiary">
            Drafts stay private to your account until you publish and share your link or QR code.
          </p>
        </div>

        {/* Composed 3-photo preview strip */}
        <div className="grid grid-cols-3 items-center gap-2.5 sm:gap-3.5" aria-hidden="true">
          {PREVIEW_PHOTOS.map((photo, index) => (
            <div
              key={photo.alt}
              className={
                index === 1
                  ? 'overflow-hidden rounded-xl border border-line bg-surface-muted shadow-[var(--shadow-card)] lg:-translate-y-2'
                  : 'overflow-hidden rounded-xl border border-line bg-surface-muted shadow-[var(--shadow-subtle)] lg:translate-y-2'
              }
            >
              <img
                src={photo.src}
                alt=""
                loading="lazy"
                className="aspect-[3/4] w-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
