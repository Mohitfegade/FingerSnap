import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import {
  archiveEvent,
  createEventDraft,
  deleteEventDraft,
  duplicateEventDraft,
  getOrganiserEventById,
  getPublicEvent,
  importLocalDraftToCloud,
  listOrganiserEvents,
  publishEvent,
  restoreEvent,
  unpublishEvent,
  updateEventDraft,
  updatePublishedEvent,
} from '@/services/eventService'

const AUTH_REQUIRED_MESSAGE = 'Please sign in to continue.'

export const eventKeys = {
  all: (userId) => ['organiser-events', userId],
  detail: (userId, eventId) => ['organiser-event', userId, eventId],
}

export const publicEventKeys = {
  detail: (slug) => ['public-event', String(slug || '').toLowerCase().trim()],
}

export function useEvents() {
  const { user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: eventKeys.all(userId),
    queryFn: () => listOrganiserEvents(userId),
    enabled: Boolean(userId),
  })
}

export function useEvent(eventId) {
  const { user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: eventKeys.detail(userId, eventId),
    queryFn: () => getOrganiserEventById(eventId, userId),
    enabled: Boolean(userId && eventId),
  })
}

export function usePublicEvent(slug) {
  const normalizedSlug = String(slug || '').toLowerCase().trim()

  return useQuery({
    queryKey: publicEventKeys.detail(normalizedSlug),
    queryFn: () => getPublicEvent(normalizedSlug),
    enabled: Boolean(normalizedSlug),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: (count, err) =>
      err?.code !== 'MODULE_04_MIGRATION_REQUIRED' &&
      err?.code !== 'SUPABASE_UNCONFIGURED' &&
      count < 1,
  })
}

export function useCreateEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (values) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return createEventDraft(user.id, values)
    },
    onSuccess: async (saved) => {
      const userId = user?.id
      if (!userId || (saved?.organiser_id && saved.organiser_id !== userId)) return
      if (saved?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, saved.id), saved)
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}

export function useUpdateEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ eventId, values }) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return updateEventDraft(eventId, user.id, values)
    },
    onSuccess: async (saved) => {
      const userId = user?.id
      if (!userId || (saved?.organiser_id && saved.organiser_id !== userId)) return
      if (saved?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, saved.id), saved)
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}

export function useDeleteEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (eventId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return deleteEventDraft(eventId, user.id)
    },
    onSuccess: async (_result, eventId) => {
      const userId = user?.id
      if (!userId) return
      queryClient.removeQueries({ queryKey: eventKeys.detail(userId, eventId) })
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}

export function useDuplicateEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (sourceEvent) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return duplicateEventDraft(sourceEvent, user.id)
    },
    onSuccess: async (created) => {
      const userId = user?.id
      if (!userId || (created?.organiser_id && created.organiser_id !== userId)) return
      if (created?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, created.id), created)
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}

export function usePublishEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (eventId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return publishEvent(eventId)
    },
    onSuccess: async (saved) => {
      const userId = user?.id
      if (!userId || (saved?.organiser_id && saved.organiser_id !== userId)) return
      if (saved?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, saved.id), saved)
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
      if (saved?.slug) {
        await queryClient.invalidateQueries({ queryKey: publicEventKeys.detail(saved.slug) })
      }
    },
  })
}

export function useUnpublishEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (eventId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return unpublishEvent(eventId)
    },
    onSuccess: async (saved) => {
      const userId = user?.id
      if (!userId || (saved?.organiser_id && saved.organiser_id !== userId)) return
      if (saved?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, saved.id), saved)
      }
      if (saved?.slug) {
        queryClient.removeQueries({ queryKey: publicEventKeys.detail(saved.slug) })
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}

export function useArchiveEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (eventId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return archiveEvent(eventId)
    },
    onSuccess: async (saved) => {
      const userId = user?.id
      if (!userId || (saved?.organiser_id && saved.organiser_id !== userId)) return
      if (saved?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, saved.id), saved)
      }
      if (saved?.slug) {
        queryClient.removeQueries({ queryKey: publicEventKeys.detail(saved.slug) })
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}

export function useRestoreEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (eventId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return restoreEvent(eventId)
    },
    onSuccess: async (saved) => {
      const userId = user?.id
      if (!userId || (saved?.organiser_id && saved.organiser_id !== userId)) return
      if (saved?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, saved.id), saved)
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}

export function useUpdatePublishedEvent() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ eventId, values }) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return updatePublishedEvent(eventId, values)
    },
    onSuccess: async (saved) => {
      const userId = user?.id
      if (!userId || (saved?.organiser_id && saved.organiser_id !== userId)) return
      if (saved?.id) {
        queryClient.setQueryData(eventKeys.detail(userId, saved.id), saved)
      }
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
      if (saved?.slug) {
        await queryClient.invalidateQueries({ queryKey: publicEventKeys.detail(saved.slug) })
      }
    },
  })
}

export function useImportLocalDraft() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (localDraft) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return importLocalDraftToCloud(user.id, localDraft)
    },
    onSuccess: async (created) => {
      const userId = user?.id
      if (!userId || (created?.organiser_id && created.organiser_id !== userId)) return
      await queryClient.invalidateQueries({ queryKey: eventKeys.all(userId) })
    },
  })
}
