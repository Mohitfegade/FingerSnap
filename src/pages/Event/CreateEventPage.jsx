import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  MapPin,
  Palette,
  RefreshCw,
  Rocket,
  Save,
  Shield,
  SlidersHorizontal,
} from 'lucide-react'
import { CustomCoverEditor } from '@/components/events/CustomCoverEditor'
import { EventCoverImage } from '@/components/events/EventCoverImage'
import { PublishConfirmModal } from '@/components/events/PublishConfirmModal'
import { PublishSuccessModal } from '@/components/events/PublishSuccessModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Input'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { Modal } from '@/components/ui/Modal'
import { COVER_PREFIX, MODULE_06_MIGRATION_FILE } from '@/constants/media'
import { ROUTES } from '@/constants/routes'
import {
  EVENT_THEME_OPTIONS,
  getDefaultPresetForCategory,
  resolveEventCover,
  toPresetPath,
} from '@/data/coverPresets'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  eventKeys,
  useCreateEvent,
  useEvent,
  usePublishEvent,
  useUpdateEvent,
  useUpdatePublishedEvent,
} from '@/hooks/useEvents'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import {
  EVENT_TYPES,
  eventDraftSchema,
  normalizeEventType,
  normalizePrivacyMode,
  PRIVACY_MODES,
} from '@/schemas/eventDraftSchema'
import { createEventSlug } from '@/services/draftEventService'
import { updateEventCover } from '@/services/mediaService'
import { uploadCoverObject } from '@/services/storageService'
import { mapAuthError } from '@/utils/authErrors'
import { getCategoryLabel, getPublicPrivacyLabel } from '@/utils/eventHelpers'
import { formatEventDate, formatRelativeTime } from '@/utils/formatters'
import { processCoverFile, revokeObjectUrlSafe } from '@/utils/imageProcessor'

const STEPS = [
  { id: 1, title: 'Event details', shortLabel: 'Details', icon: Calendar },
  { id: 2, title: 'Appearance', shortLabel: 'Appearance', icon: Palette },
  { id: 3, title: 'Preferences', shortLabel: 'Preferences', icon: SlidersHorizontal },
]

const STEP_VALIDATION_FIELDS = {
  1: ['title', 'event_type', 'event_date', 'location', 'description'],
  2: ['cover_image_path'],
  3: ['privacy_mode', 'allow_uploads', 'allow_downloads', 'allow_likes', 'require_approval'],
}

const PRIVACY_DESCRIPTIONS = {
  link_and_qr: 'Anyone with the private event link or QR code can open the gallery once live.',
  passcode: 'Not yet available for live publishing. Use Link & QR code only to publish today.',
  approval_required:
    'Not yet available for live publishing. Use Link & QR code only to publish today.',
}

const PERMISSION_OPTIONS = [
  {
    name: 'allow_uploads',
    label: 'Allow guest uploads',
    description:
      'Let invited guests upload photos and permitted videos without an account (Free plan: 30 photos, 0 videos).',
  },
  {
    name: 'allow_downloads',
    label: 'Allow permitted downloads',
    description: 'Allow guests to save gallery photos to their devices.',
  },
  {
    name: 'allow_likes',
    label: 'Allow photo likes',
    description:
      'Saved as a preference — likes and favourites are not yet active on live albums.',
  },
  {
    name: 'require_approval',
    label: 'Require approval before showing',
    description: 'Hold uploaded media for your review before it appears publicly.',
  },
]

function parseStepParam(rawValue) {
  const numeric = Number.parseInt(rawValue || '1', 10)
  if (numeric === 2 || numeric === 3) return numeric
  return 1
}

function getPrivacyLabel(mode) {
  return PRIVACY_MODES.find((opt) => opt.value === mode)?.label || 'Link & QR code only'
}

function getLifecycleErrorMessage(err, fallback) {
  const code = String(err?.code || '')
  const message = String(err?.message || '')
  if (
    code === 'MODULE_04_MIGRATION_REQUIRED' ||
    message.includes('MODULE_04_MIGRATION_REQUIRED')
  ) {
    return 'MODULE_04_MIGRATION_REQUIRED'
  }
  return mapAuthError(err, fallback)
}

