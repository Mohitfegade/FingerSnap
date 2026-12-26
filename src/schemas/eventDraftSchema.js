import { z } from 'zod'

export const EVENT_TYPES = [
  { value: 'wedding', label: 'Weddings' },
  { value: 'birthday', label: 'Birthdays' },
  { value: 'hackathon', label: 'Hackathons' },
  { value: 'college_festival', label: 'College festivals' },
  { value: 'corporate', label: 'Corporate events' },
  { value: 'conference', label: 'Conferences' },
  { value: 'concert', label: 'Concerts' },
  { value: 'trip', label: 'Trips' },
  { value: 'other', label: 'Other' },
]

export const PRIVACY_MODES = [
  { value: 'link_and_qr', label: 'Link & QR code only (default)' },
  { value: 'passcode', label: 'Passcode protected (not yet available)' },
  { value: 'approval_required', label: 'Approval required to join (not yet available)' },
]

export function normalizeEventType(value = '') {
  const cleaned = String(value).trim().toLowerCase().replace(/-/g, '_')
  const valid = EVENT_TYPES.some((item) => item.value === cleaned)
  return valid ? cleaned : 'wedding'
}

export function normalizePrivacyMode(value = '') {
  const cleaned = String(value).trim().toLowerCase().replace(/-/g, '_')
  const valid = PRIVACY_MODES.some((item) => item.value === cleaned)
  return valid ? cleaned : 'link_and_qr'
}

export const eventDraftSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Give your event a title with at least 3 characters.')
    .max(80, 'Keep the event title under 80 characters.'),
  description: z
    .string()
    .trim()
    .max(400, 'Keep the description under 400 characters.')
    .optional()
    .or(z.literal('')),
  event_type: z.enum([
    'wedding',
    'birthday',
    'hackathon',
    'college_festival',
    'corporate',
    'conference',
    'concert',
    'trip',
    'other',
  ]),
  event_date: z.string().min(1, 'Pick a date for your event.'),
  location: z
    .string()
    .trim()
    .min(2, 'Add a city or venue name.')
    .max(120, 'Keep the location concise.'),
  cover_image_path: z
    .string()
    .trim()
    .max(120, 'Cover preset path is too long.')
    .optional()
    .nullable()
    .or(z.literal('')),
  privacy_mode: z.enum(['link_and_qr', 'passcode', 'approval_required']),
  allow_uploads: z.boolean(),
  allow_downloads: z.boolean(),
  allow_likes: z.boolean(),
  require_approval: z.boolean(),
})
