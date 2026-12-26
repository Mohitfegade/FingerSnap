import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Calendar, MapPin, Upload, Users } from 'lucide-react'
import { EventUnavailableState } from '@/components/public/EventUnavailableState'
import { GuestAlbumShell } from '@/components/public/GuestAlbumShell'
import { GuestIdentityMenu } from '@/components/public/GuestIdentityMenu'
import { JoinEventSheet } from '@/components/public/JoinEventSheet'
import { GuestUploadSheet } from '@/components/upload/GuestUploadSheet'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useEventUsage } from '@/hooks/useEventMedia'
import { useEventMembership, useParticipantCount } from '@/hooks/useEventMembership'
import { usePublicEvent } from '@/hooks/useEvents'
import { useJoinEvent, useLeaveEvent, useUpdateGuestName } from '@/hooks/useJoinEvent'
import { useResolvedCover } from '@/hooks/useResolvedCover'
import { useToast } from '@/hooks/useToast'
import { mapAuthError } from '@/utils/authErrors'
import { getCategoryLabel } from '@/utils/eventHelpers'
import { formatEventDate } from '@/utils/formatters'

function isConfigError(error) {
  if (!error) return false
  const code = String(error?.code || '').toUpperCase()
  const message = String(error?.message || '')

  return (
    code === 'MODULE_04_MIGRATION_REQUIRED' ||
    code === 'SUPABASE_UNCONFIGURED' ||
    code === 'BACKEND_UNCONFIGURED' ||
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('MODULE_04_MIGRATION_REQUIRED') ||
    /supabase is not configured/i.test(message)
  )
}

function isModule06MigrationError(error) {
  if (!error) return false
  const code = String(error?.code || '').toUpperCase()
  const message = String(error?.message || '')
  return (
    code === 'MODULE_06_MIGRATION_REQUIRED' ||
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('MODULE_06_MIGRATION_REQUIRED') ||
    /module 06 database migration/i.test(message)
  )
}

function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return isOnline
}

function PublicEventSkeleton() {
  return (
    <div className="flex-1 bg-bg" aria-busy="true" aria-label="Loading event gallery">
      <div className="relative h-[300px] w-full overflow-hidden bg-surface-muted sm:h-[360px] lg:h-[420px]">
        <LoadingSkeleton className="h-full w-full rounded-none" />
        <Container className="absolute inset-0 flex flex-col justify-end py-7 sm:py-9">
          <LoadingSkeleton className="h-6 w-24 rounded-full bg-surface/70" />
          <LoadingSkeleton className="mt-3 h-10 w-64 max-w-[85%] rounded-xl bg-surface/70 sm:h-12 sm:w-96" />
          <div className="mt-3 flex flex-wrap gap-3">
            <LoadingSkeleton className="h-4 w-28 rounded-md bg-surface/65" />
            <LoadingSkeleton className="h-4 w-36 rounded-md bg-surface/65" />
          </div>
        </Container>
      </div>

      <div className="border-b border-line bg-surface">
        <Container className="flex min-h-14 items-center justify-between gap-3 py-2.5">
          <LoadingSkeleton className="h-5 w-24 rounded-full" />
          <LoadingSkeleton className="h-9 w-28 rounded-lg" />
        </Container>
      </div>

      <Container className="space-y-8 py-8 sm:py-10">
        <div className="max-w-2xl space-y-2.5">
          <LoadingSkeleton className="h-4 w-full rounded-md" />
          <LoadingSkeleton className="h-4 w-4/5 rounded-md" />
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <LoadingSkeleton className="h-5 w-28 rounded-md" />
            <LoadingSkeleton className="h-5 w-44 rounded-full" />
          </div>
          <LoadingSkeleton className="h-64 w-full rounded-2xl sm:h-72" />
        </div>
      </Container>
    </div>
  )
}

