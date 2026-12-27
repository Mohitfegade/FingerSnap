import { requireSupabase } from '@/services/supabaseClient'
import { COVER_PREFIX } from '@/constants/media'
import { markLocalDraftImported } from '@/services/draftEventService'
import { normalizeEventType, normalizePrivacyMode } from '@/schemas/eventDraftSchema'
import { EVENT_SLUG_REGEX } from '@/utils/eventHelpers'

const EVENT_COLUMNS =
  'id, organiser_id, title, description, slug, event_type, event_date, location, cover_image_path, status, privacy_mode, allow_uploads, allow_downloads, allow_likes, require_approval, created_at, updated_at, published_at, expires_at'

const MAX_SLUG_ATTEMPTS = 4
const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'
const SLUG_SUFFIX_LENGTH = 6
const MAX_SLUG_LENGTH = 64
const MAX_SLUG_BASE_LENGTH = MAX_SLUG_LENGTH - 1 - SLUG_SUFFIX_LENGTH
const MODULE_04_MIGRATION_FILE = '20261226000002_module04_event_publishing.sql'

function randomSlugSuffix(length = SLUG_SUFFIX_LENGTH) {
  const alphabetLength = SLUG_ALPHABET.length
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined

  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const maxUnbiasedByte = 256 - (256 % alphabetLength)
    const buffer = new Uint8Array(length * 2)
    let result = ''

    while (result.length < length) {
      cryptoObj.getRandomValues(buffer)
      for (let i = 0; i < buffer.length && result.length < length; i += 1) {
        if (buffer[i] < maxUnbiasedByte) {
          result += SLUG_ALPHABET[buffer[i] % alphabetLength]
        }
      }
    }

    return result
  }

  let fallback = ''
  for (let i = 0; i < length; i += 1) {
    fallback += SLUG_ALPHABET[Math.floor(Math.random() * alphabetLength)]
  }
  return fallback
}

function buildSlugBase(title = '') {
  const normalized = String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_BASE_LENGTH)
    .replace(/-+$/g, '')

  return normalized || 'event'
}

function makeUniqueSlugCandidate(title) {
  const base = buildSlugBase(title)
  const suffix = randomSlugSuffix(SLUG_SUFFIX_LENGTH)
  return `${base}-${suffix}`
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
        ? `Event publishing requires the Module 04 database migration (${MODULE_04_MIGRATION_FILE}) to be applied in the Supabase SQL Editor.`
        : 'Event publishing is temporarily unavailable. Please try again shortly.',
    )
    wrapped.code = 'MODULE_04_MIGRATION_REQUIRED'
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

function buildEventPayload(values = {}) {
  const coverImagePath =
    typeof values.cover_image_path === 'string' ? values.cover_image_path.trim() : ''

  return {
    title: String(values.title ?? '').trim(),
    description: typeof values.description === 'string' ? values.description.trim() || null : null,
    event_type: normalizeEventType(values.event_type),
    event_date: values.event_date || null,
    location: String(values.location ?? '').trim(),
    cover_image_path: coverImagePath || null,
    privacy_mode: normalizePrivacyMode(values.privacy_mode),
    allow_uploads: Boolean(values.allow_uploads),
    allow_downloads: Boolean(values.allow_downloads),
    allow_likes: Boolean(values.allow_likes),
    require_approval: Boolean(values.require_approval),
  }
}

async function insertDraftWithUniqueSlug(organiserId, basePayload) {
  const client = requireSupabase()
  let lastError = null

  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
    const slug = makeUniqueSlugCandidate(basePayload.title)
    const { data, error } = await client
      .from('events')
      .insert({
        organiser_id: organiserId,
        slug,
        status: 'draft',
        ...basePayload,
      })
      .select(EVENT_COLUMNS)
      .single()

    if (!error) return data
    lastError = error
    if (error.code !== '23505') break
  }

  throw lastError
}

