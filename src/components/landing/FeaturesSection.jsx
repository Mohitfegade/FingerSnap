import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, CheckCircle2, Clock3, Heart, ImagePlus, Play } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Badge } from '@/components/ui/Badge'
import { Container } from '@/components/ui/Container'
import { CORE_FEATURES, UPCOMING_FEATURES } from '@/data/features'
import { IMAGES } from '@/data/mediaAssets'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/cn'

function FeatureVisual({ type }) {
  const demoUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://fingersnap.app/demo'
    return `${window.location.origin}${ROUTES.demo}`
  }, [])

  if (type === 'qr') {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-line bg-bg-secondary p-6 sm:p-8">
        <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-2">
          <div className="flex flex-col items-center rounded-xl border border-line bg-surface p-5 text-center shadow-[var(--shadow-subtle)]">
            <div className="rounded-lg border border-line bg-white p-2.5">
              <QRCodeSVG value={demoUrl} size={112} level="M" fgColor="#111114" bgColor="#FFFFFF" />
            </div>
            <p className="mt-3 font-[var(--font-heading)] text-sm font-bold text-ink">
              Sunset Sessions
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary">Scan to add photos</p>
          </div>
          <div className="overflow-hidden rounded-xl">
            <img
              src={IMAGES.sunsetCover}
              alt="Guests enjoying an outdoor sunset terrace event"
              className="aspect-[4/3] w-full rounded-xl object-cover"
              loading="lazy"
            />
            <p className="mt-2.5 text-xs text-ink-secondary">
              Print for tables, standees, or screen transitions between sets.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (type === 'upload-flow') {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-line bg-bg-secondary p-6 sm:p-8">
        <div className="mx-auto max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-subtle)]">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <p className="font-[var(--font-heading)] text-sm font-bold text-ink">Quick upload</p>
              <p className="text-xs text-ink-secondary">No sign-up required</p>
            </div>
            <Badge variant="primary">Guest</Badge>
          </div>
          <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-bg-secondary px-4 py-6 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-primary-light text-primary">
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-2.5 text-sm font-medium text-ink">Choose photos or videos</p>
            <p className="mt-0.5 text-xs text-ink-tertiary">Cloud uploads on live albums · local in demo</p>
          </div>
          <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-line bg-bg-secondary px-3 py-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span className="text-xs text-ink-secondary">
              Display name optional — start uploading in seconds
            </span>
          </div>
        </div>
      </div>
    )
  }

  if (type === 'collage') {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-line bg-bg-secondary p-4 sm:p-5">
        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-7 overflow-hidden rounded-xl">
            <img
              src={IMAGES.weddingSangeet}
              alt="Couple dancing under courtyard lights surrounded by sparklers"
              className="aspect-[4/3] h-full w-full object-cover"
              loading="lazy"
            />
          </div>
          <div className="col-span-5 flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-xl">
              <img
                src={IMAGES.rooftopCheers2}
                alt="Sample video preview thumbnail of rooftop toast"
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#111114] shadow-sm">
                  <Play className="h-3.5 w-3.5 fill-current pl-0.5" aria-hidden="true" />
                </span>
              </span>
              <span className="absolute right-2 bottom-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                0:10
              </span>
            </div>
            <img
              src={IMAGES.travelRoadtrip1}
              alt="Friends smiling at a misty mountain viewpoint"
              className="aspect-[4/3] w-full rounded-xl object-cover"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    )
  }

  if (type === 'moderation') {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-line bg-bg-secondary p-6 sm:p-8">
        <div className="mx-auto max-w-sm space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-subtle)]">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <p className="font-[var(--font-heading)] text-sm font-bold text-ink">
                Submission review
              </p>
              <p className="text-xs text-ink-secondary">Approve or reject before showing</p>
            </div>
            <Badge variant="primary">Organiser</Badge>
          </div>
          {[
            { src: IMAGES.rooftopAcoustic, alt: 'Guitarist at sunset', label: 'Awaiting review', approved: false },
            { src: IMAGES.weddingHaldi1, alt: 'Marigold petals thrown', label: 'Approved', approved: true },
          ].map((row) => (
            <div
              key={row.alt}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-bg-secondary p-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={row.src}
                  alt={row.alt}
                  className="h-11 w-11 shrink-0 rounded-lg object-cover"
                  loading="lazy"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">Guest upload</p>
                  <p className="truncate text-[11px] text-ink-secondary">{row.label}</p>
                </div>
              </div>
              <Badge variant={row.approved ? 'success' : 'warning'} className="shrink-0">
                {row.approved ? 'Live' : 'Pending'}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-bg-secondary p-5 sm:p-6">
      <div className="grid grid-cols-2 gap-3">
        {[
          { src: IMAGES.rooftopAcoustic, alt: 'Guitarist at sunset', likes: 47, active: true },
          { src: IMAGES.weddingHaldi1, alt: 'Marigold petals thrown', likes: 58, active: false },
        ].map((card) => (
          <div key={card.alt} className="overflow-hidden rounded-xl border border-line bg-surface">
            <img
              src={card.src}
              alt={card.alt}
              className="aspect-[3/4] w-full object-cover"
              loading="lazy"
            />
            <div className="flex items-center justify-between px-3 py-2">
              <span className="truncate text-xs font-medium text-ink">Guest shot</span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary">
                <Heart
                  className={cn(
                    'h-3.5 w-3.5',
                    card.active ? 'fill-like text-like' : 'text-ink-tertiary',
                  )}
                  aria-hidden="true"
                />
                {card.likes}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="scroll-mt-20 border-b border-line bg-bg-secondary/45 py-20 sm:py-24"
    >
      <Container>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.08em] text-primary uppercase">
              Product capabilities
            </p>
            <h2 className="mt-3 font-[var(--font-heading)] text-[clamp(1.85rem,3.4vw,2.65rem)] font-bold leading-[1.12] tracking-[-0.03em] text-ink">
              Focused on photography, speed, and calm discovery.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink-secondary">
              No social feeds, chat threads, or follower counts. Everything below clearly separates
              live capabilities from features not yet available.
            </p>
          </div>
          <Link
            to={ROUTES.demo}
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
          >
            Try the interactive demo
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Alternating showcase rows for core demo features */}
        <div className="mt-14 space-y-14 lg:space-y-20">
          {CORE_FEATURES.map((feature, index) => {
            const Icon = feature.icon
            const reversed = index % 2 === 1
            return (
              <motion.div
                key={feature.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.22 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12"
              >
                <div className={cn('lg:col-span-5', reversed && 'lg:order-2')}>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-primary">
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      {feature.statusLabel}
                    </Badge>
                  </div>
                  <h3 className="mt-5 font-[var(--font-heading)] text-2xl font-bold tracking-[-0.025em] text-ink sm:text-[1.75rem]">
                    {feature.title}
                  </h3>
                  <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-secondary sm:text-base">
                    {feature.description}
                  </p>
                </div>

                <div className={cn('lg:col-span-7', reversed && 'lg:order-1')}>
                  <FeatureVisual type={feature.visual} />
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* Not-yet-built organiser & gallery features — honestly labeled */}
        <div className="mt-20 border-t border-line pt-14">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-[var(--font-heading)] text-xl font-bold text-ink">
                Still in development
              </h3>
              <p className="mt-1 text-sm text-ink-secondary">
                Planned additions beyond today&apos;s live event albums, QR sharing, guest uploads,
                and moderation.
              </p>
            </div>
            <Badge variant="neutral" className="w-fit">
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              Not yet available
            </Badge>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5">
            {UPCOMING_FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <article
                  key={feature.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 transition-colors hover:border-line-strong"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-ink">
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-ink-tertiary">
                        {feature.statusLabel}
                      </span>
                    </div>
                    <h4 className="mt-4 font-[var(--font-heading)] text-lg font-bold text-ink">
                      {feature.title}
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                      {feature.description}
                    </p>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </Container>
    </section>
  )
}