export function CreateEventPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { addToast } = useToast()

  const draftIdParam = searchParams.get('draft') || ''
  const activeStep = parseStepParam(searchParams.get('step'))
  const defaultCategory = normalizeEventType(searchParams.get('category') || 'wedding')
  const defaultCoverPath = toPresetPath(getDefaultPresetForCategory(defaultCategory).id)

  const createEvent = useCreateEvent()
  const updateEvent = useUpdateEvent()
  const updatePublishedEvent = useUpdatePublishedEvent()
  const publishEvent = usePublishEvent()

  const {
    data: existingDraft,
    isLoading: isLoadingDraft,
    isError: isDraftLoadError,
    error: draftLoadError,
    refetch: refetchDraft,
  } = useEvent(draftIdParam)

  const [savedDraftId, setSavedDraftId] = useState('')
  const [savedSnapshot, setSavedSnapshot] = useState(null)
  const [lastSavedAt, setLastSavedAt] = useState('')
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [selectedThemeId, setSelectedThemeId] = useState(EVENT_THEME_OPTIONS[0].id)
  const [exitModalOpen, setExitModalOpen] = useState(false)
  const [pendingCover, setPendingCover] = useState(null)

  const [publishModalOpen, setPublishModalOpen] = useState(false)
  const [publishTargetEvent, setPublishTargetEvent] = useState(null)
  const [publishError, setPublishError] = useState('')
  const [publishedSuccessEvent, setPublishedSuccessEvent] = useState(null)

  const saveSeqRef = useRef(0)
  const hydratedKeyRef = useRef('')
  const pendingCoverRef = useRef(null)

  useEffect(() => {
    pendingCoverRef.current = pendingCover
  }, [pendingCover])

  useEffect(() => {
    return () => {
      if (pendingCoverRef.current?.previewUrl) {
        revokeObjectUrlSafe(pendingCoverRef.current.previewUrl)
      }
    }
  }, [])

  const currentRecord =
    savedSnapshot && (!existingDraft || savedSnapshot.id === existingDraft.id)
      ? savedSnapshot
      : existingDraft
  const effectiveStatus = currentRecord?.status || 'draft'
  const isPublished = effectiveStatus === 'published'
  const isArchivedOrExpired = effectiveStatus === 'archived' || effectiveStatus === 'expired'
  const effectiveDraftId = savedDraftId || draftIdParam || currentRecord?.id || ''
  const effectiveLastSavedAt = lastSavedAt || currentRecord?.updated_at || ''

  useDocumentTitle(
    isPublished
      ? 'Edit published event'
      : effectiveDraftId
        ? 'Edit event draft'
        : 'Create event',
    'Set up event details, cover appearance, and guest preferences for your FingerSnap event.',
  )

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    trigger,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(eventDraftSchema),
    mode: 'onTouched',
    defaultValues: {
      title: '',
      description: '',
      event_type: defaultCategory,
      event_date: '',
      location: '',
      cover_image_path: defaultCoverPath,
      privacy_mode: 'link_and_qr',
      allow_uploads: true,
      allow_downloads: true,
      allow_likes: true,
      require_approval: false,
    },
  })

  // Hydrate form from fetched event once per version so background refetches don't wipe edits
  useEffect(() => {
    if (!existingDraft?.id) return
    const key = `${existingDraft.id}:${existingDraft.updated_at || ''}:${existingDraft.status || ''}`
    if (hydratedKeyRef.current === key) return
    hydratedKeyRef.current = key

    reset({
      title: existingDraft.title || '',
      description: existingDraft.description || '',
      event_type: normalizeEventType(existingDraft.event_type),
      event_date: existingDraft.event_date || '',
      location: existingDraft.location || '',
      cover_image_path:
        existingDraft.cover_image_path ||
        toPresetPath(getDefaultPresetForCategory(existingDraft.event_type).id),
      privacy_mode:
        existingDraft.status === 'published'
          ? 'link_and_qr'
          : normalizePrivacyMode(existingDraft.privacy_mode),
      allow_uploads: Boolean(existingDraft.allow_uploads),
      allow_downloads: Boolean(existingDraft.allow_downloads),
      allow_likes: Boolean(existingDraft.allow_likes),
      require_approval: Boolean(existingDraft.require_approval),
    })
  }, [existingDraft, reset])

  const hasUnsavedChanges = isDirty || Boolean(pendingCover)

  // Warn before closing tab/browser window with unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return undefined
    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const watchedValues = useWatch({ control })
  const watchedTitle = watchedValues?.title || ''
  const watchedDescription = watchedValues?.description || ''
  const watchedEventType = watchedValues?.event_type || defaultCategory
  const watchedEventDate = watchedValues?.event_date || ''
  const watchedLocation = watchedValues?.location || ''
  const watchedCoverPath = watchedValues?.cover_image_path || ''
  const watchedPrivacyMode = isPublished
    ? 'link_and_qr'
    : watchedValues?.privacy_mode || 'link_and_qr'
  const watchedAllowUploads = Boolean(watchedValues?.allow_uploads)
  const watchedAllowDownloads = Boolean(watchedValues?.allow_downloads)
  const watchedAllowLikes = Boolean(watchedValues?.allow_likes)
  const watchedRequireApproval = Boolean(watchedValues?.require_approval)

  const resolvedCover = useMemo(
    () => resolveEventCover(watchedCoverPath, watchedEventType),
    [watchedCoverPath, watchedEventType],
  )
  const selectedTheme =
    EVENT_THEME_OPTIONS.find((item) => item.id === selectedThemeId) || EVENT_THEME_OPTIONS[0]
  const slugPreview = currentRecord?.slug || createEventSlug(watchedTitle || 'your-event')
  const categoryLabel = getCategoryLabel(watchedEventType)
  const stepOneLooksComplete =
    watchedTitle.trim().length >= 3 &&
    Boolean(watchedEventDate) &&
    watchedLocation.trim().length >= 2

  const goToStep = (nextStep) => {
    const clamped = Math.min(3, Math.max(1, nextStep))
    const next = new URLSearchParams(searchParams)
    next.set('step', String(clamped))
    setSearchParams(next, { replace: true })
  }

  const handleNextStep = async () => {
    const fieldsToCheck = STEP_VALIDATION_FIELDS[activeStep] || []
    const isValid = fieldsToCheck.length > 0 ? await trigger(fieldsToCheck) : true
    if (!isValid) return
    goToStep(activeStep + 1)
  }

  const handleCoverChange = (nextCoverPath, meta) => {
    if (!nextCoverPath) return
    const isPersisted = Boolean(meta?.persisted)
    setValue('cover_image_path', nextCoverPath, {
      shouldDirty: !isPersisted,
      shouldValidate: true,
    })
    if (isPersisted && currentRecord?.id) {
      setSavedSnapshot({ ...currentRecord, cover_image_path: nextCoverPath })
    }
  }

  const handlePendingCoverChange = (nextPending) => {
    setPendingCover(nextPending || null)
  }

  const handleBackOrCancel = () => {
    if (hasUnsavedChanges) {
      setExitModalOpen(true)
      return
    }
    navigate(effectiveDraftId ? ROUTES.dashboardEventDetail(effectiveDraftId) : ROUTES.dashboardEvents)
  }

  const onInvalid = (fieldErrors) => {
    const stepOneHasError = STEP_VALIDATION_FIELDS[1].some((field) => Boolean(fieldErrors[field]))
    if (stepOneHasError && activeStep !== 1) {
      goToStep(1)
      addToast({
        variant: 'warning',
        title: 'Complete required details first',
        description: 'Check the highlighted fields in Step 1 before continuing.',
      })
    }
  }

  const persistEventValues = async (values, { silentToast = false } = {}) => {
    setSaveError('')
    setIsSaving(true)
    const currentSeq = ++saveSeqRef.current
    const targetDraftId = savedDraftId || draftIdParam || currentRecord?.id || ''

    try {
      const normalizedValues = {
        ...values,
        cover_image_path: values.cover_image_path || defaultCoverPath,
        privacy_mode: isPublished ? 'link_and_qr' : values.privacy_mode,
      }

      let saved
      let uploadedCustomCover = false
      const pendingCoverToUpload = !targetDraftId ? pendingCover : null

      if (targetDraftId && isPublished) {
        saved = await updatePublishedEvent.mutateAsync({
          eventId: targetDraftId,
          values: normalizedValues,
        })
      } else if (targetDraftId) {
        saved = await updateEvent.mutateAsync({
          eventId: targetDraftId,
          values: normalizedValues,
        })
      } else {
        saved = await createEvent.mutateAsync(normalizedValues)
      }

      if (currentSeq !== saveSeqRef.current) return null

      if (pendingCoverToUpload?.file && saved?.id) {
        try {
          const processed = await processCoverFile(pendingCoverToUpload.file, {
            focalX: pendingCoverToUpload.focalX / 100,
            focalY: pendingCoverToUpload.focalY / 100,
          })
          const blob = processed?.blob || processed
          const extension = processed?.extension || 'webp'
          const mimeType = processed?.mimeType || blob?.type || 'image/webp'
          const uploadResult = await uploadCoverObject(saved.id, blob, extension, mimeType)
          const rawPath =
            typeof uploadResult === 'string'
              ? uploadResult
              : uploadResult?.coverPath ||
                uploadResult?.cover_image_path ||
                uploadResult?.path ||
                ''
          const nextCoverPath = rawPath.startsWith(COVER_PREFIX)
            ? rawPath
            : `${COVER_PREFIX}${rawPath}`

          if (rawPath) {
            await updateEventCover(saved.id, nextCoverPath)
            normalizedValues.cover_image_path = nextCoverPath
            saved = { ...saved, cover_image_path: nextCoverPath }
            uploadedCustomCover = true
            if (user?.id) {
              queryClient.setQueryData(eventKeys.detail(user.id, saved.id), saved)
              void queryClient.invalidateQueries({ queryKey: eventKeys.all(user.id) })
            }
          }
        } catch (coverErr) {
          const code = String(coverErr?.code || coverErr?.error_code || '').toUpperCase()
          const msg = String(coverErr?.message || '').toUpperCase()
          const missingMigration =
            code === 'MODULE_06_MIGRATION_REQUIRED' ||
            code === 'PGRST202' ||
            msg.includes('MODULE_06_MIGRATION_REQUIRED')
          addToast({
            variant: 'warning',
            title: 'Draft saved, custom cover not uploaded',
            description: missingMigration
              ? import.meta.env.DEV
                ? `Apply the Module 06 database migration (${MODULE_06_MIGRATION_FILE}) in Supabase to upload custom covers. Your draft is safely saved with a preset cover.`
                : 'Custom cover uploads are temporarily unavailable. Your draft is safely saved with a preset cover.'
              : mapAuthError(
                  coverErr,
                  'Your draft was saved with a preset cover. Open Step 2 to retry uploading your custom cover.',
                ),
          })
        } finally {
          if (pendingCoverToUpload.previewUrl) {
            revokeObjectUrlSafe(pendingCoverToUpload.previewUrl)
          }
          setPendingCover(null)
        }
      }

      hydratedKeyRef.current = `${saved.id}:${saved.updated_at || ''}:${saved.status || ''}`
      setSavedDraftId(saved.id)
      setSavedSnapshot(saved)
      setLastSavedAt(saved.updated_at || new Date().toISOString())
      reset(normalizedValues)

      if (!draftIdParam || draftIdParam !== saved.id) {
        const next = new URLSearchParams(searchParams)
        next.set('draft', saved.id)
        setSearchParams(next, { replace: true })
      }

      if (!silentToast) {
        addToast({
          variant: 'success',
          title: isPublished ? 'Event updated' : targetDraftId ? 'Draft updated' : 'Draft saved',
          description: isPublished
            ? 'Your live event page has been updated.'
            : uploadedCustomCover
              ? 'Stored privately as a draft with your custom cover.'
              : 'Stored privately as a draft in your account.',
        })
      }
      return saved
    } catch (err) {
      if (currentSeq !== saveSeqRef.current) return null
      setSaveError(
        mapAuthError(
          err,
          isPublished
            ? 'Could not update your published event. Your changes are still here — please retry.'
            : 'Could not save your draft. Your changes are still here — please retry.',
        ),
      )
      return null
    } finally {
      if (currentSeq === saveSeqRef.current) {
        setIsSaving(false)
      }
    }
  }

  const onSubmit = async (values) => {
    if (isSaving) return
    await persistEventValues(values)
  }

  const handleSaveAndOpenPublish = async (values) => {
    if (isSaving || isPublished || publishEvent.isPending) return
    let targetEvent = currentRecord

    if (!effectiveDraftId || hasUnsavedChanges || !targetEvent) {
      const saved = await persistEventValues(values, { silentToast: true })
      if (!saved) return
      targetEvent = saved
    }

    setPublishError('')
    setPublishTargetEvent(targetEvent)
    setPublishModalOpen(true)
  }

  const handleConfirmPublish = async () => {
    if (!publishTargetEvent || publishEvent.isPending) return
    setPublishError('')
    try {
      const published = await publishEvent.mutateAsync(publishTargetEvent.id)
      hydratedKeyRef.current = `${published.id}:${published.updated_at || ''}:${published.status || ''}`
      setSavedDraftId(published.id)
      setSavedSnapshot(published)
      setLastSavedAt(published.updated_at || new Date().toISOString())
      setPublishModalOpen(false)
      setPublishedSuccessEvent(published)
    } catch (err) {
      setPublishError(
        getLifecycleErrorMessage(
          err,
          'Could not publish this event right now. Please try again.',
        ),
      )
    }
  }

  const triggerRetrySave = () => {
    void handleSubmit(onSubmit, onInvalid)()
  }

  const triggerPublishFlow = () => {
    void handleSubmit(handleSaveAndOpenPublish, onInvalid)()
  }

  if (draftIdParam && isLoadingDraft) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <LoadingSkeleton className="h-6 w-36 rounded-md" />
        <LoadingSkeleton className="h-10 w-64 rounded-lg" />
        <LoadingSkeleton className="h-14 w-full rounded-2xl" />
        <LoadingSkeleton className="h-96 w-full rounded-2xl" />
      </div>
    )
  }

  if (draftIdParam && (isDraftLoadError || (!isLoadingDraft && !existingDraft))) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface px-6 py-12 text-center">
        <AlertCircle className="mx-auto h-7 w-7 text-error" aria-hidden="true" />
        <h1 className="mt-3 font-[var(--font-heading)] text-xl font-bold text-ink">
          Event unavailable
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {isDraftLoadError
            ? mapAuthError(draftLoadError, 'Could not load this event right now.')
            : 'This event could not be found under your account or may have been deleted.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {isDraftLoadError ? (
            <Button variant="outline" onClick={() => refetchDraft()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          ) : null}
          <Link
            to={ROUTES.dashboardEvents}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-bg-secondary"
          >
            Back to My events
          </Link>
          <Button onClick={() => navigate(ROUTES.createEvent, { replace: true })}>
            Create new draft
          </Button>
        </div>
      </div>
    )
  }

  if (isArchivedOrExpired && currentRecord) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface px-6 py-12 text-center">
        <Lock className="mx-auto h-7 w-7 text-ink-tertiary" aria-hidden="true" />
        <h1 className="mt-3 font-[var(--font-heading)] text-xl font-bold text-ink">
          {effectiveStatus === 'archived'
            ? 'Archived events cannot be edited'
            : 'Expired events cannot be edited'}
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {effectiveStatus === 'archived'
            ? 'Open the event overview to restore it to draft before making changes.'
            : 'This event is past its retention period and remains read-only for reference.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to={ROUTES.dashboardEventDetail(currentRecord.id)}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
          >
            Open event overview
          </Link>
          <Link
            to={ROUTES.dashboardEvents}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-bg-secondary"
          >
            Back to My events
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <button
            type="button"
            onClick={handleBackOrCancel}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {effectiveDraftId ? 'Back to event' : 'Back to events'}
          </button>
          <h1 className="mt-2 font-[var(--font-heading)] text-[clamp(1.65rem,3vw,2.2rem)] font-extrabold leading-tight tracking-[-0.03em] text-ink">
            {isPublished
              ? 'Edit published event'
              : effectiveDraftId
                ? 'Edit event draft'
                : 'Create an event'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {isPublished
              ? 'Updates appear on your live event page. Your URL slug and privacy mode stay locked while published.'
              : 'Drafts save privately to your account and never publish automatically.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPublished ? (
            <Badge variant="success">
              <Globe className="h-3 w-3" aria-hidden="true" />
              Published
            </Badge>
          ) : null}

          {hasUnsavedChanges ? (
            <Badge variant="warning">Unsaved changes</Badge>
          ) : effectiveLastSavedAt ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Saved {formatRelativeTime(effectiveLastSavedAt)}
            </Badge>
          ) : (
            <Badge variant="neutral">
              <Clock className="h-3 w-3" aria-hidden="true" />
              New draft
            </Badge>
          )}

          {effectiveDraftId ? (
            <Link
              to={ROUTES.dashboardEventDetail(effectiveDraftId)}
              className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink"
            >
              View overview
            </Link>
          ) : null}
        </div>
      </header>

      {/* Accessible step progress bar */}
      <nav
        aria-label="Event setup steps"
        className="grid grid-cols-3 gap-2 rounded-2xl border border-line bg-surface p-2"
      >
        {STEPS.map((step) => {
          const Icon = step.icon
          const isCurrent = activeStep === step.id
          const isComplete = step.id === 1 && stepOneLooksComplete && !isCurrent
          return (
            <button
              key={step.id}
              type="button"
              aria-current={isCurrent ? 'step' : undefined}
              onClick={() => goToStep(step.id)}
              className={cn(
                'flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors sm:px-4',
                isCurrent
                  ? 'bg-primary-light text-primary'
                  : 'text-ink-secondary hover:bg-bg-secondary hover:text-ink',
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
                  isCurrent
                    ? 'border-primary bg-primary text-white'
                    : isComplete
                      ? 'border-success/30 bg-[var(--color-success-soft)] text-success'
                      : 'border-line bg-bg-secondary text-ink-tertiary',
                )}
              >
                {isComplete ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.id}
              </span>
              <div className="min-w-0">
                <span className="hidden text-[11px] font-medium opacity-75 sm:block">
                  Step {step.id} of 3
                </span>
                <span className="flex items-center gap-1.5 truncate text-xs font-semibold sm:text-sm">
                  <Icon className="hidden h-3.5 w-3.5 shrink-0 md:inline" aria-hidden="true" />
                  <span className="sm:hidden">{step.shortLabel}</span>
                  <span className="hidden sm:inline">{step.title}</span>
                </span>
              </div>
            </button>
          )
        })}
      </nav>

      {/* Error banner with Retry */}
      {saveError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm text-ink">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
            <p>{saveError}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={triggerRetrySave}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry save
          </Button>
        </div>
      ) : null}

      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit, onInvalid)(event)
        }}
        noValidate
        className="space-y-6"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Primary step panel */}
          <div className="rounded-2xl border border-line bg-surface p-5 sm:p-7 lg:col-span-8">
            {activeStep === 1 ? (
              <div className="space-y-5">
                <div className="border-b border-line pb-4">
                  <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
                    Event details
                  </h2>
                  <p className="mt-1 text-sm text-ink-secondary">
                    {isPublished
                      ? 'Keep your event title, date, location, and welcome note up to date for guests.'
                      : 'Start with the essentials. You can edit any field later before publishing.'}
                  </p>
                </div>

                <Field label="Event title" htmlFor="event-title" error={errors.title?.message}>
                  <Input
                    id="event-title"
                    placeholder="e.g. Ananya & Kabir Sangeet"
                    disabled={isSaving}
                    error={errors.title?.message}
                    {...register('title')}
                  />
                </Field>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <Field
                    label="Event category"
                    htmlFor="event-type"
                    error={errors.event_type?.message}
                  >
                    <Select id="event-type" disabled={isSaving} {...register('event_type')}>
                      {EVENT_TYPES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field
                    label="Event date"
                    htmlFor="event-date"
                    error={errors.event_date?.message}
                  >
                    <Input
                      id="event-date"
                      type="date"
                      disabled={isSaving}
                      error={errors.event_date?.message}
                      {...register('event_date')}
                    />
                  </Field>
                </div>

                <Field
                  label="City or venue"
                  htmlFor="event-location"
                  error={errors.location?.message}
                >
                  <Input
                    id="event-location"
                    placeholder="e.g. Pune, India"
                    disabled={isSaving}
                    error={errors.location?.message}
                    {...register('location')}
                  />
                </Field>

                <Field
                  label="Description (optional)"
                  htmlFor="event-description"
                  hint={`${watchedDescription.length} / 400 characters`}
                  error={errors.description?.message}
                >
                  <Textarea
                    id="event-description"
                    rows={3}
                    maxLength={400}
                    placeholder="Add a short welcome note for guests..."
                    disabled={isSaving}
                    error={errors.description?.message}
                    {...register('description')}
                  />
                </Field>
              </div>
            ) : null}

            {activeStep === 2 ? (
              <div className="space-y-6">
                <div className="border-b border-line pb-4">
                  <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
                    Appearance
                  </h2>
                  <p className="mt-1 text-sm text-ink-secondary">
                    Upload a custom event cover or choose one of 9 curated presets.
                  </p>
                </div>

                <CustomCoverEditor
                  eventId={effectiveDraftId || null}
                  eventType={watchedEventType}
                  value={watchedCoverPath}
                  onChange={handleCoverChange}
                  onPendingCoverChange={handlePendingCoverChange}
                  pendingCover={pendingCover}
                  disabled={isSaving}
                />

                {/* Theme colour swatch selector (preview only — honest micro-note!) */}
                <div className="space-y-3 border-t border-line pt-5">
                  <div>
                    <p className="text-sm font-medium text-ink">Event theme colour</p>
                    <p className="mt-1 text-xs text-ink-tertiary">
                      Accent colour preview only — custom theme colours are not saved with your
                      event yet.
                    </p>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Preview event theme colour"
                    className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                  >
                    {EVENT_THEME_OPTIONS.map((option) => {
                      const active = selectedThemeId === option.id
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setSelectedThemeId(option.id)}
                          className={cn(
                            'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors',
                            active
                              ? 'border-primary bg-primary-light/50 text-ink'
                              : 'border-line bg-bg-secondary text-ink-secondary hover:border-line-strong hover:text-ink',
                          )}
                        >
                          <span
                            className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                            style={{ backgroundColor: option.hex }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-medium">{option.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {activeStep === 3 ? (
              <div className="space-y-6">
                <div className="border-b border-line pb-4">
                  <h2 className="font-[var(--font-heading)] text-lg font-bold text-ink">
                    Preferences &amp; review
                  </h2>
                  <p className="mt-1 text-sm text-ink-secondary">
                    {isPublished
                      ? 'Review your guest permissions and live event settings.'
                      : 'Set privacy defaults and guest permissions, then save your draft or publish when ready.'}
                  </p>
                </div>

                {/* Privacy mode radio cards */}
                <fieldset className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-sm font-medium text-ink">Privacy preference</legend>
                    {isPublished ? (
                      <Badge variant="neutral">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Locked while published
                      </Badge>
                    ) : null}
                  </div>

                  {isPublished ? (
                    <p className="text-xs text-ink-secondary">
                      Unpublish this event to change its privacy mode.
                    </p>
                  ) : null}

                  <div className="space-y-2">
                    {PRIVACY_MODES.map((opt) => {
                      const isSelected = watchedPrivacyMode === opt.value
                      const isDisabled = isSaving || isPublished
                      return (
                        <label
                          key={opt.value}
                          className={cn(
                            'flex items-start gap-3 rounded-xl border px-4 py-3 transition-colors',
                            isDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer',
                            isSelected
                              ? 'border-primary bg-primary-light/45'
                              : 'border-line bg-bg-secondary',
                            !isDisabled && !isSelected && 'hover:border-line-strong',
                          )}
                        >
                          <input
                            type="radio"
                            value={opt.value}
                            disabled={isDisabled}
                            className="mt-0.5 h-4 w-4 accent-[#6C47FF]"
                            {...register('privacy_mode')}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink">
                              {isPublished && opt.value === 'link_and_qr'
                                ? getPublicPrivacyLabel(opt.value)
                                : opt.label}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-secondary">
                              {PRIVACY_DESCRIPTIONS[opt.value]}
                            </p>
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                {/* Guest permissions */}
                <div className="space-y-2.5 border-t border-line pt-5">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
                    <p className="text-sm font-medium text-ink">Guest permissions</p>
                  </div>
                  <p className="text-xs text-ink-tertiary">
                    Stored with your event and enforced automatically as guest media features roll
                    out.
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {PERMISSION_OPTIONS.map((toggle) => (
                      <label
                        key={toggle.name}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-bg-secondary px-3.5 py-3 transition-colors hover:border-line-strong"
                      >
                        <input
                          type="checkbox"
                          disabled={isSaving}
                          className="mt-0.5 h-4 w-4 rounded accent-[#6C47FF]"
                          {...register(toggle.name)}
                        />
                        <div className="min-w-0">
                          <span className="block text-sm font-medium text-ink">
                            {toggle.label}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-ink-secondary">
                            {toggle.description}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Final review summary */}
                <div className="rounded-2xl border border-line bg-bg-secondary p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <h3 className="font-[var(--font-heading)] text-sm font-bold text-ink">
                      Final review
                    </h3>
                    <Badge variant={isPublished ? 'success' : 'neutral'}>
                      {isPublished ? 'Published' : 'Draft'}
                    </Badge>
                  </div>

                  <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                    <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl border border-line bg-surface-muted sm:w-36">
                      {pendingCover?.previewUrl ? (
                        <img
                          src={pendingCover.previewUrl}
                          alt="Staged custom cover preview"
                          style={{
                            objectPosition: `${pendingCover.focalX}% ${pendingCover.focalY}%`,
                          }}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <EventCoverImage
                          coverImagePath={watchedCoverPath}
                          eventType={watchedEventType}
                          alt={
                            watchedCoverPath?.startsWith(COVER_PREFIX)
                              ? 'Custom event cover'
                              : resolvedCover.alt
                          }
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-ink-tertiary">Title</dt>
                        <dd className="mt-0.5 truncate font-semibold text-ink">
                          {watchedTitle.trim() || 'Not added yet'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-tertiary">Category</dt>
                        <dd className="mt-0.5 font-semibold text-ink">{categoryLabel}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-tertiary">Event date</dt>
                        <dd className="mt-0.5 font-semibold text-ink">
                          {watchedEventDate ? formatEventDate(watchedEventDate) : 'Not set'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-tertiary">Location</dt>
                        <dd className="mt-0.5 truncate font-semibold text-ink">
                          {watchedLocation.trim() || 'Not set'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-tertiary">Cover</dt>
                        <dd className="mt-0.5 font-semibold text-ink">
                          {pendingCover?.previewUrl
                            ? 'Custom cover (pending save)'
                            : watchedCoverPath?.startsWith(COVER_PREFIX)
                              ? 'Custom cover'
                              : resolvedCover.label}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-tertiary">Privacy</dt>
                        <dd className="mt-0.5 font-semibold text-ink">
                          {isPublished
                            ? getPublicPrivacyLabel(watchedPrivacyMode)
                            : getPrivacyLabel(watchedPrivacyMode).split(' (')[0]}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {isPublished ? (
                    <p className="mt-3 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-secondary">
                      Your URL slug (<code className="font-mono">/e/{slugPreview}</code>) remains
                      permanently locked so printed QR codes stay valid.
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                    <span className="mr-1 text-xs text-ink-tertiary">Permissions:</span>
                    <Badge variant={watchedAllowUploads ? 'success' : 'neutral'}>
                      Uploads {watchedAllowUploads ? 'on' : 'off'}
                    </Badge>
                    <Badge variant={watchedAllowDownloads ? 'success' : 'neutral'}>
                      Downloads {watchedAllowDownloads ? 'on' : 'off'}
                    </Badge>
                    <Badge variant={watchedAllowLikes ? 'success' : 'neutral'}>
                      Likes {watchedAllowLikes ? 'on' : 'off'}
                    </Badge>
                    <Badge variant={watchedRequireApproval ? 'warning' : 'neutral'}>
                      Approval {watchedRequireApproval ? 'required' : 'off'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="cursor-pointer text-primary hover:underline"
                    >
                      Edit details
                    </button>
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="cursor-pointer text-primary hover:underline"
                    >
                      Change cover
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Live album card preview sidebar */}
          <aside className="lg:col-span-4">
            <div className="sticky top-24 space-y-4">
              <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-subtle)]">
                <div className="h-1.5 w-full" style={{ backgroundColor: selectedTheme.hex }} />
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface-muted">
                  {pendingCover?.previewUrl ? (
                    <img
                      src={pendingCover.previewUrl}
                      alt="Staged custom cover preview"
                      style={{
                        objectPosition: `${pendingCover.focalX}% ${pendingCover.focalY}%`,
                      }}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <EventCoverImage
                      coverImagePath={watchedCoverPath}
                      eventType={watchedEventType}
                      alt={
                        watchedCoverPath?.startsWith(COVER_PREFIX)
                          ? 'Custom event cover'
                          : resolvedCover.alt
                      }
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10" />
                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                    <Badge variant="overlay">{isPublished ? 'Published' : 'Unpublished'}</Badge>
                  </div>
                  <div className="absolute right-3 bottom-3 left-3">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: selectedTheme.hex }}
                    >
                      {categoryLabel}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 p-4">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.06em] text-ink-tertiary uppercase">
                      Album preview
                    </p>
                    <h3 className="mt-1 font-[var(--font-heading)] text-base font-bold text-ink break-words">
                      {watchedTitle.trim() || 'Untitled event draft'}
                    </h3>
                    {watchedDescription.trim() ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                        {watchedDescription.trim()}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5 text-xs text-ink-secondary">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
                      <span>
                        {watchedEventDate ? formatEventDate(watchedEventDate) : 'Date not selected'}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
                      <span className="truncate">{watchedLocation.trim() || 'Venue or city'}</span>
                    </p>
                  </div>

                  <div className="rounded-lg border border-line bg-bg-secondary px-3 py-2">
                    <p className="text-[10px] font-medium tracking-[0.04em] text-ink-tertiary uppercase">
                      {isPublished ? 'Locked live link' : 'Reserved link (not live)'}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-ink-secondary">
                      /e/{slugPreview}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-bg-secondary p-4 text-xs leading-relaxed text-ink-secondary">
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  {isPublished ? (
                    <>
                      <Globe className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                      Published event
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Private draft only
                    </>
                  )}
                </p>
                <p className="mt-1.5">
                  {isPublished
                    ? 'Your URL slug remains permanently locked so printed QR codes stay valid. Guests can join and upload according to your settings and plan limits.'
                    : 'Drafts remain private until you publish. On Step 3 you can review settings and publish to activate your sharing link and QR code.'}
                </p>
              </div>
            </div>
          </aside>
        </div>

        {/* Bottom wizard controls */}
        <div className="flex flex-col-reverse gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {activeStep > 1 ? (
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => goToStep(activeStep - 1)}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled={isSaving}
                onClick={handleBackOrCancel}
              >
                Cancel
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {isPublished ? (
              <Button
                type="submit"
                variant={activeStep === 3 ? 'primary' : 'outline'}
                disabled={isSaving}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save changes'}
              </Button>
            ) : (
              <Button type="submit" variant="outline" disabled={isSaving}>
                <Save className="h-4 w-4" aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save draft'}
              </Button>
            )}

            {activeStep === 3 && !isPublished ? (
              <Button
                type="button"
                disabled={isSaving || publishEvent.isPending}
                onClick={triggerPublishFlow}
              >
                <Rocket className="h-4 w-4" aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Publish event'}
              </Button>
            ) : null}

            {activeStep < 3 ? (
              <Button type="button" disabled={isSaving} onClick={handleNextStep}>
                Next
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      {/* Publish confirmation & success modals */}
      <PublishConfirmModal
        open={publishModalOpen}
        onClose={() => {
          if (!publishEvent.isPending) {
            setPublishError('')
            setPublishModalOpen(false)
          }
        }}
        event={publishTargetEvent}
        onConfirm={handleConfirmPublish}
        isPublishing={publishEvent.isPending}
        errorMessage={publishError}
      />

      <PublishSuccessModal
        open={Boolean(publishedSuccessEvent)}
        onClose={() => setPublishedSuccessEvent(null)}
        event={publishedSuccessEvent}
      />

      {/* Unsaved changes exit modal */}
      <Modal
        open={exitModalOpen}
        onClose={() => setExitModalOpen(false)}
        size="sm"
        title="Leave with unsaved changes?"
        description="Your latest edits have not been saved yet."
      >
        <div className="flex flex-col-reverse justify-end gap-2.5 pt-2 sm:flex-row">
          <Button variant="outline" onClick={() => setExitModalOpen(false)}>
            Stay and keep editing
          </Button>
          <Button
            variant="danger"
            onClick={() =>
              navigate(
                effectiveDraftId
                  ? ROUTES.dashboardEventDetail(effectiveDraftId)
                  : ROUTES.dashboardEvents,
              )
            }
          >
            Discard changes
          </Button>
        </div>
      </Modal>
    </div>
  )
}

export default CreateEventPage
