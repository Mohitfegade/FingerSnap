import { requireSupabase } from '@/services/supabaseClient'

const PROFILE_COLUMNS =
  'id, full_name, avatar_url, phone, organisation_name, organiser_type, onboarding_completed, created_at, updated_at'

function deriveFullNameFromUser(user) {
  const meta = user?.user_metadata || {}
  const raw = meta.full_name || meta.name || meta.given_name || ''
  const trimmed = String(raw).trim()
  if (trimmed) return trimmed.slice(0, 80)
  const emailPrefix = String(user?.email || '').split('@')[0] || 'Organiser'
  return emailPrefix.slice(0, 80)
}

export async function getProfileByUserId(userId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  return data
}

/**
 * Ensures an authenticated permanent user always has a corresponding `profiles` row,
 * recovering gracefully if the signup trigger was skipped or delayed.
 */
export async function ensureUserProfile(user) {
  if (!user?.id) return null
  const existing = await getProfileByUserId(user.id)
  if (existing) return existing

  const client = requireSupabase()
  const fallbackName = deriveFullNameFromUser(user)
  const avatarUrl =
    typeof user?.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : typeof user?.user_metadata?.picture === 'string'
        ? user.user_metadata.picture
        : null

  const { error: insertError } = await client
    .from('profiles')
    .upsert(
      {
        id: user.id,
        full_name: fallbackName,
        avatar_url: avatarUrl,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    )

  if (insertError) throw insertError
  return getProfileByUserId(user.id)
}

export async function updateUserProfile(userId, updates) {
  const client = requireSupabase()
  const safePayload = {
    full_name: updates.full_name.trim(),
    phone: updates.phone?.trim() || null,
    organisation_name: updates.organisation_name?.trim() || null,
    organiser_type: updates.organiser_type || null,
  }

  const { data, error } = await client
    .from('profiles')
    .update(safePayload)
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single()

  if (error) throw error
  return data
}
