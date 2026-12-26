/**
 * Masks an email address for display on verification screens (e.g. "m***t@example.com").
 */
export function maskEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return ''
  const [localPart, domain] = email.trim().split('@')
  if (!localPart || !domain) return ''
  if (localPart.length <= 2) {
    return `${localPart[0]}*@${domain}`
  }
  return `${localPart[0]}${'*'.repeat(Math.min(4, localPart.length - 2))}${localPart[localPart.length - 1]}@${domain}`
}
