import { useQuery } from '@tanstack/react-query'
import { MEDIA_LIMITS } from '@/constants/media'
import { useAuth } from '@/hooks/useAuth'
import { mediaKeys, shouldRetryMediaQuery } from '@/hooks/useEventMedia'
import { listMyEventUploads } from '@/services/mediaService'

function normalizeSlug(slug) {
  return String(slug || '').toLowerCase().trim()
}

function clampLimit(limit) {
  const parsed = Number(limit)
  if (!Number.isFinite(parsed)) return MEDIA_LIMITS.galleryPageSize
  return Math.min(60, Math.max(1, Math.trunc(parsed)))
}

function clampPage(page) {
  const parsed = Number(page)
  if (!Number.isFinite(parsed)) return 0
  return Math.max(0, Math.trunc(parsed))
}

export function useMyUploads(
  slug,
  { page = 0, limit = MEDIA_LIMITS.galleryPageSize, enabled = true } = {},
) {
  const { user } = useAuth()
  const userId = user?.id
  const normalizedSlug = normalizeSlug(slug)
  const safeLimit = clampLimit(limit)
  const safePage = clampPage(page)

  return useQuery({
    queryKey: mediaKeys.myUploads(normalizedSlug, userId || 'anon', {
      page: safePage,
      limit: safeLimit,
    }),
    queryFn: () =>
      listMyEventUploads({
        slug: normalizedSlug,
        limit: safeLimit,
        offset: safePage * safeLimit,
      }),
    enabled: Boolean(enabled && userId && normalizedSlug),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetryMediaQuery,
  })
}
