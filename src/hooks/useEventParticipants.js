import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { membershipKeys } from '@/hooks/useEventMembership'
import {
  listEventParticipants,
  removeEventParticipant,
  restoreEventParticipant,
} from '@/services/membershipService'

const AUTH_REQUIRED_MESSAGE = 'Please sign in to continue.'

function shouldRetryParticipantsQuery(count, err) {
  return (
    err?.code !== 'MODULE_05_MIGRATION_REQUIRED' &&
    err?.code !== 'SUPABASE_UNCONFIGURED' &&
    count < 1
  )
}

export function useEventParticipants(
  eventId,
  { search = '', sort = 'newest', limit = 25, offset = 0 } = {},
) {
  const { user, canAccessDashboard, isAuthenticated } = useAuth()
  const userId = user?.id
  const hasDashboardAccess = Boolean(canAccessDashboard ?? isAuthenticated)

  const params = {
    search: typeof search === 'string' ? search.trim() : '',
    sort: sort === 'oldest' ? 'oldest' : 'newest',
    limit: Math.min(100, Math.max(1, Number.isFinite(Number(limit)) ? Math.trunc(Number(limit)) : 25)),
    offset: Math.max(0, Number.isFinite(Number(offset)) ? Math.trunc(Number(offset)) : 0),
  }

  const queryResult = useQuery({
    queryKey: membershipKeys.participants(eventId, userId, params),
    queryFn: () => listEventParticipants({ eventId, ...params }),
    enabled: Boolean(eventId && userId && hasDashboardAccess),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetryParticipantsQuery,
  })

  const participants = queryResult.data ?? []
  const totalCount =
    participants.length > 0 ? Number(participants[0]?.total_count ?? participants.length) : 0

  return {
    participants,
    totalCount,
    ...queryResult,
  }
}

export function useRemoveParticipant(eventId) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (membershipId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return removeEventParticipant(eventId, membershipId)
    },
    onSuccess: async () => {
      const userId = user?.id
      if (!eventId || !userId) return
      await queryClient.invalidateQueries({
        queryKey: membershipKeys.participantsPrefix(eventId, userId),
      })
    },
  })
}

export function useRestoreParticipant(eventId) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (membershipId) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return restoreEventParticipant(eventId, membershipId)
    },
    onSuccess: async () => {
      const userId = user?.id
      if (!eventId || !userId) return
      await queryClient.invalidateQueries({
        queryKey: membershipKeys.participantsPrefix(eventId, userId),
      })
    },
  })
}
