import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MEDIA_LIMITS } from '@/constants/media'
import { useAuth } from '@/hooks/useAuth'
import { eventKeys } from '@/hooks/useEvents'
import {
  deleteEventMedia,
  getEventUsage,
  listEventMedia,
  listOrganiserMedia,
  moderateEventMedia,
  updateEventCover,
} from '@/services/mediaService'

const AUTH_REQUIRED_MESSAGE = 'Please sign in to continue.'
const GALLERY_FILTERS = new Set(['all', 'photo', 'video'])
const ORGANISER_FILTERS = new Set(['all', 'photo', 'video', 'pending', 'approved', 'rejected'])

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

export function shouldRetryMediaQuery(count, err) {
  const code = String(err?.code || '')
  if (
    code === 'MODULE_06_MIGRATION_REQUIRED' ||
    code === 'SUPABASE_UNCONFIGURED' ||
    code === '42501'
  ) {
    return false
  }
  return count < 1
}

export const mediaKeys = {
  usage: ({ eventId = null, slug = null } = {}, userId = 'anon') => [
    'event-media-usage',
    eventId || null,
    normalizeSlug(slug) || null,
    userId || 'anon',
  ],
  galleryPrefix: (slug, userId = 'anon') => [
    'event-gallery-media',
    normalizeSlug(slug),
    userId || 'anon',
  ],
  gallery: (slug, userId = 'anon', params = {}) => [
    'event-gallery-media',
    normalizeSlug(slug),
    userId || 'anon',
    params,
  ],
  myUploadsPrefix: (slug, userId = 'anon') => [
    'event-my-uploads',
    normalizeSlug(slug),
    userId || 'anon',
  ],
  myUploads: (slug, userId = 'anon', params = {}) => [
    'event-my-uploads',
    normalizeSlug(slug),
    userId || 'anon',
    params,
  ],
  organiserPrefix: (eventId, userId = 'anon') => [
    'organiser-event-media',
    eventId || null,
    userId || 'anon',
  ],
  organiser: (eventId, userId = 'anon', params = {}) => [
    'organiser-event-media',
    eventId || null,
    userId || 'anon',
    params,
  ],
}

export function useEventUsage({ eventId = null, slug = null, enabled = true } = {}) {
  const { user } = useAuth()
  const userId = user?.id
  const normalizedSlug = normalizeSlug(slug)
  const cleanEventId = eventId ? String(eventId).trim() : null

  return useQuery({
    queryKey: mediaKeys.usage({ eventId: cleanEventId, slug: normalizedSlug }, userId || 'anon'),
    queryFn: () => getEventUsage({ eventId: cleanEventId, slug: normalizedSlug || null }),
    enabled: Boolean(enabled && userId && (cleanEventId || normalizedSlug)),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetryMediaQuery,
  })
}

export function useEventGalleryMedia(
  slug,
  { filter = 'all', page = 0, limit = MEDIA_LIMITS.galleryPageSize, enabled = true } = {},
) {
  const { user } = useAuth()
  const userId = user?.id
  const normalizedSlug = normalizeSlug(slug)
  const safeLimit = clampLimit(limit)
  const safePage = clampPage(page)
  const normalizedFilter = String(filter || 'all').toLowerCase().trim()
  const safeFilter = GALLERY_FILTERS.has(normalizedFilter) ? normalizedFilter : 'all'

  return useQuery({
    queryKey: mediaKeys.gallery(normalizedSlug, userId || 'anon', {
      filter: safeFilter,
      page: safePage,
      limit: safeLimit,
    }),
    queryFn: () =>
      listEventMedia({
        slug: normalizedSlug,
        filter: safeFilter,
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

export function useOrganiserMedia(
  eventId,
  { filter = 'all', page = 0, limit = MEDIA_LIMITS.galleryPageSize, enabled = true } = {},
) {
  const { user, canAccessDashboard, isAuthenticated } = useAuth()
  const userId = user?.id
  const hasDashboardAccess = Boolean(canAccessDashboard ?? isAuthenticated)
  const safeLimit = clampLimit(limit)
  const safePage = clampPage(page)
  const normalizedFilter = String(filter || 'all').toLowerCase().trim()
  const safeFilter = ORGANISER_FILTERS.has(normalizedFilter) ? normalizedFilter : 'all'

  return useQuery({
    queryKey: mediaKeys.organiser(eventId, userId || 'anon', {
      filter: safeFilter,
      page: safePage,
      limit: safeLimit,
    }),
    queryFn: () =>
      listOrganiserMedia({
        eventId,
        filter: safeFilter,
        limit: safeLimit,
        offset: safePage * safeLimit,
      }),
    enabled: Boolean(enabled && userId && eventId && hasDashboardAccess),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetryMediaQuery,
  })
}

export function useModerateMedia(eventId) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ mediaId, decision }) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return moderateEventMedia(mediaId, decision)
    },
    onSuccess: async () => {
      const userId = user?.id
      if (!userId) return
      const tasks = [
        queryClient.invalidateQueries({ queryKey: ['event-media-usage'] }),
        queryClient.invalidateQueries({ queryKey: ['event-gallery-media'] }),
        queryClient.invalidateQueries({ queryKey: ['event-my-uploads'] }),
      ]
      if (eventId) {
        tasks.push(
          queryClient.invalidateQueries({
            queryKey: mediaKeys.organiserPrefix(eventId, userId),
          }),
        )
      }
      await Promise.all(tasks)
    },
  })
}

export function useDeleteMedia({ eventId = null, slug = null } = {}) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (mediaId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return deleteEventMedia(mediaId)
    },
    onSuccess: async () => {
      const userId = user?.id
      if (!userId) return
      const normalizedSlug = normalizeSlug(slug)
      const tasks = [queryClient.invalidateQueries({ queryKey: ['event-media-usage'] })]

      if (eventId) {
        tasks.push(
          queryClient.invalidateQueries({
            queryKey: mediaKeys.organiserPrefix(eventId, userId),
          }),
        )
      } else {
        tasks.push(queryClient.invalidateQueries({ queryKey: ['organiser-event-media'] }))
      }

      if (normalizedSlug) {
        tasks.push(
          queryClient.invalidateQueries({
            queryKey: mediaKeys.galleryPrefix(normalizedSlug, userId),
          }),
          queryClient.invalidateQueries({
            queryKey: mediaKeys.myUploadsPrefix(normalizedSlug, userId),
          }),
        )
      } else {
        tasks.push(
          queryClient.invalidateQueries({ queryKey: ['event-gallery-media'] }),
          queryClient.invalidateQueries({ queryKey: ['event-my-uploads'] }),
        )
      }

      await Promise.all(tasks)
    },
  })
}

export function useUpdateEventCover(eventId) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (coverPath) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return updateEventCover(eventId, coverPath)
    },
    onSuccess: async (result) => {
      const userId = user?.id
      if (!userId || !eventId) return

      const nextCoverPath = result?.new_cover_path ?? null
      queryClient.setQueryData(eventKeys.detail(userId, eventId), (prev) =>
        prev ? { ...prev, cover_image_path: nextCoverPath } : prev,
      )

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) }),
        queryClient.invalidateQueries({ queryKey: eventKeys.detail(userId, eventId) }),
        queryClient.invalidateQueries({ queryKey: ['public-event'] }),
      ])
    },
  })
}
