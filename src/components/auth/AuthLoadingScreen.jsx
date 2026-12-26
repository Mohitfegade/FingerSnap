import { LogoMark } from '@/components/common/BrandLogo'

export function AuthLoadingScreen({ message = 'Checking your session...' }) {
  return (
    <div className="flex min-h-[65vh] flex-col items-center justify-center gap-4 px-6 py-20 text-center">
      <div className="animate-pulse">
        <LogoMark size={48} alt="FingerSnap" />
      </div>
      <p className="text-sm font-medium text-ink-secondary">{message}</p>
    </div>
  )
}
