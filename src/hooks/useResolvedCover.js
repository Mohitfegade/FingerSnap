import { useQuery } from '@tanstack/react-query'
import { COVER_PREFIX, MEDIA_LIMITS, STORAGE_BUCKETS } from '@/constants/media'
import { getDefaultPresetForCategory, resolveEventCover } from '@/data/coverPresets'
import { useAuth } from '@/hooks/useAuth'
import { getSignedMediaUrl } from '@/services/storageService'

const COVER_STALE_TIME_MS = Math.max(
  60_000,
  MEDIA_LIMITS.signedUrlTtlSeconds * 1000 - MEDIA_LIMITS.signedUrlRefreshBufferMs - 30_000,
)

/**
 * Resolves either a bundled `preset:<id>` cover synchronously or a private
 * custom `cover:<eventId>/<uuid>.<ext>` object via a short-lived signed URL.
 * Scoped by auth identity so signing refreshes immediately after joining.
 * Always falls back cleanly to the category preset so cards never break.
 */
export function useResolvedCover(coverImagePath, eventType = 'other') {
  const { user } = useAuth()
  const authScope = user?.id || 'anon'
  const isCustom = typeof coverImagePath === 'string' && coverImagePath.startsWith(COVER_PREFIX)
  const rawPath = isCustom ? coverImagePath.slice(COVER_PREFIX.length).trim() : ''

  const signedQuery = useQuery({
    queryKey: ['signed-cover-url', rawPath, authScope],
    queryFn: () => getSignedMediaUrl(STORAGE_BUCKETS.covers, rawPath),
    enabled: Boolean(isCustom && rawPath),
    staleTime: COVER_STALE_TIME_MS,
    gcTime: MEDIA_LIMITS.signedUrlTtlSeconds * 1000,
    retry: (count, err) => err?.code !== 'SUPABASE_UNCONFIGURED' && count < 1,
  })

  if (isCustom) {
    const fallback = getDefaultPresetForCategory(eventType)
    const signedUrl = signedQuery.data || null

    return {
      src: signedUrl || fallback.src,
      alt: signedUrl ? 'Custom event cover' : fallback.alt,
      label: signedUrl ? 'Custom cover' : fallback.label,
      isCustom: true,
      isLoading: Boolean(rawPath && signedQuery.isLoading),
    }
  }

  const preset = resolveEventCover(coverImagePath, eventType)
  return {
    src: preset.src,
    alt: preset.alt,
    label: preset.label,
    isCustom: false,
    isLoading: false,
  }
}
