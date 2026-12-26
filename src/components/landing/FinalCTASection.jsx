import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { IMAGES } from '@/data/mediaAssets'
import { ROUTES } from '@/constants/routes'

export function FinalCTASection() {
  return (
    <section className="relative overflow-hidden bg-[#101014]">
      <img
        src={IMAGES.weddingSangeet}
        alt="Guests celebrating with warm glowing sparklers under courtyard lights"
        className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        loading="lazy"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#101014]/92 via-[#101014]/70 to-[#101014]/65"
      />

      <Container className="relative z-10 py-24 text-center sm:py-32">
        <div className="mx-auto max-w-2xl">
          <h2 className="font-[var(--font-heading)] text-[clamp(2rem,4.4vw,3.35rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-white">
            Don’t let a single moment get lost.
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/82 sm:text-lg">
            Bring every guest’s perspective together in one beautiful shared album.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:items-center">
            <Link to={ROUTES.createEvent}>
              <Button variant="light" size="lg" className="w-full sm:w-auto">
                Create your event
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <Link to={ROUTES.demo}>
              <Button variant="outline-light" size="lg" className="w-full sm:w-auto">
                Explore demo
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  )
}
