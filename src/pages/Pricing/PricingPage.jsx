import { PricingSection } from '@/components/landing/PricingSection'
import { FAQSection } from '@/components/landing/FAQSection'
import { FinalCTASection } from '@/components/landing/FinalCTASection'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function PricingPage() {
  useDocumentTitle(
    'Pricing',
    'Transparent proposed pay-per-event pricing for FingerSnap in Indian Rupees.',
  )
  return (
    <>
      <PricingSection standalone />
      <FAQSection />
      <FinalCTASection />
    </>
  )
}
export default PricingPage
