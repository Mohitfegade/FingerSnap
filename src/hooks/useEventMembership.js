import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { getEventParticipantCount, getMyEventMembership } from '@/services/membershipService'

export const membershipKeys = {
  detail: (slug, userId) => ['event-membership', String(slug || '').toLowerCase().trim(), userId || 'anon'],
  count: (slug) => ['event-participant-count', String(slug || '').toLowerCase().trim()],
  participants: (eventId, userId, params) => ['event-participants', eventId, userId, params],
  participantsPrefix: (eventId, userId) => ['event-participants', eventId, userId],
}

function shouldRetryMembershipQuery(count, err) {
  return (
    err?.code !== 'MODULE_05_MIGRATION_REQUIRED' &&
    err?.code !== 'SUPABASE_UNCONFIGURED' &&
    count < 1
  )
}

export function useEventMembership(slug) {
  const { user } = useAuth()
  const normalizedSlug = String(slug || '').toLowerCase().trim()
  const userId = user?.id

  return useQuery({
    queryKey: membershipKeys.detail(normalizedSlug, userId),
    queryFn: () => getMyEventMembership(normalizedSlug),
    enabled: Boolean(normalizedSlug && userId),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetryMembershipQuery,
  })
}

export function useParticipantCount(slug) {
  const normalizedSlug = String(slug || '').toLowerCase().trim()

  return useQuery({
    queryKey: membershipKeys.count(normalizedSlug),
    queryFn: () => getEventParticipantCount(normalizedSlug),
    enabled: Boolean(normalizedSlug),
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetryMembershipQuery,
  })
}
