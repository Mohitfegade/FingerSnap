import { evaluatePasswordStrength } from '@/utils/passwordStrength'
import { cn } from '@/lib/cn'

export function PasswordStrengthMeter({ password }) {
  const { score, label, colorClass, textClass } = evaluatePasswordStrength(password)
  if (!password) return null

  return (
    <div className="space-y-1.5 pt-1" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className={cn(
              'h-1.5 rounded-full transition-colors duration-200',
              level <= score ? colorClass : 'bg-line',
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-ink-tertiary">Use 8+ chars with letters and numbers</span>
        <span className={cn('font-semibold', textClass)}>{label}</span>
      </div>
    </div>
  )
}
