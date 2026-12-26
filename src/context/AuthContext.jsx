import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AuthContext } from '@/context/authContextObject'
import {
  isPermanentUser as checkIsPermanentUser,
  resendVerificationEmail,
  sendPasswordResetEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutSession,
  signUpWithEmail,
  updateUserPassword,
} from '@/services/authService'
import { isAnonymousUser } from '@/services/guestAuthService'
import { ensureUserProfile } from '@/services/profileService'
import { clearSignedUrlCache } from '@/services/storageService'
import { isBackendConfigured, supabase } from '@/services/supabaseClient'
import { mapAuthError } from '@/utils/authErrors'

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [isInitializing, setIsInitializing] = useState(() => isBackendConfigured())
  const [isProfileLoading, setIsProfileLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const [isRecoverySession, setIsRecoverySession] = useState(false)

  // Track latest user ID to prevent stale async profile fetches overwriting newer state
  const activeUserIdRef = useRef(null)
  const lastFetchedProfileUserIdRef = useRef(null)

  const clearPrivateQueries = useCallback(() => {
    clearSignedUrlCache()
    queryClient.removeQueries({ queryKey: ['organiser-events'] })
    queryClient.removeQueries({ queryKey: ['organiser-event'] })
    queryClient.removeQueries({ queryKey: ['event-participants'] })
    queryClient.removeQueries({ queryKey: ['profile'] })
    queryClient.removeQueries({ queryKey: ['event-membership'] })
    queryClient.removeQueries({ queryKey: ['event-media-usage'] })
    queryClient.removeQueries({ queryKey: ['event-gallery-media'] })
    queryClient.removeQueries({ queryKey: ['event-my-uploads'] })
    queryClient.removeQueries({ queryKey: ['organiser-event-media'] })
  }, [queryClient])

  const loadProfileForUser = useCallback(async (nextUser, { force = false } = {}) => {
    // Anonymous guests do not have organiser profile rows.
    if (!nextUser?.id || !checkIsPermanentUser(nextUser)) {
      setProfile(null)
      setIsProfileLoading(false)
      lastFetchedProfileUserIdRef.current = null
      return null
    }
    if (!force && lastFetchedProfileUserIdRef.current === nextUser.id) {
      return null
    }

    setIsProfileLoading(true)
    try {
      const record = await ensureUserProfile(nextUser)
      if (activeUserIdRef.current === nextUser.id) {
        setProfile(record)
        lastFetchedProfileUserIdRef.current = nextUser.id
      }
      return record
    } catch (err) {
      if (activeUserIdRef.current === nextUser.id) {
        setAuthError(mapAuthError(err, 'Could not load your profile details.'))
      }
      return null
    } finally {
      if (activeUserIdRef.current === nextUser.id) {
        setIsProfileLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!supabase) {
      return undefined
    }

    let mounted = true
    let profileTimerId = null

    const applySession = (nextSession, eventType = null) => {
      if (!mounted) return

      const nextUser = nextSession?.user ?? null
      const previousUserId = activeUserIdRef.current
      const nextUserId = nextUser?.id ?? null

      // Clear cached organiser and guest membership data whenever user signs out or switches accounts
      if (previousUserId && previousUserId !== nextUserId) {
        clearPrivateQueries()
        setProfile(null)
        setIsProfileLoading(false)
        lastFetchedProfileUserIdRef.current = null
      }

      activeUserIdRef.current = nextUserId
      setSession(nextSession ?? null)
      setUser(nextUser)

      if (eventType === 'PASSWORD_RECOVERY') {
        setIsRecoverySession(true)
      } else if (eventType === 'SIGNED_OUT') {
        setIsRecoverySession(false)
        setProfile(null)
        setIsProfileLoading(false)
        lastFetchedProfileUserIdRef.current = null
        clearPrivateQueries()
      }

      if (nextUser && checkIsPermanentUser(nextUser)) {
        // Defer profile query cleanly off the synchronous auth callback tick
        if (profileTimerId !== null) {
          window.clearTimeout(profileTimerId)
        }
        profileTimerId = window.setTimeout(() => {
          profileTimerId = null
          if (mounted && activeUserIdRef.current === nextUser.id) {
            void loadProfileForUser(nextUser, { force: eventType === 'SIGNED_IN' })
          }
        }, 0)
      } else {
        if (profileTimerId !== null) {
          window.clearTimeout(profileTimerId)
          profileTimerId = null
        }
        setProfile(null)
        setIsProfileLoading(false)
        lastFetchedProfileUserIdRef.current = null
      }
    }

    ;(async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (!mounted) return
        if (error) {
          setAuthError(mapAuthError(error))
        } else {
          applySession(data.session, null)
        }
      } catch (err) {
        if (mounted) {
          setAuthError(mapAuthError(err))
        }
      } finally {
        if (mounted) {
          setIsInitializing(false)
        }
      }
    })()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return
      applySession(nextSession, event)
      if (mounted) {
        setIsInitializing(false)
      }
    })

    return () => {
      mounted = false
      if (profileTimerId !== null) {
        window.clearTimeout(profileTimerId)
      }
      subscription.unsubscribe()
    }
  }, [clearPrivateQueries, loadProfileForUser])

  const refreshProfile = useCallback(async () => {
    if (!user || !checkIsPermanentUser(user)) return null
    return loadProfileForUser(user, { force: true })
  }, [user, loadProfileForUser])

  const signIn = useCallback(async (credentials) => {
    setAuthError('')
    return signInWithEmail(credentials)
  }, [])

  const signUp = useCallback(async (payload) => {
    setAuthError('')
    return signUpWithEmail(payload)
  }, [])

  const signInGoogle = useCallback(async (options) => {
    setAuthError('')
    return signInWithGoogle(options)
  }, [])

  const signOut = useCallback(async () => {
    setAuthError('')
    try {
      await signOutSession()
    } finally {
      activeUserIdRef.current = null
      lastFetchedProfileUserIdRef.current = null
      setSession(null)
      setUser(null)
      setProfile(null)
      setIsRecoverySession(false)
      clearPrivateQueries()
    }
  }, [clearPrivateQueries])

  const clearRecoveryFlag = useCallback(() => {
    setIsRecoverySession(false)
  }, [])

  const hasAnySession = Boolean(session && user)
  const isAnonymousGuest = Boolean(hasAnySession && isAnonymousUser(user))
  const isPermanentUser = Boolean(hasAnySession && checkIsPermanentUser(user))
  const isAuthenticated = isPermanentUser
  const canAccessDashboard = isPermanentUser
  const isAuthLoading = isInitializing
  const isConfigured = isBackendConfigured()

  const value = useMemo(
    () => ({
      user,
      session,
      profile,
      isConfigured,
      isAuthenticated,
      isAnonymousGuest,
      isPermanentUser,
      canAccessDashboard,
      hasAnySession,
      isInitializing,
      isAuthLoading,
      isProfileLoading,
      isRecoverySession,
      authError,
      setAuthError,
      setProfile,
      refreshProfile,
      signIn,
      signUp,
      signInGoogle,
      signOut,
      resendVerification: resendVerificationEmail,
      sendPasswordReset: sendPasswordResetEmail,
      updatePassword: updateUserPassword,
      clearRecoveryFlag,
    }),
    [
      user,
      session,
      profile,
      isConfigured,
      isAuthenticated,
      isAnonymousGuest,
      isPermanentUser,
      canAccessDashboard,
      hasAnySession,
      isInitializing,
      isAuthLoading,
      isProfileLoading,
      isRecoverySession,
      authError,
      refreshProfile,
      signIn,
      signUp,
      signInGoogle,
      signOut,
      clearRecoveryFlag,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
