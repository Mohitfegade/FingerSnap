import { BRAND } from '@/constants/brand'

/**
 * Legacy browser draft helper preserved from Module 01.
 * Allows detecting previously saved local drafts and tracking which drafts
 * have already been explicitly imported into a specific Supabase account.
 */
export function listDraftEvents() {
  try {
    const raw = window.localStorage.getItem(BRAND.storageKeys.draftEvents)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function getImportedDraftMap() {
  try {
    const raw = window.localStorage.getItem(BRAND.storageKeys.importedDraftMap)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function markLocalDraftImported(userId, localDraftId, cloudEventId) {
  if (!userId || !localDraftId || !cloudEventId) return
  const map = getImportedDraftMap()
  const userMap = map[userId] && typeof map[userId] === 'object' ? map[userId] : {}
  map[userId] = {
    ...userMap,
    [localDraftId]: {
      cloudEventId,
      importedAt: new Date().toISOString(),
    },
  }
  try {
    window.localStorage.setItem(BRAND.storageKeys.importedDraftMap, JSON.stringify(map))
  } catch {
    // Ignore storage quota issues
  }
}

export function listUnimportedLocalDraftsForUser(userId) {
  const allLocal = listDraftEvents()
  if (!userId) return allLocal
  const map = getImportedDraftMap()
  const importedForUser = map[userId] || {}
  return allLocal.filter((draft) => !importedForUser[draft.id])
}

export function removeDraftEvent(id) {
  const next = listDraftEvents().filter((item) => item.id !== id)
  try {
    window.localStorage.setItem(BRAND.storageKeys.draftEvents, JSON.stringify(next))
  } catch {
    // Ignore storage errors
  }
  return next
}

export function createEventSlug(name = '') {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/g, '') || 'event-draft'
  )
}
