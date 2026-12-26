import { ROUTES } from '@/constants/routes'
import { getAppOrigin, isGoogleAuthConfigured, requireSupabase } from '@/services/supabaseClient'
import { getSafeReturnPath } from '@/utils/safeRedirect'

function buildRedirectUrl(path, returnTo) {
  const origin = getAppOrigin()
  const safeReturn = returnTo ? getSafeReturnPath(returnTo, ROUTES.dashboard) : null
  const url = new URL(`${origin}${path}`)
  if (safeReturn) {
    url.searchParams.set('returnTo', safeReturn)
  }
  return url.toString()
}

export function isPermanentUser(user) {
  if (!user) return false
  return user.is_anonymous !== true
}

export async function signUpWithEmail({ fullName, email, password, returnTo }) {
  const client = requireSupabase()
  const emailRedirectTo = buildRedirectUrl(ROUTES.authCallback, returnTo)

  const { data, error } = await client.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      emailRedirectTo,
      data: {
        full_name: fullName.trim(),
      },
    },
  })

  if (error) throw error
  return data
}

export async function signInWithEmail({ email, password }) {
  const client = requireSupabase()
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  if (error) throw error
  return data
}

export async function signInWithGoogle({ returnTo } = {}) {
  if (!isGoogleAuthConfigured()) {
    throw new Error('Google sign-in is not enabled on this environment yet.')
  }
  const client = requireSupabase()
  const redirectTo = buildRedirectUrl(ROUTES.authCallback, returnTo)

  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  })

  if (error) throw error
  return data
}

export async function resendVerificationEmail({ email, returnTo }) {
  const client = requireSupabase()
  const emailRedirectTo = buildRedirectUrl(ROUTES.authCallback, returnTo)
  const { data, error } = await client.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: {
      emailRedirectTo,
    },
  })
  if (error) throw error
  return data
}

export async function sendPasswordResetEmail(email) {
  const client = requireSupabase()
  const redirectTo = `${getAppOrigin()}${ROUTES.resetPassword}`
  const { data, error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
  })
  if (error) throw error
  return data
}

export async function updateUserPassword(newPassword) {
  const client = requireSupabase()
  const { data, error } = await client.auth.updateUser({
    password: newPassword,
  })
  if (error) throw error
  return data
}

export async function signOutSession() {
  const client = requireSupabase()
  const { error } = await client.auth.signOut()
  if (error) throw error
}

export async function exchangeAuthCodeForSession(code) {
  const client = requireSupabase()
  const { data, error } = await client.auth.exchangeCodeForSession(code)
  if (error) throw error
  return data
}
