import { EVENT_TYPES } from '@/schemas/eventDraftSchema'

export const EVENT_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const EVENT_STATUS_META = {
  draft: {
    label: 'Draft',
    badgeVariant: 'neutral',
    description: 'Private draft — unavailable to guests',
  },
  published: {
    label: 'Published',
    badgeVariant: 'success',
    description: 'Live for invited guests',
  },
  archived: {
    label: 'Archived',
    badgeVariant: 'neutral',
    description: 'Stored for reference',
  },
  expired: {
    label: 'Expired',
    badgeVariant: 'warning',
    description: 'Past retention period',
  },
}

function extractFirstWord(value) {
  if (typeof value !== 'string') return ''
  return value.trim().split(/\s+/)[0] || ''
}

export function getFirstName(profile, user) {
  const fromProfile = extractFirstWord(profile?.full_name)
  if (fromProfile) return fromProfile

  const fromMetadata = extractFirstWord(user?.user_metadata?.full_name)
  if (fromMetadata) return fromMetadata

  const emailLocal =
    typeof user?.email === 'string' ? user.email.split('@')[0]?.trim() || '' : ''
  if (emailLocal) return emailLocal

  return 'Organiser'
}

export function getCategoryLabel(eventType) {
  const cleaned = String(eventType || '').trim().toLowerCase().replace(/-/g, '_')
  const match = EVENT_TYPES.find((item) => item.value === cleaned)
  return match ? match.label : 'Other'
}

export function getEventStats(events = []) {
  const list = Array.isArray(events) ? events : []
  return list.reduce(
    (stats, event) => {
      stats.total += 1
      if (event?.status === 'draft') stats.drafts += 1
      else if (event?.status === 'published') stats.published += 1
      else if (event?.status === 'archived') stats.archived += 1
      else if (event?.status === 'expired') stats.expired += 1
      return stats
    },
    { total: 0, drafts: 0, published: 0, archived: 0, expired: 0 },
  )
}

function toTimestamp(value) {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? null : ms
}

function compareDatesDesc(aValue, bValue) {
  const a = toTimestamp(aValue)
  const b = toTimestamp(bValue)
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return b - a
}

function compareDatesAsc(aValue, bValue) {
  const a = toTimestamp(aValue)
  const b = toTimestamp(bValue)
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a - b
}

