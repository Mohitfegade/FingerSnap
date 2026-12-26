/**
 * IndexedDB storage helper for local-only demo uploads in Module 01.
 * Keeps guest demo photos/videos persisted across refreshes in THIS browser only.
 * Not shared between devices — replaced by Supabase Storage / R2 in Module 02+.
 */

const DB_NAME = 'fingersnap_demo_media'
const DB_VERSION = 1
const STORE_NAME = 'uploads'

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable in this browser.'))
      return
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Failed to open local media store.'))
  })
}

export async function saveDemoUpload(record) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => resolve(record)
    tx.onerror = () => reject(tx.error || new Error('Failed to save upload locally.'))
  })
}

export async function listDemoUploads() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const request = tx.objectStore(STORE_NAME).getAll()
    request.onsuccess = () => {
      const rows = Array.isArray(request.result) ? request.result : []
      rows.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())
      resolve(rows)
    }
    request.onerror = () => reject(request.error || new Error('Failed to load local uploads.'))
  })
}

export async function deleteDemoUpload(id) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(id)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error || new Error('Failed to delete local upload.'))
  })
}

export async function clearDemoUploads() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error || new Error('Failed to clear local uploads.'))
  })
}
