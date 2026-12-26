import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MEDIA_LIMITS, MODERATION_STATUS, UPLOAD_TASK_STATUS } from '@/constants/media'
import {
  executeMediaUpload,
  isTransientUploadError,
  releaseUploadReservation,
} from '@/services/uploadService'
import { createObjectUrlSafe, revokeObjectUrlSafe } from '@/utils/imageProcessor'
import { classifyMediaFile, getDuplicateFingerprint } from '@/utils/mediaValidation'

const ACTIVE_STATUSES = new Set([
  UPLOAD_TASK_STATUS.validating,
  UPLOAD_TASK_STATUS.optimising,
  UPLOAD_TASK_STATUS.uploading,
  UPLOAD_TASK_STATUS.finalising,
])

function makeId(prefix = 'upload') {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${prefix}-${cryptoObj.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function getTaskByteSize(task) {
  return Number(task?.optimisedSize || task?.originalSize || task?.file?.size || 0)
}

function computeSummary(tasks, pendingRetryCount = 0) {
  let queued = 0
  let active = 0
  let completed = 0
  let failed = 0
  let cancelled = 0
  let totalBytes = 0
  let weightedBytes = 0
  let hasPendingApproval = false

  for (const task of tasks) {
    const size = getTaskByteSize(task)
    const isCountedInBatchBytes = task.status !== UPLOAD_TASK_STATUS.cancelled

    if (isCountedInBatchBytes) {
      totalBytes += size
    }

    if (task.status === UPLOAD_TASK_STATUS.queued) {
      queued += 1
    } else if (ACTIVE_STATUSES.has(task.status)) {
      active += 1
      if (task.status === UPLOAD_TASK_STATUS.finalising) {
        weightedBytes += size
      } else if (task.status === UPLOAD_TASK_STATUS.uploading && !task.indeterminate) {
        weightedBytes += size * (Math.min(100, Math.max(0, Number(task.progress || 0))) / 100)
      }
    } else if (task.status === UPLOAD_TASK_STATUS.completed) {
      completed += 1
      weightedBytes += size
      if (task.moderationStatus === MODERATION_STATUS.pending) {
        hasPendingApproval = true
      }
    } else if (task.status === UPLOAD_TASK_STATUS.failed) {
      failed += 1
    } else if (task.status === UPLOAD_TASK_STATUS.cancelled) {
      cancelled += 1
    }
  }

  const total = tasks.length
  const activeCount = active + pendingRetryCount
  const overallProgress =
    totalBytes > 0
      ? Math.min(100, Math.round((weightedBytes / totalBytes) * 100))
      : total > 0 && completed === total - cancelled
        ? completed > 0
          ? 100
          : 0
        : 0

  return {
    total,
    queued,
    active: activeCount,
    completed,
    failed,
    cancelled,
    totalBytes,
    overallProgress,
    hasPendingApproval,
  }
}

export function useUploadQueue({
  slug = null,
  eventId = null,
  allowPhotos = true,
  allowVideos = false,
  maxPhotoBytes = MEDIA_LIMITS.maxPhotoBytes,
  maxVideoBytes = MEDIA_LIMITS.maxVideoBytes,
  onItemComplete,
  onBatchComplete,
} = {}) {
  const [tasks, setTasks] = useState([])
  const [notices, setNotices] = useState([])
  const [pendingRetryCount, setPendingRetryCount] = useState(0)

  const tasksRef = useRef([])
  const optionsRef = useRef({
    slug,
    eventId,
    allowPhotos,
    allowVideos,
    maxPhotoBytes,
    maxVideoBytes,
    onItemComplete,
    onBatchComplete,
  })
  const abortControllersRef = useRef(new Map())
  const retryTimersRef = useRef(new Map())
  const pendingRetryIdsRef = useRef(new Set())
  const trackedUrlsRef = useRef(new Set())
  const activeWorkersRef = useRef(0)
  const batchRunningRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    optionsRef.current = {
      slug,
      eventId,
      allowPhotos,
      allowVideos,
      maxPhotoBytes,
      maxVideoBytes,
      onItemComplete,
      onBatchComplete,
    }
  }, [
    slug,
    eventId,
    allowPhotos,
    allowVideos,
    maxPhotoBytes,
    maxVideoBytes,
    onItemComplete,
    onBatchComplete,
  ])

  const commitTasks = useCallback((updater) => {
    const next = typeof updater === 'function' ? updater(tasksRef.current) : updater
    tasksRef.current = next
    if (mountedRef.current) {
      setTasks(next)
    }
    return next
  }, [])

  const updateTask = useCallback(
    (taskId, patch) => {
      commitTasks((prev) =>
        prev.map((task) => {
          if (task.id !== taskId) return task
          const resolvedPatch = typeof patch === 'function' ? patch(task) : patch
          return { ...task, ...resolvedPatch }
        }),
      )
    },
    [commitTasks],
  )

  const revokePreview = useCallback((url) => {
    if (!url) return
    trackedUrlsRef.current.delete(url)
    revokeObjectUrlSafe(url)
  }, [])

  const clearRetryTimer = useCallback((taskId) => {
    const timer = retryTimersRef.current.get(taskId)
    if (timer !== undefined) {
      clearTimeout(timer)
      retryTimersRef.current.delete(taskId)
    }
    if (pendingRetryIdsRef.current.delete(taskId) && mountedRef.current) {
      setPendingRetryCount(pendingRetryIdsRef.current.size)
    }
  }, [])

  const pushNotice = useCallback((type, message) => {
    if (!mountedRef.current || !message) return
    setNotices((prev) => [...prev, { id: makeId('notice'), type, message }])
  }, [])

  const clearNotices = useCallback(() => {
    setNotices([])
  }, [])

  const pumpQueueRef = useRef(null)

  const runTask = useCallback(
    async (taskId) => {
      const existingTask = tasksRef.current.find((t) => t.id === taskId)
      if (!existingTask || existingTask.status !== UPLOAD_TASK_STATUS.queued) return
      if (abortControllersRef.current.has(taskId)) return

      const controller = new AbortController()
      abortControllersRef.current.set(taskId, controller)
      activeWorkersRef.current += 1
      batchRunningRef.current = true

      let scheduledAutoRetry = false

      try {
        const opts = optionsRef.current
        const finalizedItem = await executeMediaUpload({
          task: existingTask,
          slug: opts.slug,
          eventId: opts.eventId,
          allowPhotos: opts.allowPhotos,
          allowVideos: opts.allowVideos,
          maxPhotoBytes: opts.maxPhotoBytes,
          maxVideoBytes: opts.maxVideoBytes,
          abortSignal: controller.signal,
          releaseOnTransientError: false,
          onUpdate: (patch) => {
            if (!mountedRef.current && !controller.signal.aborted) return
            updateTask(taskId, patch)
          },
        })

        const completedTask = tasksRef.current.find((t) => t.id === taskId)
        if (mountedRef.current && completedTask && !controller.signal.aborted) {
          optionsRef.current.onItemComplete?.(finalizedItem, completedTask)
        }
      } catch (error) {
        const latestTask = tasksRef.current.find((t) => t.id === taskId)
        const wasCancelled = controller.signal.aborted || error?.name === 'AbortError'

        if (wasCancelled) {
          if (latestTask?.mediaId) {
            void releaseUploadReservation({
              mediaId: latestTask.mediaId,
              storagePath: latestTask.storagePath,
              thumbnailPath: latestTask.thumbnailPath,
              removeRemoteObjects: true,
            })
          }
          if (mountedRef.current) {
            updateTask(taskId, {
              status: UPLOAD_TASK_STATUS.cancelled,
              progress: 0,
              indeterminate: false,
              error: null,
              mediaId: null,
              storagePath: null,
              thumbnailPath: null,
              hasUploadedMain: false,
              hasUploadedThumb: false,
            })
          }
        } else {
          const transient = isTransientUploadError(error)
          const currentRetries = Number(latestTask?.retryCount || 0)

          if (transient && currentRetries < MEDIA_LIMITS.maxAutoRetries && mountedRef.current) {
            const nextRetryCount = currentRetries + 1
            scheduledAutoRetry = true
            pendingRetryIdsRef.current.add(taskId)
            setPendingRetryCount(pendingRetryIdsRef.current.size)

            updateTask(taskId, {
              status: UPLOAD_TASK_STATUS.queued,
              retryCount: nextRetryCount,
              indeterminate: false,
              error: `Connection interrupted. Retrying (${nextRetryCount}/${MEDIA_LIMITS.maxAutoRetries})…`,
            })

            const delayMs = 1200 * nextRetryCount
            const timerId = setTimeout(() => {
              retryTimersRef.current.delete(taskId)
              pendingRetryIdsRef.current.delete(taskId)
              if (mountedRef.current) {
                setPendingRetryCount(pendingRetryIdsRef.current.size)
                updateTask(taskId, { error: null })
                pumpQueueRef.current?.()
              }
            }, delayMs)
            retryTimersRef.current.set(taskId, timerId)
          } else {
            if (latestTask?.mediaId) {
              await releaseUploadReservation({
                mediaId: latestTask.mediaId,
                storagePath: latestTask.storagePath,
                thumbnailPath: latestTask.thumbnailPath,
                removeRemoteObjects: true,
              })
            }
            if (mountedRef.current) {
              updateTask(taskId, {
                status: UPLOAD_TASK_STATUS.failed,
                indeterminate: false,
                error: error?.message || 'Upload failed. Please try again.',
                mediaId: null,
                storagePath: null,
                thumbnailPath: null,
                hasUploadedMain: false,
                hasUploadedThumb: false,
              })
            }
          }
        }
      } finally {
        abortControllersRef.current.delete(taskId)
        activeWorkersRef.current = Math.max(0, activeWorkersRef.current - 1)

        if (mountedRef.current) {
          pumpQueueRef.current?.()

          if (
            !scheduledAutoRetry &&
            activeWorkersRef.current === 0 &&
            pendingRetryIdsRef.current.size === 0 &&
            batchRunningRef.current
          ) {
            const hasRemainingQueued = tasksRef.current.some(
              (t) => t.status === UPLOAD_TASK_STATUS.queued,
            )
            if (!hasRemainingQueued) {
              batchRunningRef.current = false
              optionsRef.current.onBatchComplete?.(
                computeSummary(tasksRef.current, pendingRetryIdsRef.current.size),
              )
            }
          }
        }
      }
    },
    [updateTask],
  )

  const pumpQueue = useCallback(() => {
    if (!mountedRef.current) return
    while (activeWorkersRef.current < MEDIA_LIMITS.maxConcurrentUploads) {
      const next = tasksRef.current.find(
        (task) =>
          task.status === UPLOAD_TASK_STATUS.queued &&
          !abortControllersRef.current.has(task.id) &&
          !pendingRetryIdsRef.current.has(task.id),
      )
      if (!next) break
      void runTask(next.id)
    }
  }, [runTask])

  useEffect(() => {
    pumpQueueRef.current = pumpQueue
  }, [pumpQueue])

  const addFiles = useCallback(
    (fileList) => {
      const incoming = Array.from(fileList || []).filter(Boolean)
      if (incoming.length === 0) return []

      const existingActive = tasksRef.current.filter(
        (task) =>
          task.status !== UPLOAD_TASK_STATUS.completed &&
          task.status !== UPLOAD_TASK_STATUS.cancelled,
      )
      const remainingSlots = Math.max(0, MEDIA_LIMITS.maxBatchFiles - existingActive.length)

      if (remainingSlots <= 0) {
        pushNotice(
          'warning',
          `You can upload up to ${MEDIA_LIMITS.maxBatchFiles} files per batch. Finish or clear existing items first.`,
        )
        return []
      }

      const existingFingerprints = new Set(
        tasksRef.current
          .filter((task) => task.status !== UPLOAD_TASK_STATUS.cancelled)
          .map((task) => task.fingerprint || getDuplicateFingerprint(task.file)),
      )

      const accepted = []
      let duplicateCount = 0
      let overflowCount = 0

      for (const file of incoming) {
        const fingerprint = getDuplicateFingerprint(file)
        if (existingFingerprints.has(fingerprint)) {
          duplicateCount += 1
          continue
        }

        if (accepted.length >= remainingSlots) {
          overflowCount += 1
          continue
        }

        existingFingerprints.add(fingerprint)
        const mediaType = classifyMediaFile(file)
        const previewUrl = mediaType === 'photo' ? createObjectUrlSafe(file) : null
        if (previewUrl) {
          trackedUrlsRef.current.add(previewUrl)
        }

        accepted.push({
          id: makeId('task'),
          file,
          fingerprint,
          previewUrl,
          mediaType,
          originalSize: Number(file.size || 0),
          optimisedSize: null,
          status: UPLOAD_TASK_STATUS.queued,
          progress: 0,
          indeterminate: false,
          error: null,
          warning: null,
          retryCount: 0,
          mediaId: null,
          storagePath: null,
          thumbnailPath: null,
          hasUploadedMain: false,
          hasUploadedThumb: false,
          moderationStatus: null,
          finalizedItem: null,
        })
      }

      if (duplicateCount > 0) {
        pushNotice(
          'warning',
          duplicateCount === 1
            ? 'Skipped 1 duplicate file already in this batch.'
            : `Skipped ${duplicateCount} duplicate files already in this batch.`,
        )
      }

      if (overflowCount > 0) {
        pushNotice(
          'warning',
          `Added ${accepted.length} file${accepted.length === 1 ? '' : 's'}. Skipped ${overflowCount} because the maximum batch size is ${MEDIA_LIMITS.maxBatchFiles} files.`,
        )
      }

      if (accepted.length > 0) {
        commitTasks((prev) => [...prev, ...accepted])
      }

      return accepted
    },
    [commitTasks, pushNotice],
  )

  const removeTask = useCallback(
    (taskId) => {
      const target = tasksRef.current.find((t) => t.id === taskId)
      if (!target) return

      clearRetryTimer(taskId)
      const controller = abortControllersRef.current.get(taskId)
      if (controller) {
        controller.abort()
      } else if (
        target.mediaId &&
        target.status !== UPLOAD_TASK_STATUS.completed
      ) {
        void releaseUploadReservation({
          mediaId: target.mediaId,
          storagePath: target.storagePath,
          thumbnailPath: target.thumbnailPath,
          removeRemoteObjects: true,
        })
      }

      revokePreview(target.previewUrl)
      commitTasks((prev) => prev.filter((t) => t.id !== taskId))
    },
    [clearRetryTimer, commitTasks, revokePreview],
  )

  const startUploads = useCallback(() => {
    const hasQueued = tasksRef.current.some((t) => t.status === UPLOAD_TASK_STATUS.queued)
    if (!hasQueued) return
    batchRunningRef.current = true
    pumpQueue()
  }, [pumpQueue])

  const cancelTask = useCallback(
    (taskId) => {
      const target = tasksRef.current.find((t) => t.id === taskId)
      if (!target) return

      clearRetryTimer(taskId)
      const controller = abortControllersRef.current.get(taskId)
      if (controller) {
        controller.abort()
        return
      }

      if (
        target.status === UPLOAD_TASK_STATUS.queued ||
        ACTIVE_STATUSES.has(target.status)
      ) {
        if (target.mediaId) {
          void releaseUploadReservation({
            mediaId: target.mediaId,
            storagePath: target.storagePath,
            thumbnailPath: target.thumbnailPath,
            removeRemoteObjects: true,
          })
        }
        updateTask(taskId, {
          status: UPLOAD_TASK_STATUS.cancelled,
          progress: 0,
          indeterminate: false,
          error: null,
          mediaId: null,
          storagePath: null,
          thumbnailPath: null,
          hasUploadedMain: false,
          hasUploadedThumb: false,
        })
      }
    },
    [clearRetryTimer, updateTask],
  )

  const cancelAll = useCallback(() => {
    for (const timer of retryTimersRef.current.values()) {
      clearTimeout(timer)
    }
    retryTimersRef.current.clear()
    pendingRetryIdsRef.current.clear()
    if (mountedRef.current) {
      setPendingRetryCount(0)
    }

    for (const controller of abortControllersRef.current.values()) {
      controller.abort()
    }

    const activeIds = new Set(abortControllersRef.current.keys())
    commitTasks((prev) =>
      prev.map((task) => {
        if (activeIds.has(task.id)) return task
        if (task.status === UPLOAD_TASK_STATUS.queued) {
          if (task.mediaId) {
            void releaseUploadReservation({
              mediaId: task.mediaId,
              storagePath: task.storagePath,
              thumbnailPath: task.thumbnailPath,
              removeRemoteObjects: true,
            })
          }
          return {
            ...task,
            status: UPLOAD_TASK_STATUS.cancelled,
            progress: 0,
            indeterminate: false,
            error: null,
            mediaId: null,
            storagePath: null,
            thumbnailPath: null,
            hasUploadedMain: false,
            hasUploadedThumb: false,
          }
        }
        return task
      }),
    )

    if (activeWorkersRef.current === 0) {
      batchRunningRef.current = false
    }
  }, [commitTasks])

  const retryTask = useCallback(
    (taskId) => {
      const target = tasksRef.current.find((t) => t.id === taskId)
      if (!target) return
      if (
        target.status !== UPLOAD_TASK_STATUS.failed &&
        target.status !== UPLOAD_TASK_STATUS.cancelled
      ) {
        return
      }
      clearRetryTimer(taskId)
      updateTask(taskId, {
        status: UPLOAD_TASK_STATUS.queued,
        progress: 0,
        indeterminate: false,
        error: null,
        retryCount: 0,
      })
      batchRunningRef.current = true
      pumpQueue()
    },
    [clearRetryTimer, pumpQueue, updateTask],
  )

  const retryAllFailed = useCallback(() => {
    let retriedAny = false
    commitTasks((prev) =>
      prev.map((task) => {
        if (task.status !== UPLOAD_TASK_STATUS.failed) return task
        clearRetryTimer(task.id)
        retriedAny = true
        return {
          ...task,
          status: UPLOAD_TASK_STATUS.queued,
          progress: 0,
          indeterminate: false,
          error: null,
          retryCount: 0,
        }
      }),
    )
    if (retriedAny) {
      batchRunningRef.current = true
      pumpQueue()
    }
  }, [clearRetryTimer, commitTasks, pumpQueue])

  const clearCompleted = useCallback(() => {
    commitTasks((prev) => {
      const keep = []
      for (const task of prev) {
        if (
          task.status === UPLOAD_TASK_STATUS.completed ||
          task.status === UPLOAD_TASK_STATUS.cancelled
        ) {
          revokePreview(task.previewUrl)
        } else {
          keep.push(task)
        }
      }
      return keep
    })
  }, [commitTasks, revokePreview])

  useEffect(() => {
    mountedRef.current = true
    const abortControllers = abortControllersRef.current
    const retryTimers = retryTimersRef.current
    const pendingRetryIds = pendingRetryIdsRef.current
    const trackedUrls = trackedUrlsRef.current

    return () => {
      mountedRef.current = false
      for (const timer of retryTimers.values()) {
        clearTimeout(timer)
      }
      retryTimers.clear()
      pendingRetryIds.clear()

      for (const controller of abortControllers.values()) {
        controller.abort()
      }
      abortControllers.clear()

      for (const url of trackedUrls) {
        revokeObjectUrlSafe(url)
      }
      trackedUrls.clear()
    }
  }, [])

  const summary = useMemo(
    () => computeSummary(tasks, pendingRetryCount),
    [tasks, pendingRetryCount],
  )

  const isUploading = summary.active > 0

  return {
    tasks,
    notices,
    clearNotices,
    addFiles,
    removeTask,
    startUploads,
    cancelTask,
    cancelAll,
    retryTask,
    retryAllFailed,
    clearCompleted,
    isUploading,
    summary,
  }
}
