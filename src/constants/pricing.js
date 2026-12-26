/**
 * Central experimental launch pricing configuration (INR).
 * Modify values here to update Pricing section, Pricing page, and FAQ references.
 * Online payments and paid upgrades are not yet enabled.
 */
export const CURRENCY = {
  code: 'INR',
  symbol: '₹',
  locale: 'en-IN',
}

export const PRICING_PLANS = [
  {
    id: 'free',
    name: 'Free',
    priceInr: 0,
    periodLabel: 'per event',
    summary: 'Ideal for small gatherings, house dinners, and trying FingerSnap.',
    ctaLabel: 'Start free event',
    highlighted: false,
    features: [
      '30 photos (0 videos)',
      '2 days storage',
      'QR code & A4 poster sharing',
      'Guest uploads without account',
      'Approval moderation',
    ],
  },
  {
    id: 'basic',
    name: 'Basic',
    priceInr: 299,
    periodLabel: 'per event',
    summary: 'Designed for birthdays, intimate celebrations, and club meetups.',
    ctaLabel: 'Choose Basic',
    highlighted: false,
    features: [
      '200 photos',
      '15 days storage',
      'QR code sharing',
      'Live slideshow',
      'Album downloads',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    priceInr: 799,
    periodLabel: 'per event',
    summary: 'Built for weddings, college festivals, hackathons, and weekend trips.',
    ctaLabel: 'Choose Premium',
    highlighted: true,
    badge: 'Proposed flagship',
    features: [
      '1,000 photos',
      'Limited video uploads',
      '30 days storage',
      'Custom branding',
      'Live slideshow',
      'Bulk download',
      'Moderation tools',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    priceInr: 1499,
    periodLabel: 'per event',
    summary: 'Suited for large conferences, concerts, agencies, and multi-day events.',
    ctaLabel: 'Choose Pro',
    highlighted: false,
    features: [
      '3,000 photos',
      'Higher video allowance',
      '90 days storage',
      'Custom branding',
      'Advanced moderation',
      'Sponsor branding',
      'Event analytics',
    ],
  },
]

export function formatInr(amount) {
  return `${CURRENCY.symbol}${Number(amount).toLocaleString(CURRENCY.locale)}`
}
