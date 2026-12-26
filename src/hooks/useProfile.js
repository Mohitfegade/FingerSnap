import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { ensureUserProfile, updateUserProfile } from '@/services/profileService'

const AUTH_REQUIRED_MESSAGE = 'Please sign in to continue.'

export function useProfile() {
  const { user, profile } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: ['profile', userId],
    queryFn: () => ensureUserProfile(user),
    enabled: Boolean(userId),
    initialData: userId && profile?.id === userId ? profile : undefined,
  })
}

export function useUpdateProfile() {
  const { user, setProfile } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (values) => {
      if (!user?.id) throw new Error(AUTH_REQUIRED_MESSAGE)
      return updateUserProfile(user.id, values)
    },
    onSuccess: (updated) => {
      const userId = user?.id
      if (!userId || (updated?.id && updated.id !== userId)) return
      setProfile(updated)
      queryClient.setQueryData(['profile', userId], updated)
    },
  })
}
