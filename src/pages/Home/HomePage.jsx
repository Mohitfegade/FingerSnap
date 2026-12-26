import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { HeroSection } from '@/components/landing/HeroSection'
import { HowItWorksSection } from '@/components/landing/HowItWorksSection'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { UseCasesSection } from '@/components/landing/UseCasesSection'
import { PricingSection } from '@/components/landing/PricingSection'
import { FAQSection } from '@/components/landing/FAQSection'
import { FinalCTASection } from '@/components/landing/FinalCTASection'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function HomePage() {
  const { hash } = useLocation()

  useDocumentTitle(
    '',
    'Collect photos and videos from every guest with a single QR code. No app downloads. No complicated sign-ups. Just memories.',
  )

  useEffect(() => {
    if (hash) {
      const targetId = hash.replace('#', '')
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' })
      }, 60)
    }
  }, [hash])

  return (
    <>
      <HeroSection />
      <HowItWorksSection />
      <FeaturesSection />
      <UseCasesSection />
      <PricingSection />
      <FAQSection />
      <FinalCTASection />
    </>
  )
}
export default HomePage
