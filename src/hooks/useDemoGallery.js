import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BRAND } from '@/constants/brand'
import { DEMO_EVENT, DEMO_MEDIA_SEED } from '@/data/demoGallery'
import {
  clearDemoUploads,
  deleteDemoUpload,
  listDemoUploads,
  saveDemoUpload,
} from '@/services/indexedDb'
import { useLocalStorage } from '@/hooks/useLocalStorage'

function readVideoDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    const done = (val) => {
      URL.revokeObjectURL(url)
      resolve(val)
    }
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? Math.round(video.duration) : 0)
    video.onerror = () => done(0)
    video.src = url
  })
}

export function useDemoGallery() {
  const [likedIds, setLikedIds] = useLocalStorage(BRAND.storageKeys.likes, ['ss-01', 'ss-02'])
  const [localUploads, setLocalUploads] = useState([])
  const [isHydrating, setIsHydrating] = useState(true)
  const [storageError, setStorageError] = useState('')
  const objectUrlsRef = useRef(new Set())

  const revokeUrls = useCallback((items) => {
    items.forEach((item) => {
      if (item.src && item.src.startsWith('blob:')) {
        URL.revokeObjectURL(item.src)
        objectUrlsRef.current.delete(item.src)
      }
    })
  }, [])

  // Hydrate persisted local uploads from IndexedDB on mount
  useEffect(() => {
    let active = true
    const urlRegistry = objectUrlsRef.current
    ;(async () => {
      try {
        const records = await listDemoUploads()
        if (!active) return
        const hydrated = records.map((rec) => {
          const url = URL.createObjectURL(rec.blob)
          objectUrlsRef.current.add(url)
          return {
            id: rec.id,
            type: rec.type,
            src: url,
            alt: rec.caption || `Uploaded ${rec.type} by ${rec.contributor}`,
            caption: rec.caption || 'Shared in your local browser demo',
            contributor: rec.contributor,
            contributorRole: 'You (local)',
            likes: 0,
            capturedAt: rec.uploadedAt,
            durationSec: rec.durationSec || 0,
            aspect: rec.aspect || 'landscape',
            fileName: rec.fileName || `fingersnap-${rec.id}`,
            fileSize: rec.fileSize || rec.blob?.size || 0,
            isUserUpload: true,
            isSample: false,
          }
        })
        setLocalUploads(hydrated)
        setStorageError('')
      } catch (err) {
        if (active) {
          setStorageError(err?.message || 'Local browser upload storage is unavailable.')
        }
      } finally {
        if (active) setIsHydrating(false)
      }
    })()

    return () => {
      active = false
      urlRegistry.forEach((url) => URL.revokeObjectURL(url))
      urlRegistry.clear()
    }
  }, [])

  const likedSet = useMemo(() => new Set(Array.isArray(likedIds) ? likedIds : []), [likedIds])

  const allItems = useMemo(() => {
    const combined = [...localUploads, ...DEMO_MEDIA_SEED]
    return combined.map((item) => {
      const isLiked = likedSet.has(item.id)
      return {
        ...item,
        isLiked,
        likeCount: (item.likes || 0) + (isLiked ? 1 : 0),
      }
    })
  }, [localUploads, likedSet])

  const stats = useMemo(() => {
    const uniqueLocalNames = new Set(localUploads.map((item) => item.contributor.toLowerCase()))
    const photoCount = allItems.filter((item) => item.type === 'photo').length
    const videoCount = allItems.filter((item) => item.type === 'video').length
    const favouritesCount = allItems.filter((item) => item.isLiked).length
    return {
      totalMedia: allItems.length,
      photoCount,
      videoCount,
      favouritesCount,
      myUploadsCount: localUploads.length,
      contributors: DEMO_EVENT.baseContributors + uniqueLocalNames.size,
    }
  }, [allItems, localUploads])

  const toggleLike = useCallback(
    (id) => {
      setLikedIds((prev) => {
        const list = Array.isArray(prev) ? prev : []
        return list.includes(id) ? list.filter((itemId) => itemId !== id) : [...list, id]
      })
    },
    [setLikedIds],
  )

  const addLocalUpload = useCallback(async ({ file, uploaderName, caption }) => {
    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name || '')
    const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const uploadedAt = new Date().toISOString()
    const durationSec = isVideo ? await readVideoDuration(file) : 0

    const record = {
      id,
      type: isVideo ? 'video' : 'photo',
      blob: file,
      fileName: file.name,
      fileSize: file.size,
      contributor: uploaderName.trim(),
      caption: caption?.trim() || '',
      uploadedAt,
      durationSec,
      aspect: isVideo ? 'wide' : 'landscape',
    }

    await saveDemoUpload(record)
    const objectUrl = URL.createObjectURL(file)
    objectUrlsRef.current.add(objectUrl)

    const hydratedItem = {
      id: record.id,
      type: record.type,
      src: objectUrl,
      alt: record.caption || `Uploaded ${record.type} by ${record.contributor}`,
      caption: record.caption || 'Shared in your local browser demo',
      contributor: record.contributor,
      contributorRole: 'You (local)',
      likes: 0,
      capturedAt: record.uploadedAt,
      durationSec: record.durationSec,
      aspect: record.aspect,
      fileName: record.fileName,
      fileSize: record.fileSize,
      isUserUpload: true,
      isSample: false,
    }

    setLocalUploads((prev) => [hydratedItem, ...prev])
    return hydratedItem
  }, [])

  const addLocalUploads = useCallback(
    async ({ files, uploaderName, caption, shouldAbort }) => {
      const saved = []
      for (const file of files) {
        if (shouldAbort?.()) break
        const item = await addLocalUpload({ file, uploaderName, caption })
        saved.push(item)
      }
      return saved
    },
    [addLocalUpload],
  )

  const removeLocalUpload = useCallback(
    async (id) => {
      await deleteDemoUpload(id)
      setLocalUploads((prev) => {
        const removed = prev.filter((item) => item.id === id)
        revokeUrls(removed)
        return prev.filter((item) => item.id !== id)
      })
      setLikedIds((prev) => (Array.isArray(prev) ? prev.filter((itemId) => itemId !== id) : []))
    },
    [revokeUrls, setLikedIds],
  )

  const resetDemo = useCallback(async () => {
    try {
      await clearDemoUploads()
    } catch {
      // Proceed resetting likes even if IndexedDB is unavailable
    }
    revokeUrls(localUploads)
    setLocalUploads([])
    setLikedIds([])
  }, [localUploads, revokeUrls, setLikedIds])

  return {
    items: allItems,
    stats,
    isHydrating,
    storageError,
    toggleLike,
    addLocalUpload,
    addLocalUploads,
    removeLocalUpload,
    resetDemo,
  }
}
