import { useMemo } from 'react'
import { motion } from 'motion/react'
import { Heart, Lock, Upload } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Container } from '@/components/ui/Container'
import { IMAGES } from '@/data/mediaAssets'
import { ROUTES } from '@/constants/routes'

function StepPreviewCreate() {
  return (
    <div className="bg-preview-grid flex h-56 flex-col justify-center rounded-xl border border-line bg-bg-secondary p-4">
      <div className="mx-auto w-full max-w-[260px] rounded-xl border border-line bg-surface p-3.5 shadow-[var(--shadow-subtle)]">
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <span className="text-xs font-semibold text-ink">New event album</span>
          <span className="rounded-full bg-primary-light px-2 py-0.5 text-[10px] font-medium text-primary">
            Draft
          </span>
        </div>
        <div className="mt-3 space-y-2">
          <div className="rounded-lg border border-line bg-bg-secondary px-2.5 py-1.5">
            <p className="text-[10px] text-ink-tertiary">Event name</p>
            <p className="text-xs font-semibold text-ink">Sunset Sessions</p>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-line bg-bg-secondary px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
              <Lock className="h-3 w-3 text-ink-tertiary" aria-hidden="true" />
              QR & link only
            </span>
            <span className="h-4 w-7 rounded-full bg-primary p-0.5">
              <span className="block h-3 w-3 translate-x-3 rounded-full bg-white" />
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function StepPreviewQR() {
  const demoUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://fingersnap.app/demo'
    return `${window.location.origin}${ROUTES.demo}`
  }, [])

  return (
    <div className="bg-preview-grid flex h-56 flex-col items-center justify-center rounded-xl border border-line bg-bg-secondary p-4">
      <div className="flex w-full max-w-[216px] flex-col items-center rounded-xl border border-line bg-surface px-4 py-4 text-center shadow-[var(--shadow-subtle)]">
        <div className="rounded-lg border border-line bg-white p-2">
          <QRCodeSVG value={demoUrl} size={86} level="M" fgColor="#111114" bgColor="#FFFFFF" />
        </div>
        <p className="mt-2.5 font-[var(--font-heading)] text-xs font-bold text-ink">
          Sunset Sessions
        </p>
        <p className="text-[11px] text-ink-secondary">Scan with your phone camera</p>
      </div>
    </div>
  )
}

function StepPreviewCollect() {
  const thumbs = [
    { src: IMAGES.rooftopAcoustic, alt: 'Acoustic set preview' },
    { src: IMAGES.weddingSangeet, alt: 'Sparkler dance preview' },
    { src: IMAGES.travelRoadtrip2, alt: 'Hilltop group preview' },
    { src: IMAGES.rooftopCheers1, alt: 'Sunset toast preview' },
  ]

  return (
    <div className="bg-preview-grid flex h-56 flex-col justify-center rounded-xl border border-line bg-bg-secondary p-4">
      <div className="mx-auto w-full max-w-[260px] rounded-xl border border-line bg-surface p-2.5 shadow-[var(--shadow-subtle)]">
        <div className="mb-2 flex items-center justify-between px-0.5 text-[11px]">
          <span className="inline-flex items-center gap-1 font-medium text-ink">
            <Upload className="h-3 w-3 text-primary" aria-hidden="true" />
            Live guest grid
          </span>
          <span className="inline-flex items-center gap-1 text-ink-secondary">
            <Heart className="h-3 w-3 fill-like text-like" aria-hidden="true" />
            71
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {thumbs.map((thumb) => (
            <img
              key={thumb.alt}
              src={thumb.src}
              alt={thumb.alt}
              className="aspect-[4/3] w-full rounded-lg object-cover"
              loading="lazy"
            />
          ))}
        </div>
      </div>
    </div>
  )
}

const STEPS = [
  {
    number: '01',
    title: 'Create your event',
    description:
      'Give your event a name, personalise your album and set your privacy preferences.',
    Preview: StepPreviewCreate,
  },
  {
    number: '02',
    title: 'Share your QR code',
    description:
      'Display your QR code at the venue or share your event link with guests.',
    Preview: StepPreviewQR,
  },
  {
    number: '03',
    title: 'Collect every memory',
    description:
      'Watch your gallery come alive as guests upload, like and discover photos and videos.',
    Preview: StepPreviewCollect,
  },
]

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-b border-line bg-bg py-20 sm:py-24">
      <Container>
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.08em] text-primary uppercase">
            How it works
          </p>
          <h2 className="mt-3 font-[var(--font-heading)] text-[clamp(1.85rem,3.4vw,2.65rem)] font-bold leading-[1.12] tracking-[-0.03em] text-ink">
            From QR code to shared album in three simple steps.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            Built so non-technical guests join effortlessly and organisers never chase forwards
            again.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
          {STEPS.map(({ number, title, description, Preview }, idx) => (
            <motion.article
              key={number}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.42, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col"
            >
              <Preview />
              <div className="mt-5 flex items-baseline gap-3">
                <span className="font-[var(--font-heading)] text-xs font-bold tracking-[0.06em] text-primary">
                  {number}
                </span>
                <h3 className="font-[var(--font-heading)] text-lg font-bold text-ink">{title}</h3>
              </div>
              <p className="mt-2 pl-7 text-sm leading-relaxed text-ink-secondary">{description}</p>
            </motion.article>
          ))}
        </div>
      </Container>
    </section>
  )
}