export function filterAndSortEvents(
  events = [],
  { search = '', status = 'all', sortBy = 'updated_desc' } = {},
) {
  const list = Array.isArray(events) ? events : []
  const query = typeof search === 'string' ? search.trim().toLowerCase() : ''

  const filtered = list.filter((event) => {
    if (status && status !== 'all' && event?.status !== status) {
      return false
    }
    if (!query) return true

    const haystack = [
      event?.title,
      event?.location,
      event?.event_type,
      getCategoryLabel(event?.event_type),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return haystack.includes(query)
  })

  return [...filtered].sort((a, b) => {
    if (sortBy === 'created_desc') {
      return compareDatesDesc(a?.created_at, b?.created_at)
    }
    if (sortBy === 'date_asc') {
      return compareDatesAsc(a?.event_date, b?.event_date)
    }
    if (sortBy === 'title_asc') {
      return String(a?.title || '').localeCompare(String(b?.title || ''), undefined, {
        sensitivity: 'base',
      })
    }
    if (sortBy === 'title_desc') {
      return String(b?.title || '').localeCompare(String(a?.title || ''), undefined, {
        sensitivity: 'base',
      })
    }
    return compareDatesDesc(a?.updated_at || a?.created_at, b?.updated_at || b?.created_at)
  })
}

export function getEventReadiness(event) {
  const titleComplete = typeof event?.title === 'string' && event.title.trim().length >= 3
  const eventTypeComplete = Boolean(
    event?.event_type && EVENT_TYPES.some((item) => item.value === event.event_type),
  )
  const eventDateComplete = Boolean(
    typeof event?.event_date === 'string' && event.event_date.trim().length > 0,
  )
  const locationComplete =
    typeof event?.location === 'string' && event.location.trim().length >= 2
  const descriptionComplete =
    typeof event?.description === 'string' && event.description.trim().length > 0
  const coverComplete = Boolean(
    typeof event?.cover_image_path === 'string' && event.cover_image_path.startsWith('preset:'),
  )
  const privacyComplete = Boolean(event?.privacy_mode)

  return [
    {
      id: 'title',
      label: 'Event title',
      description: 'At least 3 characters so guests recognise your album.',
      complete: titleComplete,
      required: true,
      step: 1,
    },
    {
      id: 'event_type',
      label: 'Event category',
      description: 'Choose the category that best describes this event.',
      complete: eventTypeComplete,
      required: true,
      step: 1,
    },
    {
      id: 'event_date',
      label: 'Event date',
      description: 'Set the scheduled date for your event.',
      complete: eventDateComplete,
      required: true,
      step: 1,
    },
    {
      id: 'location',
      label: 'City or venue',
      description: 'Add a venue name or city (at least 2 characters).',
      complete: locationComplete,
      required: true,
      step: 1,
    },
    {
      id: 'description',
      label: 'Welcome description',
      description: 'Optional short note shown to guests once published.',
      complete: descriptionComplete,
      required: false,
      step: 1,
    },
    {
      id: 'cover',
      label: 'Cover preset',
      description: 'Optional bundled cover preset saved with your draft.',
      complete: coverComplete,
      required: false,
      step: 2,
    },
    {
      id: 'privacy',
      label: 'Privacy preference',
      description: 'Choose how guests will access the album once published.',
      complete: privacyComplete,
      required: false,
      step: 3,
    },
  ]
}

export function getPublicPrivacyLabel(privacyMode) {
  if (privacyMode === 'link_and_qr') return 'Link & QR code only'
  if (privacyMode === 'passcode') return 'Passcode protected'
  if (privacyMode === 'approval_required') return 'Approval required'
  return 'Restricted'
}

export function getPublishBlockers(event) {
  if (!event) {
    return [
      {
        id: 'status',
        label: 'Event status',
        message: 'Event details are unavailable right now.',
        step: null,
      },
    ]
  }

  const blockers = []

  if (event.status !== 'draft') {
    const statusMessage =
      event.status === 'published'
        ? 'This event is already published.'
        : event.status === 'archived'
          ? 'Only draft events can be published. Restore this archived event to draft first.'
          : 'Only draft events can be published.'

    blockers.push({
      id: 'status',
      label: 'Event status',
      message: statusMessage,
      step: null,
    })
  }

  if (typeof event.title !== 'string' || event.title.trim().length < 3) {
    blockers.push({
      id: 'title',
      label: 'Event title',
      message: 'Add an event title with at least 3 characters before publishing.',
      step: 1,
    })
  }

  if (!event.event_type || !EVENT_TYPES.some((item) => item.value === event.event_type)) {
    blockers.push({
      id: 'event_type',
      label: 'Event category',
      message: 'Select a valid event category before publishing.',
      step: 1,
    })
  }

  if (typeof event.event_date !== 'string' || event.event_date.trim().length === 0) {
    blockers.push({
      id: 'event_date',
      label: 'Event date',
      message: 'Set an event date before publishing.',
      step: 1,
    })
  }

  if (typeof event.location !== 'string' || event.location.trim().length < 2) {
    blockers.push({
      id: 'location',
      label: 'City or venue',
      message: 'Add a city or venue location with at least 2 characters before publishing.',
      step: 1,
    })
  }

  if (typeof event.slug !== 'string' || !EVENT_SLUG_REGEX.test(event.slug)) {
    blockers.push({
      id: 'slug',
      label: 'Event URL slug',
      message: 'A valid lowercase URL slug is required before publishing.',
      step: 1,
    })
  }

  if (event.privacy_mode !== 'link_and_qr') {
    blockers.push({
      id: 'privacy_mode',
      label: 'Privacy mode',
      message:
        'PIN-protected and approval-required publishing are not available yet. Switch privacy mode to Link & QR code only on step 3 to publish this event.',
      step: 3,
    })
  }

  return blockers
}
