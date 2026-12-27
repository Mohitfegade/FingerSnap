import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileQuestion,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  UserMinus,
  Users,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dropdown } from '@/components/ui/Dropdown'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { Modal } from '@/components/ui/Modal'
import { ROUTES } from '@/constants/routes'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  useEventParticipants,
  useRemoveParticipant,
  useRestoreParticipant,
} from '@/hooks/useEventParticipants'
import { useEvent } from '@/hooks/useEvents'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { mapAuthError } from '@/utils/authErrors'
import { formatEventDate, getInitials } from '@/utils/formatters'

const PAGE_SIZE = 25
const SEARCH_DEBOUNCE_MS = 250

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest joined' },
  { value: 'oldest', label: 'Oldest joined' },
]

const STATUS_META = {
  active: { label: 'Joined', variant: 'success' },
  left: { label: 'Left', variant: 'neutral' },
  removed: { label: 'Removed', variant: 'error' },
}

const PRIMARY_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:bg-primary-hover active:scale-[0.985]'

const OUTLINE_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]'

const JOINED_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const JOINED_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
})

function formatJoinedTimestamp(isoDate) {
  if (!isoDate) return { date: '—', time: '' }
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return { date: '—', time: '' }
  return {
    date: JOINED_DATE_FORMATTER.format(date),
    time: JOINED_TIME_FORMATTER.format(date),
  }
}

function isMigrationRequiredError(error) {
  if (!error) return false
  const code = String(error.code || error.error_code || '').toUpperCase()
  const message = String(error.message || '').toUpperCase()
  return (
    code === 'MODULE_05_MIGRATION_REQUIRED' ||
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('MODULE_05_MIGRATION_REQUIRED') ||
    (message.includes('LIST_EVENT_PARTICIPANTS') && message.includes('COULD NOT FIND'))
  )
}

function getParticipantErrorMessage(error, fallback) {
  if (isMigrationRequiredError(error)) {
    return import.meta.env.DEV
      ? 'Participant management requires the Module 05 database migration (20261226000003_module05_guest_memberships.sql). Ask your administrator to apply it in Supabase and then retry.'
      : 'Participant management is temporarily unavailable. Please try again shortly.'
  }
  return mapAuthError(error, fallback)
}

