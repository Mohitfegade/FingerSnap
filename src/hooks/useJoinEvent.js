import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { membershipKeys } from '@/hooks/useEventMembership'
import { ensureGuestSession } from '@/services/guestAuthService'
import { joinEvent, leaveEvent, updateMyGuestName } from '@/services/membershipService'

const AUTH_REQUIRED_MESSAGE = 'Please join or sign in to continue.'

function resolveSessionUserId(sessionResult, fallbackUserId) {
  return (
    sessionResult?.user?.id ||
    sessionResult?.session?.user?.id ||
    sessionResult?.id ||
    fallbackUserId ||
    null
  )
}

export function useJoinEvent(slug) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const normalizedSlug = String(slug || '').toLowerCase().trim()

  return useMutation({
    mutationFn: async (displayName) => {
      const sessionResult = await ensureGuestSession()
      const activeUserId = resolveSessionUserId(sessionResult, user?.id)
      const membership = await joinEvent(normalizedSlug, displayName)

      if (activeUserId && membership) {
        queryClient.setQueryData(membershipKeys.detail(normalizedSlug, activeUserId), membership)
      }
      await queryClient.invalidateQueries({ queryKey: membershipKeys.count(normalizedSlug) })

      return membership
    },
  })
}

export function useUpdateGuestName(slug) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const normalizedSlug = String(slug || '').toLowerCase().trim()

  return useMutation({
    mutationFn: async (displayName) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return updateMyGuestName(normalizedSlug, displayName)
    },
    onSuccess: (updated) => {
      const userId = user?.id
      if (!userId || !updated) return
      queryClient.setQueryData(membershipKeys.detail(normalizedSlug, userId), updated)
    },
  })
}

export function useLeaveEvent(slug) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const normalizedSlug = String(slug || '').toLowerCase().trim()

  return useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return leaveEvent(normalizedSlug)
    },
    onSuccess: async (didLeave) => {
      const userId = user?.id
      if (userId) {
        if (didLeave) {
          queryClient.setQueryData(membershipKeys.detail(normalizedSlug, userId), (prev) =>
            prev ? { ...prev, membership_status: 'left' } : prev,
          )
        } else {
          await queryClient.invalidateQueries({
            queryKey: membershipKeys.detail(normalizedSlug, userId),
          })
        }
      }
      await queryClient.invalidateQueries({ queryKey: membershipKeys.count(normalizedSlug) })
    },
  })
}