export function PublicEventPage() {
  const { slug } = useParams()
  const isOnline = useOnlineStatus()
  const { hasAnySession, isAuthLoading } = useAuth()
  const { addToast } = useToast()

  const { data: event, isLoading, isError, error, refetch } = usePublicEvent(slug)
  const { data: participantCount } = useParticipantCount(slug)
  const membershipQuery = useEventMembership(slug)
  const joinMutation = useJoinEvent(slug)
  const updateNameMutation = useUpdateGuestName(slug)
  const leaveMutation = useLeaveEvent(slug)

  const pendingActionRef = useRef(null)
  const [failedCoverSrc, setFailedCoverSrc] = useState(null)
  const [joinSheetOpen, setJoinSheetOpen] = useState(false)
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false)
  const [joinError, setJoinError] = useState('')

  const membership = hasAnySession ? (membershipQuery?.data ?? null) : null
  const isMembershipLoading = Boolean(hasAnySession && (membershipQuery?.isLoading || isAuthLoading))
  const membershipStatus = membership?.membership_status || null
  const isActiveMember = membershipStatus === 'active'
  const isRemoved = membershipStatus === 'removed'
  const isOwnerPreview = Boolean(membership?.is_owner) && !isActiveMember

  const cover = useResolvedCover(event?.cover_image_path, event?.event_type)

  const usageQuery = useEventUsage({
    slug,
    enabled: Boolean(hasAnySession && (isActiveMember || isOwnerPreview)),
  })
  const usage = usageQuery?.data ?? null
  const isModule06Missing = Boolean(usageQuery?.isError && isModule06MigrationError(usageQuery.error))
  const allowVideos = Number(usage?.video_limit) > 0

  useDocumentTitle(
    event?.title || 'Event gallery',
    'View a shared event album on FingerSnap.',
  )

  const handleRetry = useCallback(() => {
    if (typeof refetch === 'function') {
      refetch()
    }
  }, [refetch])

  const handleOpenJoin = useCallback(() => {
    setJoinError('')
    setJoinSheetOpen(true)
  }, [])

  const handleCloseJoin = useCallback(() => {
    if (joinMutation.isPending) return
    pendingActionRef.current = null
    setJoinSheetOpen(false)
    setJoinError('')
  }, [joinMutation.isPending])

  const eventAllowsUploads = Boolean(event?.allow_uploads)

  const handleRequestUpload = useCallback(() => {
    if (isActiveMember || isOwnerPreview) {
      if (isModule06Missing) return
      if (!isOwnerPreview && !eventAllowsUploads) return
      setUploadSheetOpen(true)
      return
    }
    if (isRemoved) return
    pendingActionRef.current = 'upload'
    setJoinError('')
    setJoinSheetOpen(true)
  }, [eventAllowsUploads, isActiveMember, isModule06Missing, isOwnerPreview, isRemoved])

  const handleJoin = useCallback(
    async (displayName) => {
      setJoinError('')
      try {
        const joinedMembership = await joinMutation.mutateAsync(displayName)
        const savedName = joinedMembership?.display_name || displayName || 'Guest'
        const pendingAction = pendingActionRef.current
        pendingActionRef.current = null
        setJoinSheetOpen(false)
        addToast({
          variant: 'success',
          title: 'You joined this event',
          description: `Welcome, ${savedName}.`,
        })
        if (pendingAction === 'upload' && eventAllowsUploads) {
          setUploadSheetOpen(true)
        }
      } catch (err) {
        setJoinError(
          mapAuthError(err, "We couldn't join this event right now. Please try again."),
        )
      }
    },
    [addToast, eventAllowsUploads, joinMutation],
  )

  const handleUpdateName = useCallback(
    async (displayName) => {
      await updateNameMutation.mutateAsync(displayName)
      addToast({
        variant: 'success',
        title: 'Display name updated',
      })
    },
    [addToast, updateNameMutation],
  )

  const handleLeave = useCallback(async () => {
    await leaveMutation.mutateAsync()
    setUploadSheetOpen(false)
    addToast({
      variant: 'info',
      title: 'You left this event',
      description: 'You can rejoin anytime from this link.',
    })
  }, [addToast, leaveMutation])

  const handleUploadComplete = useCallback(() => {
    if (typeof usageQuery?.refetch === 'function') {
      usageQuery.refetch()
    }
  }, [usageQuery])

  if (!event && !isOnline) {
    return <EventUnavailableState variant="offline" onRetry={handleRetry} />
  }

  if (isLoading) {
    return <PublicEventSkeleton />
  }

  if (isError) {
    if (isConfigError(error)) {
      return <EventUnavailableState variant="config" />
    }
    return (
      <EventUnavailableState
        variant={isOnline ? 'network' : 'offline'}
        onRetry={handleRetry}
      />
    )
  }

  if (!event) {
    return <EventUnavailableState variant="unavailable" />
  }

  const categoryLabel = getCategoryLabel(event.event_type)
  const formattedDate = event.event_date ? formatEventDate(event.event_date) : ''
  const showCoverImage = Boolean(cover?.src) && failedCoverSrc !== cover.src
  const description = typeof event.description === 'string' ? event.description.trim() : ''

  const hasParticipantCount =
    typeof participantCount === 'number' && Number.isFinite(participantCount) && participantCount >= 0
  const participantLabel = hasParticipantCount
    ? participantCount === 1
      ? '1 joined'
      : `${participantCount} joined`
    : ''

  const canUploadFromBar =
    !isModule06Missing && ((isActiveMember && Boolean(event.allow_uploads)) || isOwnerPreview)
  const uploadButtonLabel = allowVideos ? 'Upload photos & videos' : 'Upload photos'

  return (
    <div id="public-event-top" className="flex-1 bg-bg scroll-mt-16">
      {/* Full-width photography-led event hero */}
      <section className="relative flex min-h-[280px] flex-col justify-between overflow-hidden bg-[#101014] sm:min-h-[340px] lg:min-h-[400px]">
        {showCoverImage ? (
          <img
            src={cover.src}
            alt={cover.alt || event.title}
            className="absolute inset-0 h-full w-full object-cover object-[50%_22%]"
            loading="eager"
            fetchPriority="high"
            onError={() => setFailedCoverSrc(cover.src)}
          />
        ) : null}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101014]/92 via-[#101014]/45 to-[#101014]/25"
        />

        <Container className="relative z-10 flex flex-1 flex-col justify-between py-6 sm:py-8 lg:py-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="overlay">{categoryLabel}</Badge>
          </div>

          <div className="max-w-3xl pt-12 sm:pt-18">
            <h1 className="font-[var(--font-heading)] text-[clamp(1.85rem,4.5vw,3.25rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-white break-words">
              {event.title}
            </h1>

            {formattedDate || event.location ? (
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/85 sm:text-[0.9375rem]">
                {formattedDate ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 shrink-0 text-white/75" aria-hidden="true" />
                    <span>{formattedDate}</span>
                  </span>
                ) : null}
                {event.location ? (
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0 text-white/75" aria-hidden="true" />
                    <span className="break-words">{event.location}</span>
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </Container>
      </section>

      {/* Compact guest participation bar below hero */}
      <div className="border-b border-line bg-surface">
        <Container className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2.5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2">
            {hasParticipantCount ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-ink-secondary">
                <Users className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
                <span>{participantLabel}</span>
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {isMembershipLoading ? (
              <LoadingSkeleton className="h-9 w-28 rounded-full" />
            ) : isActiveMember ? (
              <>
                {canUploadFromBar ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleRequestUpload}
                    className="hidden sm:inline-flex"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{uploadButtonLabel}</span>
                  </Button>
                ) : null}
                <GuestIdentityMenu
                  eventTitle={event.title}
                  membership={membership}
                  onUpdateName={handleUpdateName}
                  onLeave={handleLeave}
                  isUpdating={updateNameMutation.isPending}
                  isLeaving={leaveMutation.isPending}
                />
              </>
            ) : isOwnerPreview ? (
              <>
                {canUploadFromBar ? (
                  <Button type="button" size="sm" onClick={handleRequestUpload}>
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{uploadButtonLabel}</span>
                  </Button>
                ) : null}
                <Badge variant="primary" className="px-3 py-1 text-xs font-medium">
                  Organiser preview
                </Badge>
              </>
            ) : isRemoved ? (
              <Badge variant="neutral" className="px-3 py-1 text-xs font-medium text-ink-secondary">
                Restricted
              </Badge>
            ) : (
              <>
                <span className="hidden text-xs text-ink-tertiary sm:inline">
                  No account needed.
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOpenJoin}
                  disabled={joinMutation.isPending}
                >
                  Join event
                </Button>
              </>
            )}
          </div>
        </Container>
      </div>

      <Container className="space-y-8 py-8 pb-16 sm:space-y-10 sm:py-10 sm:pb-20">
        {description ? (
          <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-ink-secondary whitespace-pre-line sm:text-base">
            {description}
          </p>
        ) : null}

        <GuestAlbumShell
          event={event}
          slug={slug}
          membership={membership}
          usage={usage}
          isUsageError={Boolean(usageQuery?.isError)}
          usageError={usageQuery?.error ?? null}
          onOpenJoin={handleOpenJoin}
          onOpenUpload={handleRequestUpload}
          isJoining={joinMutation.isPending}
        />
      </Container>

      <JoinEventSheet
        open={joinSheetOpen}
        onClose={handleCloseJoin}
        eventTitle={event.title}
        onJoin={handleJoin}
        isJoining={joinMutation.isPending}
        errorMessage={joinError}
      />

      <GuestUploadSheet
        open={uploadSheetOpen}
        onClose={() => setUploadSheetOpen(false)}
        eventTitle={event.title}
        slug={slug}
        allowPhotos={true}
        allowVideos={allowVideos}
        usage={usage}
        requireApproval={Boolean(event.require_approval)}
        onUploadComplete={handleUploadComplete}
      />
    </div>
  )
}

export default PublicEventPage
