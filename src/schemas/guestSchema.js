import { z } from 'zod'

export const MAX_GUEST_NAME_LENGTH = 60

/**
 * Cleans an optional guest display name while preserving all Unicode letters,
 * combining marks, and ZWJ/ZWNJ sequences (English, Hindi, Marathi, etc.).
 * Strips control characters, collapses irregular whitespace, trims, and caps
 * length at 60 Unicode code points to match Postgres `left(..., 60)`.
 */
export function sanitizeGuestName(raw) {
  if (raw === null || raw === undefined) return ''

  const cleaned = String(raw)
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return ''

  return Array.from(cleaned).slice(0, MAX_GUEST_NAME_LENGTH).join('').trim()
}

export const guestNameSchema = z.object({
  displayName: z
    .string()
    .max(MAX_GUEST_NAME_LENGTH, `Keep your display name under ${MAX_GUEST_NAME_LENGTH} characters.`)
    .optional()
    .or(z.literal('')),
})
