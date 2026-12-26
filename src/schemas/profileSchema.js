import { z } from 'zod'

export const ORGANISER_TYPES = [
  { value: 'individual', label: 'Individual' },
  { value: 'photographer', label: 'Photographer' },
  { value: 'event_organiser', label: 'Event organiser' },
  { value: 'college_committee', label: 'College committee' },
  { value: 'community_manager', label: 'Community manager' },
  { value: 'business', label: 'Business' },
  { value: 'other', label: 'Other' },
]

export const profileSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Enter your full name (at least 2 characters).')
    .max(80, 'Keep your name under 80 characters.'),
  phone: z
    .string()
    .trim()
    .max(24, 'Phone number looks too long.')
    .refine((val) => !val || /^[+\d\s()-]{7,24}$/.test(val), {
      message: 'Enter a valid phone number or leave it blank.',
    }),
  organisation_name: z
    .string()
    .trim()
    .max(100, 'Organisation name must be 100 characters or fewer.'),
  organiser_type: z.enum([
    '',
    'individual',
    'photographer',
    'event_organiser',
    'college_committee',
    'community_manager',
    'business',
    'other',
  ]),
})