function ParticipantsListSkeleton({ rows = 6 }) {
  return (
    <div
      aria-label="Loading participants"
      aria-busy="true"
      className="overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <div className="hidden border-b border-line bg-bg-secondary/70 px-5 py-3 sm:grid sm:grid-cols-[minmax(0,1.6fr)_130px_190px_110px] sm:gap-4">
        <LoadingSkeleton className="h-3 w-20 rounded" />
        <LoadingSkeleton className="h-3 w-12 rounded" />
        <LoadingSkeleton className="h-3 w-16 rounded" />
        <LoadingSkeleton className="ml-auto h-3 w-12 rounded" />
      </div>
      <div className="divide-y divide-line">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex flex-col gap-3 px-4 py-4 sm:grid sm:grid-cols-[minmax(0,1.6fr)_130px_190px_110px] sm:items-center sm:gap-4 sm:px-5 sm:py-3.5"
          >
            <div className="flex items-center gap-3">
              <LoadingSkeleton className="h-9 w-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <LoadingSkeleton className="h-4 w-36 max-w-full rounded-md" />
                <LoadingSkeleton className="h-3 w-20 rounded sm:hidden" />
              </div>
            </div>
            <LoadingSkeleton className="hidden h-5 w-16 rounded-full sm:block" />
            <div className="hidden space-y-1.5 sm:block">
              <LoadingSkeleton className="h-3.5 w-24 rounded" />
              <LoadingSkeleton className="h-3 w-14 rounded" />
            </div>
            <LoadingSkeleton className="h-8 w-20 rounded-lg sm:ml-auto" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function EventParticipantsPage() {
  const { id } = useParams()
  const { addToast } = useToast()

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(0)

  const [pendingRemoval, setPendingRemoval] = useState(null)
  const [removeError, setRemoveError] = useState('')
  const [restoringId, setRestoringId] = useState('')

  const searchInputRef = useRef(null)

  useEffect(() => {
    const normalized = searchInput.trim()
    if (normalized === debouncedSearch) return undefined
    const timer = window.setTimeout(() => {
      setDebouncedSearch(normalized)
      setPage(0)
    }, SEARCH_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [searchInput, debouncedSearch])

  const offset = page * PAGE_SIZE

  const {
    data: event,
    isLoading: isEventLoading,
    isError: isEventError,
    error: eventError,
    refetch: refetchEvent,
  } = useEvent(id)

  const {
    participants,
    totalCount,
    isLoading: isParticipantsLoading,
    isFetching: isParticipantsFetching,
    isError: isParticipantsError,
    error: participantsError,
    refetch: refetchParticipants,
  } = useEventParticipants(id, {
    search: debouncedSearch,
    sort,
    limit: PAGE_SIZE,
    offset,
  })

  const removeParticipant = useRemoveParticipant(id)
  const restoreParticipant = useRestoreParticipant(id)

  useDocumentTitle(
    event?.title ? `Participants — ${event.title}` : 'Participants',
    'View and manage joined participants for your FingerSnap event.',
  )

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const rangeStart = totalCount === 0 ? 0 : Math.min(offset + 1, totalCount)
  const rangeEnd = totalCount === 0 ? 0 : Math.min(offset + participants.length, totalCount)
  const hasSearch = Boolean(debouncedSearch)
  const isPublished = event?.status === 'published'
  const isMigrationMissing = isMigrationRequiredError(participantsError)

  const handleClearSearch = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setPage(0)
    searchInputRef.current?.focus()
  }

  const handleSortChange = (nextSort) => {
    setSort(nextSort)
    setPage(0)
  }

  const handleRefresh = () => {
    refetchParticipants()
  }

  const handleOpenRemove = (participant) => {
    setRemoveError('')
    setPendingRemoval(participant)
  }

  const handleCloseRemove = () => {
    if (removeParticipant.isPending) return
    setRemoveError('')
    setPendingRemoval(null)
  }

  const handleConfirmRemove = async () => {
    if (!pendingRemoval || removeParticipant.isPending) return
    setRemoveError('')
    const displayName = pendingRemoval.display_name || 'Guest'
    try {
      await removeParticipant.mutateAsync(pendingRemoval.id)
      addToast({
        variant: 'info',
        title: 'Participant removed',
        description: `Participation for “${displayName}” is now restricted for this event.`,
      })
      setPendingRemoval(null)
    } catch (err) {
      setRemoveError(
        getParticipantErrorMessage(
          err,
          'Could not remove this participant right now. Please try again.',
        ),
      )
    }
  }

  const handleRestore = async (participant) => {
    if (!participant || restoreParticipant.isPending) return
    const displayName = participant.display_name || 'Guest'
    setRestoringId(participant.id)
    try {
      await restoreParticipant.mutateAsync(participant.id)
      addToast({
        variant: 'success',
        title: 'Participant restored',
        description: `“${displayName}” can participate in this event again.`,
      })
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not restore participant',
        description: getParticipantErrorMessage(
          err,
          'Please try again in a moment.',
        ),
      })
    } finally {
      setRestoringId('')
    }
  }

  if (isEventLoading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton className="h-5 w-72 max-w-full rounded-md" />
        <div className="space-y-2.5">
          <LoadingSkeleton className="h-4 w-40 rounded-md" />
          <LoadingSkeleton className="h-9 w-56 rounded-lg" />
        </div>
        <LoadingSkeleton className="h-16 w-full rounded-2xl" />
        <ParticipantsListSkeleton rows={6} />
      </div>
    )
  }

  if (isEventError) {
    return (
      <div className="space-y-6">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-tertiary"
        >
          <Link to={ROUTES.dashboard} className="transition-colors hover:text-ink">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link to={ROUTES.dashboardEvents} className="transition-colors hover:text-ink">
            My events
          </Link>
        </nav>

        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-14 text-center"
        >
          <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Could not load this event</h1>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {mapAuthError(
              eventError,
              'We could not fetch this event from your account. Please retry.',
            )}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={() => refetchEvent()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
            <Link to={ROUTES.dashboardEvents} className={OUTLINE_LINK_CLASS}>
              Back to My events
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!event) {
    return (
      <div className="space-y-6">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-tertiary"
        >
          <Link to={ROUTES.dashboard} className="transition-colors hover:text-ink">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link to={ROUTES.dashboardEvents} className="transition-colors hover:text-ink">
            My events
          </Link>
        </nav>

        <EmptyState
          icon={FileQuestion}
          title="Event not found"
          description="This event does not exist, was deleted, or belongs to a different account."
          action={
            <Link to={ROUTES.dashboardEvents} className={PRIMARY_LINK_CLASS}>
              Back to My events
            </Link>
          }
        />
      </div>
    )
  }

  const showControls =
    !isParticipantsError && (isParticipantsLoading || totalCount > 0 || hasSearch || page > 0)

  return (
    <div className="min-w-0 space-y-6">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-tertiary"
      >
        <Link to={ROUTES.dashboard} className="transition-colors hover:text-ink">
          Dashboard
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link to={ROUTES.dashboardEvents} className="transition-colors hover:text-ink">
          My events
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link
          to={ROUTES.dashboardEventDetail(event.id)}
          className="max-w-[180px] truncate transition-colors hover:text-ink sm:max-w-[260px]"
        >
          {event.title}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="text-ink" aria-current="page">
          Participants
        </span>
      </nav>

      {/* Page header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-ink-secondary">
            <span className="max-w-full truncate font-semibold text-ink-secondary">
              {event.title}
            </span>
            {event.event_date ? (
              <>
                <span className="text-ink-tertiary" aria-hidden="true">
                  ·
                </span>
                <span className="text-ink-tertiary">{formatEventDate(event.event_date)}</span>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-[var(--font-heading)] text-[clamp(1.5rem,2.8vw,2rem)] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              Participants
            </h1>
            {!isParticipantsError ? (
              <Badge variant="neutral" className="tabular-nums">
                <Users className="h-3 w-3" aria-hidden="true" />
                {isParticipantsLoading
                  ? '—'
                  : hasSearch
                    ? `${totalCount} matching`
                    : `${totalCount} ${totalCount === 1 ? 'record' : 'records'}`}
              </Badge>
            ) : null}
          </div>

          <p className="text-sm text-ink-secondary">
            Joined participants for this event. Guest account IDs and email addresses are never
            displayed.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link to={ROUTES.dashboardEventDetail(event.id)} className={OUTLINE_LINK_CLASS}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to event
          </Link>
          <Button
            type="button"
            variant="outline"
            disabled={isParticipantsFetching}
            onClick={handleRefresh}
          >
            <RefreshCw
              className={cn('h-4 w-4', isParticipantsFetching && 'animate-spin')}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>
      </header>

      {/* Search & sort controls */}
      {showControls ? (
        <section
          aria-label="Filter and sort participants"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4"
        >
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by display name..."
              aria-label="Search participants by display name"
              className="h-10 w-full rounded-lg border border-line bg-bg-secondary pr-9 pl-9 text-sm text-ink placeholder:text-ink-tertiary transition-[border-color,box-shadow,background-color] duration-150 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-ring)]"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
            {!isParticipantsLoading && totalCount > 0 ? (
              <span className="text-xs text-ink-tertiary tabular-nums">
                Showing {rangeStart}–{rangeEnd} of {totalCount}
              </span>
            ) : null}
            <Dropdown
              triggerLabel="Sort"
              value={sort}
              options={SORT_OPTIONS}
              onChange={handleSortChange}
              align="right"
            />
          </div>
        </section>
      ) : null}

      {/* Main state area */}
      {isParticipantsLoading ? (
        <ParticipantsListSkeleton rows={6} />
      ) : isParticipantsError ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-14 text-center"
        >
          <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-ink">
            {isMigrationMissing
              ? 'Database migration required'
              : 'Could not load participants'}
          </h2>
          <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-ink-secondary">
            {getParticipantErrorMessage(
              participantsError,
              'We could not fetch the participant list right now. Please try again.',
            )}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button type="button" variant="outline" onClick={handleRefresh}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
            <Link to={ROUTES.dashboardEventDetail(event.id)} className={OUTLINE_LINK_CLASS}>
              Back to event
            </Link>
          </div>
        </div>
      ) : participants.length === 0 ? (
        page > 0 ? (
          <EmptyState
            icon={Users}
            title="No participants on this page"
            description="This page is beyond the current participant list. Return to the first page to view joined participants."
            action={
              <Button type="button" variant="outline" onClick={() => setPage(0)}>
                Back to first page
              </Button>
            }
          />
        ) : hasSearch ? (
          <EmptyState
            icon={SearchX}
            title="No matching participants"
            description={`No joined participants matched “${debouncedSearch}”. Try a different display name or clear the search filter.`}
            action={
              <Button type="button" variant="outline" onClick={handleClearSearch}>
                Clear search
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Users}
            title="No participants yet"
            description={
              isPublished
                ? 'When guests join using your event link or QR code, their display name and join time will appear here.'
                : 'Publish this event and share its link or QR code so guests can join. Joined participants will appear here.'
            }
            action={
              isPublished ? (
                <Link to={ROUTES.dashboardEventShare(event.id)} className={PRIMARY_LINK_CLASS}>
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Share &amp; posters
                </Link>
              ) : (
                <Link to={ROUTES.dashboardEventDetail(event.id)} className={OUTLINE_LINK_CLASS}>
                  Back to event
                </Link>
              )
            }
          />
        )
      ) : (
        <section aria-label="Joined participants" className="space-y-4">
          <div
            className={cn(
              'overflow-hidden rounded-2xl border border-line bg-surface transition-opacity duration-150',
              isParticipantsFetching && 'opacity-70',
            )}
          >
            {/* Desktop column labels */}
            <div className="hidden border-b border-line bg-bg-secondary/70 px-5 py-2.5 text-[11px] font-semibold tracking-[0.04em] text-ink-tertiary uppercase sm:grid sm:grid-cols-[minmax(0,1.6fr)_130px_190px_110px] sm:items-center sm:gap-4">
              <span>Participant</span>
              <span>Status</span>
              <span>Joined</span>
              <span className="text-right">Action</span>
            </div>

            <ul className="divide-y divide-line">
              {participants.map((participant) => {
                const displayName = String(participant.display_name || 'Guest').trim() || 'Guest'
                const initials = getInitials(displayName) || 'G'
                const statusKey = participant.membership_status || 'active'
                const statusMeta = STATUS_META[statusKey] || STATUS_META.active
                const isModerator = participant.role === 'moderator'
                const joined = formatJoinedTimestamp(participant.joined_at)
                const isActive = statusKey === 'active'
                const isRemoved = statusKey === 'removed'
                const isRestoringRow =
                  restoreParticipant.isPending && restoringId === participant.id

                return (
                  <li
                    key={participant.id}
                    className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-bg-secondary/45 sm:grid sm:grid-cols-[minmax(0,1.6fr)_130px_190px_110px] sm:items-center sm:gap-4 sm:px-5 sm:py-3.5"
                  >
                    {/* Identity (display name only — never auth ID or email) */}
                    <div className="flex min-w-0 items-center justify-between gap-3 sm:justify-start">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/15 bg-primary-light text-xs font-bold text-primary select-none"
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="max-w-full break-words text-sm font-semibold text-ink">
                              {displayName}
                            </span>
                            {isModerator ? (
                              <Badge variant="primary" className="px-2 py-0 text-[10px]">
                                Moderator
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      {/* Mobile status badge */}
                      <Badge variant={statusMeta.variant} className="shrink-0 sm:hidden">
                        {statusMeta.label}
                      </Badge>
                    </div>

                    {/* Desktop status badge */}
                    <div className="hidden sm:block">
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                    </div>

                    {/* Joined timestamp */}
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:block">
                      <div className="flex items-center gap-1.5 text-xs text-ink-secondary tabular-nums sm:flex-col sm:items-start sm:gap-0.5">
                        <Clock
                          className="h-3.5 w-3.5 shrink-0 text-ink-tertiary sm:hidden"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-ink sm:text-[13px]">{joined.date}</span>
                        {joined.time ? (
                          <>
                            <span className="text-ink-tertiary sm:hidden" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-ink-tertiary sm:text-xs">{joined.time}</span>
                          </>
                        ) : null}
                      </div>

                      {/* Mobile action button */}
                      <div className="shrink-0 sm:hidden">
                        {isActive ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenRemove(participant)}
                            className="h-8 px-2.5 text-xs text-ink-secondary hover:border-error/35 hover:bg-[var(--color-error-soft)] hover:text-error"
                          >
                            <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </Button>
                        ) : isRemoved ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isRestoringRow}
                            onClick={() => handleRestore(participant)}
                            className="h-8 px-2.5 text-xs"
                          >
                            {isRestoringRow ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                Restoring...
                              </>
                            ) : (
                              <>
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Restore
                              </>
                            )}
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {/* Desktop action button */}
                    <div className="hidden justify-end sm:flex">
                      {isActive ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenRemove(participant)}
                          className="h-8 px-2.5 text-xs text-ink-secondary hover:bg-[var(--color-error-soft)] hover:text-error"
                        >
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </Button>
                      ) : isRemoved ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isRestoringRow}
                          onClick={() => handleRestore(participant)}
                          className="h-8 px-2.5 text-xs"
                        >
                          {isRestoringRow ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              Restoring...
                            </>
                          ) : (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Restore
                            </>
                          )}
                        </Button>
                      ) : (
                        <span className="pr-2 text-xs text-ink-tertiary">—</span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>

          {/* Pagination footer */}
          <nav
            aria-label="Participants pagination"
            className="flex flex-col gap-3 rounded-2xl border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <p className="text-xs text-ink-secondary tabular-nums">
              Showing {rangeStart}–{rangeEnd} of {totalCount}{' '}
              {totalCount === 1 ? 'participant' : 'participants'}
            </p>

            {totalPages > 1 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                <span className="text-xs font-medium text-ink-tertiary tabular-nums">
                  Page {page + 1} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 0 || isParticipantsFetching}
                    onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                    className="h-8 px-3 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page + 1 >= totalPages || isParticipantsFetching}
                    onClick={() => setPage((prev) => prev + 1)}
                    className="h-8 px-3 text-xs"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}
          </nav>
        </section>
      )}

      {/* Remove confirmation modal */}
      <Modal
        open={Boolean(pendingRemoval)}
        onClose={handleCloseRemove}
        title="Remove participant?"
        description="Restrict participation for this event only."
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-ink-secondary">
            Are you sure you want to remove{' '}
            <span className="font-semibold text-ink break-words">
              {pendingRemoval?.display_name || 'Guest'}
            </span>{' '}
            from <span className="font-semibold text-ink break-words">{event.title}</span>?
          </p>

          <ul className="space-y-2 rounded-xl border border-line bg-bg-secondary px-4 py-3 text-xs leading-relaxed text-ink-secondary">
            <li>This restricts participation for this event only and does not affect other events.</li>
            <li>
              Existing upload ownership records are preserved, and you can restore this participant
              at any time.
            </li>
          </ul>

          {removeError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-3.5 py-2.5 text-xs text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{removeError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={removeParticipant.isPending}
              onClick={handleCloseRemove}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={removeParticipant.isPending}
              onClick={handleConfirmRemove}
            >
              {removeParticipant.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Removing...
                </>
              ) : (
                <>
                  <UserMinus className="h-4 w-4" aria-hidden="true" />
                  Remove participant
                </>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default EventParticipantsPage
