import { useState } from 'react'
import { getDefaultPresetForCategory } from '@/data/coverPresets'
import { useResolvedCover } from '@/hooks/useResolvedCover'
import { cn } from '@/lib/cn'

export function EventCoverImage({
  coverImagePath,
  eventType = 'other',
  alt,
  className = '',
  loading = 'lazy',
  fetchPriority,
  fallbackClassName,
}) {
  const { src, alt: resolvedAlt, isLoading } = useResolvedCover(coverImagePath, eventType)
  const [failedSrc, setFailedSrc] = useState(null)

  const fallbackPreset = getDefaultPresetForCategory(eventType)
  const shouldUseFallback = Boolean(src && failedSrc === src)
  const displaySrc = shouldUseFallback ? fallbackPreset.src : src || fallbackPreset.src
  const displayAlt = alt !== undefined ? alt : shouldUseFallback ? fallbackPreset.alt : resolvedAlt

  if (isLoading && !src) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'animate-pulse bg-surface-muted',
          className,
          fallbackClassName,
        )}
      />
    )
  }

  return (
    <img
      src={displaySrc}
      alt={displayAlt}
      loading={loading}
      fetchPriority={fetchPriority}
      onError={() => {
        if (!shouldUseFallback && src && src !== fallbackPreset.src) {
          setFailedSrc(src)
        }
      }}
      className={cn(className, shouldUseFallback && fallbackClassName)}
    />
  )
}

export default EventCoverImage
