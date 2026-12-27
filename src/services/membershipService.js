import { requireSupabase } from '@/services/supabaseClient'
import { sanitizeGuestName } from '@/schemas/guestSchema'
import { EVENT_SLUG_REGEX } from '@/utils/eventHelpers'

const MODULE_05_MIGRATION_FILE = '20261226000003_module05_guest_memberships.sql'
const DEFAULT_PARTICIPANT_LIMIT = 25
const MAX_PARTICIPANT_LIMIT = 100

function normalizeSlug(slug) {
  return String(slug || '').toLowerCase().trim()
}

function isValidSlug(slug) {
  return Boolean(slug && EVENT_SLUG_REGEX.test(slug))
}

function normalizeSingleRow(data) {
  return Array.isArray(data) ? data[0] || null : data || null
}

function normalizeRpcError(error) {
  if (!error) return error
  const code = String(error.code || '')
  const message = String(error.message || '')
  const isMissingFunction =
    code === 'PGRST202' ||
    code === '42883' ||
    (code.startsWith('PGRST') && /could not find the function/i.test(message))

  if (isMissingFunction) {
    const wrapped = new Error(
      import.meta.env.DEV
        ? `Event membership requires the Module 05 database migration (${MODULE_05_MIGRATION_FILE}) to be applied in the Supabase SQL Editor.`
        : 'Guest joining is temporarily unavailable. Please try again shortly.',
    )
    wrapped.code = 'MODULE_05_MIGRATION_REQUIRED'
    wrapped.originalCode = code
    wrapped.cause = error
    return wrapped
  }

  return error
}

function requireConfiguredClient(contextMessage) {
  try {
    return requireSupabase()
  } catch (error) {
    const wrapped = new Error(contextMessage || error?.message || 'Supabase is not configured.')
    wrapped.code = 'SUPABASE_UNCONFIGURED'
    wrapped.cause = error
    throw wrapped
  }
}

function createInvalidSlugError() {
  const error = new Error('This event is not available right now.')
  error.code = '22023'
  return error
}

function sanitizeSearchTerm(raw) {
  if (raw === null || raw === undefined) return ''
  return String(raw).replace(/\p{Cc}+/gu, ' ').trim()
}

function clampParticipantLimit(limit) {
  const parsed = Number(limit)
  if (!Number.isFinite(parsed)) return DEFAULT_PARTICIPANT_LIMIT
  return Math.min(MAX_PARTICIPANT_LIMIT, Math.max(1, Math.trunc(parsed)))
}

function clampParticipantOffset(offset) {
  const parsed = Number(offset)
  if (!Number.isFinite(parsed)) return 0
  return Math.max(0, Math.trunc(parsed))
}

/**
 * Joins a published, link_and_qr, unexpired event as the currently signed-in
 * user (anonymous guest or permanent organiser).
 */
export async function joinEvent(slug, displayName) {
  const cleanedSlug = normalizeSlug(slug)
  if (!isValidSlug(cleanedSlug)) {
    throw createInvalidSlugError()
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before joining events.',
  )
  const sanitizedName = sanitizeGuestName(displayName)

  const { data, error } = await client.rpc('join_event', {
    p_slug: cleanedSlug,
    p_display_name: sanitizedName || null,
  })
  if (error) throw normalizeRpcError(error)
  return normalizeSingleRow(data)
}

/**
 * Fetches the signed-in caller's membership record (or owner summary) for a
 * published, link_and_qr, unexpired event. Returns `null` for invalid slugs.
 */
export async function getMyEventMembership(slug) {
  const cleanedSlug = normalizeSlug(slug)
  if (!isValidSlug(cleanedSlug)) {
    return null
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before loading event membership.',
  )
  const { data, error } = await client.rpc('get_my_event_membership', {
    p_slug: cleanedSlug,
  })
  if (error) throw normalizeRpcError(error)
  return normalizeSingleRow(data)
}

/**
 * Updates only `display_name` on the caller's active membership for this event.
 */
export async function updateMyGuestName(slug, displayName) {
  const cleanedSlug = normalizeSlug(slug)
  if (!isValidSlug(cleanedSlug)) {
    throw createInvalidSlugError()
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before updating your display name.',
  )
  const sanitizedName = sanitizeGuestName(displayName)

  const { data, error } = await client.rpc('update_my_guest_name', {
    p_slug: cleanedSlug,
    p_display_name: sanitizedName,
  })
  if (error) throw normalizeRpcError(error)
  return normalizeSingleRow(data)
}

/**
 * Soft-leaves an event for the caller without signing out or deleting history.
 */
export async function leaveEvent(slug) {
  const cleanedSlug = normalizeSlug(slug)
  if (!isValidSlug(cleanedSlug)) {
    return false
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before leaving events.',
  )
  const { data, error } = await client.rpc('leave_event', {
    p_slug: cleanedSlug,
  })
  if (error) throw normalizeRpcError(error)
  return Boolean(data)
}

/**
 * Public aggregate count of active participants for a live event (zero PII).
 * Returns `null` when the slug is invalid or the event is unavailable.
 */
export async function getEventParticipantCount(slug) {
  const cleanedSlug = normalizeSlug(slug)
  if (!isValidSlug(cleanedSlug)) {
    return null
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before loading participant counts.',
  )
  const { data, error } = await client.rpc('get_event_participant_count', {
    p_slug: cleanedSlug,
  })
  if (error) throw normalizeRpcError(error)
  if (data === null || data === undefined) return null

  const count = Number(data)
  return Number.isFinite(count) ? count : null
}

/**
 * Organiser-only participant list for an owned event. Never returns `user_id` or email.
 */
export async function listEventParticipants({
  eventId,
  search = '',
  sort = 'newest',
  limit = DEFAULT_PARTICIPANT_LIMIT,
  offset = 0,
} = {}) {
  if (!eventId) {
    throw new Error('Event ID is required to list participants.')
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before loading participants.',
  )
  const { data, error } = await client.rpc('list_event_participants', {
    p_event_id: eventId,
    p_search: sanitizeSearchTerm(search),
    p_sort: sort === 'oldest' ? 'oldest' : 'newest',
    p_limit: clampParticipantLimit(limit),
    p_offset: clampParticipantOffset(offset),
  })
  if (error) throw normalizeRpcError(error)

  const rows = Array.isArray(data) ? data : []
  return rows.map((row) => ({
    id: row.id,
    display_name: row.display_name,
    role: row.role,
    membership_status: row.membership_status,
    joined_at: row.joined_at,
    updated_at: row.updated_at,
    total_count: Number(row.total_count ?? 0),
  }))
}

/**
 * Organiser-only soft removal of a participant membership row.
 */
export async function removeEventParticipant(eventId, membershipId) {
  if (!eventId || !membershipId) {
    throw new Error('Event ID and membership ID are required to remove a participant.')
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before managing participants.',
  )
  const { data, error } = await client.rpc('remove_event_participant', {
    p_event_id: eventId,
    p_membership_id: membershipId,
  })
  if (error) throw normalizeRpcError(error)
  return Boolean(data)
}

/**
 * Organiser-only restoration of a previously removed participant membership row.
 */
export async function restoreEventParticipant(eventId, membershipId) {
  if (!eventId || !membershipId) {
    throw new Error('Event ID and membership ID are required to restore a participant.')
  }

  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before managing participants.',
  )
  const { data, error } = await client.rpc('restore_event_participant', {
    p_event_id: eventId,
    p_membership_id: membershipId,
  })
  if (error) throw normalizeRpcError(error)
  return Boolean(data)
}
