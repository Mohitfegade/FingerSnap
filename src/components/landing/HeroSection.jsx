import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, Check, Heart, Plus, QrCode, Sparkles, Upload } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { IMAGES } from '@/data/mediaAssets'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/cn'

export function HeroSection() {
  const [heroLiked, setHeroLiked] = useState(true)
  const demoUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://fingersnap.app/demo'
    return `${window.location.origin}${ROUTES.demo}`
  }, [])

  return (
    <section className="relative overflow-hidden border-b border-line bg-bg pt-12 pb-16 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
      <Container>
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left editorial headline & CTAs */}
          <div className="lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-bg-secondary px-3 py-1 text-xs font-medium text-ink-secondary"
            >
              <QrCode className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Collaborative event photo sharing</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="mt-6 font-[var(--font-heading)] text-[clamp(2.15rem,3.9vw,3.25rem)] font-extrabold leading-[1.06] tracking-[-0.035em] text-ink"
            >
              Every moment.
              <br />
              <span className="text-primary xl:whitespace-nowrap">Every perspective.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="mt-4 font-[var(--font-heading)] text-lg font-semibold text-ink sm:text-xl"
            >
              One album for everyone.
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 max-w-md text-base leading-relaxed text-ink-secondary sm:text-[1.0625rem]"
            >
              Collect photos and videos from every guest with a single QR code. No app downloads.
              No complicated sign-ups. Just memories.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Link to={ROUTES.createEvent}>
                <Button size="lg" className="w-full sm:w-auto">
                  Create your event
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to={ROUTES.demo}>
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  Explore live demo
                </Button>
              </Link>
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.48, delay: 0.26 }}
              className="mt-4 flex items-center gap-1.5 text-xs text-ink-tertiary"
            >
              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              <span>Free to get started. No credit card required.</span>
            </motion.p>
          </div>

          {/* Right composed photography showcase + mobile preview + functional QR */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.56, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="relative lg:col-span-7"
          >
            <div className="relative mx-auto max-w-[660px] rounded-2xl border border-line bg-bg-secondary p-3 sm:p-4">
              {/* Main background gallery window */}
              <div className="grid grid-cols-12 gap-2.5 sm:gap-3">
                {/* Wide main rooftop shot */}
                <figure className="relative col-span-12 overflow-hidden rounded-xl bg-surface-muted sm:col-span-8">
                  <img
                    src={IMAGES.sunsetCover}
                    alt="Friends gathered on a warm lit Pune rooftop terrace at sunset"
                    className="aspect-[16/10] w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                    loading="eager"
                    fetchPriority="high"
                  />
                  <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/65 via-black/20 to-transparent p-3 text-white">
                    <div>
                      <p className="font-[var(--font-heading)] text-sm font-bold leading-tight">
                        Sunset Sessions
                      </p>
                      <p className="text-[11px] text-white/85">Pune, India · Sample album</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHeroLiked((prev) => !prev)}
                      aria-label={heroLiked ? 'Remove sample like' : 'Add sample like'}
                      aria-pressed={heroLiked}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
                    >
                      <Heart
                        className={cn(
                          'h-3.5 w-3.5 transition-colors',
                          heroLiked ? 'fill-like text-like' : 'text-white',
                        )}
                        aria-hidden="true"
                      />
                      <span>{heroLiked ? 63 : 62}</span>
                    </button>
                  </figcaption>
                </figure>

                {/* Right stacked authentic perspectives */}
                <div className="col-span-6 sm:col-span-4">
                  <img
                    src={IMAGES.weddingHaldi2}
                    alt="Friends tossing yellow marigold petals at a joyful haldi ceremony"
                    className="aspect-[4/3] h-full w-full rounded-xl object-cover sm:aspect-auto"
                    loading="eager"
                  />
                </div>
                <div className="col-span-6 sm:col-span-4">
                  <img
                    src={IMAGES.hackathonTeam}
                    alt="Developers collaborating around laptops at a hackathon table"
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="col-span-6 sm:col-span-4">
                  <img
                    src={IMAGES.collegeFest1}
                    alt="College friends taking a smiling selfie under festival string lights"
                    className="aspect-[4/3] w-full rounded-xl object-cover object-[50%_28%]"
                    loading="lazy"
                  />
                </div>
                <div className="col-span-6 sm:col-span-4">
                  <img
                    src={IMAGES.rooftopCheers2}
                    alt="Friends raising citrus mocktails during a golden hour celebration"
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                    loading="lazy"
                  />
                </div>
              </div>

              {/* Layered bottom interactive bar: mobile guest upload + functional QR card */}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:gap-3">
                {/* Compact mobile upload preview bar */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 shadow-[var(--shadow-subtle)] sm:col-span-7">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                      <img
                        src={IMAGES.rooftopAcoustic}
                        alt="Acoustic guitarist performing at sunset"
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <Upload className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span className="truncate">Added from mobile browser</span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-secondary">
                        Aarav · no app or login needed
                      </p>
                    </div>
                  </div>
                  <Link
                    to={ROUTES.demo}
                    aria-label="Try uploading in the live demo"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white transition-colors hover:bg-primary-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>

                {/* Functional scannable QR card linking to /demo */}
                <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5 shadow-[var(--shadow-subtle)] sm:col-span-5">
                  <div className="shrink-0 rounded-lg border border-line bg-white p-1.5">
                    <QRCodeSVG
                      value={demoUrl}
                      size={44}
                      level="M"
                      fgColor="#111114"
                      bgColor="#FFFFFF"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">Scan for live demo</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                      Opens Sunset Sessions directly
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Subtle top-right perspective strip on large screens only */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-ink-tertiary sm:mt-5">
              <span>Weddings · College fests · Hackathons · Birthdays · Concerts</span>
              <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
                <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Click the heart on the photo above
              </span>
            </div>
          </motion.div>
        </div>
      </Container>
    </section>
  )
}
