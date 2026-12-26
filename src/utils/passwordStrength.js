/**
 * Lightweight client-side password strength evaluator (0–4 scale).
 */
export function evaluatePasswordStrength(password = '') {
  const value = String(password)
  if (!value) {
    return { score: 0, label: '', colorClass: 'bg-line', textClass: 'text-ink-tertiary' }
  }

  let score = 0
  if (value.length >= 8) score += 1
  if (value.length >= 12) score += 1
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1
  else if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 0.5

  const rounded = Math.max(1, Math.min(4, Math.round(score)))

  const map = {
    1: { label: 'Weak', colorClass: 'bg-error', textClass: 'text-error' },
    2: { label: 'Fair', colorClass: 'bg-warning', textClass: 'text-warning' },
    3: { label: 'Good', colorClass: 'bg-primary', textClass: 'text-primary' },
    4: { label: 'Strong', colorClass: 'bg-success', textClass: 'text-success' },
  }

  return { score: rounded, ...map[rounded] }
}