export async function listOrganiserEvents(organiserId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('organiser_id', organiserId)
    .order('updated_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function getOrganiserEventById(eventId, organiserId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('id', eventId)
    .eq('organiser_id', organiserId)
    .maybeSingle()

  if (error) throw error
  return data
}

/**
 * Always inserts with `status: 'draft'` and a 6-character random slug suffix.
 * Retries up to 4 times on slug unique-constraint collision (23505).
 */
export async function createEventDraft(organiserId, values) {
  const basePayload = buildEventPayload(values)
  return insertDraftWithUniqueSlug(organiserId, basePayload)
}

/**
 * Duplicates only permitted metadata fields from an existing event into a brand-new
 * private draft owned by `organiserId`, with a fresh unique slug and `" (Copy)"` title.
 * Never copies `id`, `published_at`, `expires_at`, media, likes, memberships, reports,
 * or entitlements.
 */
export async function duplicateEventDraft(sourceEvent, organiserId) {
  if (!sourceEvent || !organiserId) {
    throw new Error('Source event and organiser are required to duplicate a draft.')
  }

  const baseTitle = String(sourceEvent.title || 'Untitled Event').trim() || 'Untitled Event'
  const duplicateTitle = `${baseTitle.slice(0, 73).trimEnd()} (Copy)`

  const sourceCoverPath =
    typeof sourceEvent.cover_image_path === 'string'
      ? sourceEvent.cover_image_path.trim()
      : ''
  const copiedCoverPath = sourceCoverPath.startsWith(COVER_PREFIX)
    ? null
    : sourceCoverPath || null

  const copiedValues = {
    title: duplicateTitle,
    description: sourceEvent.description ?? '',
    event_type: sourceEvent.event_type,
    event_date: sourceEvent.event_date || null,
    location: String(sourceEvent.location || ''),
    cover_image_path: copiedCoverPath,
    privacy_mode: sourceEvent.privacy_mode,
    allow_uploads: Boolean(sourceEvent.allow_uploads),
    allow_downloads: Boolean(sourceEvent.allow_downloads),
    allow_likes: Boolean(sourceEvent.allow_likes),
    require_approval: Boolean(sourceEvent.require_approval),
  }

  const basePayload = buildEventPayload(copiedValues)
  return insertDraftWithUniqueSlug(organiserId, basePayload)
}

export async function updateEventDraft(eventId, organiserId, values) {
  const client = requireSupabase()
  const payload = buildEventPayload(values)

  const { data, error } = await client
    .from('events')
    .update(payload)
    .eq('id', eventId)
    .eq('organiser_id', organiserId)
    .eq('status', 'draft')
    .select(EVENT_COLUMNS)
    .single()

  if (error) throw error
  return data
}

export async function deleteEventDraft(eventId, organiserId) {
  const client = requireSupabase()
  const { error } = await client
    .from('events')
    .delete()
    .eq('id', eventId)
    .eq('organiser_id', organiserId)
    .eq('status', 'draft')

  if (error) throw error
  return true
}

export async function publishEvent(eventId) {
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before publishing events.',
  )
  const { data, error } = await client.rpc('publish_event', { p_event_id: eventId })
  if (error) throw normalizeRpcError(error)
  return data
}

export async function unpublishEvent(eventId) {
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before unpublishing events.',
  )
  const { data, error } = await client.rpc('unpublish_event', { p_event_id: eventId })
  if (error) throw normalizeRpcError(error)
  return data
}

export async function archiveEvent(eventId) {
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before archiving events.',
  )
  const { data, error } = await client.rpc('archive_event', { p_event_id: eventId })
  if (error) throw normalizeRpcError(error)
  return data
}

export async function restoreEvent(eventId) {
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before restoring events.',
  )
  const { data, error } = await client.rpc('restore_event', { p_event_id: eventId })
  if (error) throw normalizeRpcError(error)
  return data
}

export async function updatePublishedEvent(eventId, values) {
  const client = requireConfiguredClient(
    'Supabase is not configured. Connect Supabase before updating published events.',
  )
  const payload = buildEventPayload(values)
  const { data, error } = await client.rpc('update_published_event', {
    p_event_id: eventId,
    p_title: payload.title,
    p_description: payload.description,
    p_event_type: payload.event_type,
    p_event_date: payload.event_date,
    p_location: payload.location,
    p_cover_image_path: payload.cover_image_path,
    p_allow_uploads: payload.allow_uploads,
    p_allow_downloads: payload.allow_downloads,
    p_allow_likes: payload.allow_likes,
    p_require_approval: payload.require_approval,
  })
  if (error) throw normalizeRpcError(error)
  return data
}

/**
 * Fetches only explicitly safe guest-facing columns for a published,
 * link_and_qr, unexpired event via `public.get_public_event(p_slug)`.
 * Returns `null` immediately for invalid slug formats without querying Supabase.
 */
export async function getPublicEvent(slug) {
  const cleaned = String(slug || '').toLowerCase().trim()
  if (!cleaned || !EVENT_SLUG_REGEX.test(cleaned)) {
    return null
  }

  const client = requireConfiguredClient(
    import.meta.env.DEV
      ? 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to load public events.'
      : 'Event services are temporarily unavailable. Please try again shortly.',
  )
  const { data, error } = await client.rpc('get_public_event', { p_slug: cleaned })
  if (error) throw normalizeRpcError(error)
  return Array.isArray(data) ? data[0] || null : data || null
}

/**
 * Imports a legacy Module 01 browser localStorage draft into the authenticated
 * organiser's Supabase account explicitly, recording the import mapping only
 * after cloud save succeeds so no draft is lost or silently duplicated.
 */
export async function importLocalDraftToCloud(organiserId, localDraft) {
  const mappedValues = {
    title: localDraft.title || localDraft.name || 'Untitled Event Draft',
    description: localDraft.description || '',
    event_type: normalizeEventType(localDraft.event_type || localDraft.category),
    event_date: localDraft.event_date || localDraft.date || '',
    location: localDraft.location || 'India',
    privacy_mode: normalizePrivacyMode(localDraft.privacy_mode || localDraft.privacy),
    allow_uploads: true,
    allow_downloads:
      typeof localDraft.allow_downloads === 'boolean'
        ? localDraft.allow_downloads
        : typeof localDraft.allowDownloads === 'boolean'
          ? localDraft.allowDownloads
          : true,
    allow_likes: true,
    require_approval:
      normalizePrivacyMode(localDraft.privacy_mode || localDraft.privacy) === 'approval_required',
  }

  const created = await createEventDraft(organiserId, mappedValues)
  markLocalDraftImported(organiserId, localDraft.id, created.id)
  return created
}
