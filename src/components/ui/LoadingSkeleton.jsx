import { cn } from '@/lib/cn'

export function LoadingSkeleton({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-xl bg-surface-muted', className)}
    />
  )
}

export function GallerySkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="space-y-2.5">
          <LoadingSkeleton className="aspect-[4/5] w-full rounded-xl" />
          <div className="flex items-center justify-between gap-2 px-0.5">
            <LoadingSkeleton className="h-3.5 w-24 rounded-md" />
            <LoadingSkeleton className="h-3.5 w-10 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}
