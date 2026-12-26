import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  HardDriveDownload,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react'
import { DashboardEmptyState } from '@/components/dashboard/DashboardEmptyState'
import { DeleteEventModal } from '@/components/dashboard/DeleteEventModal'
import { EventCard } from '@/components/dashboard/EventCard'
import { Button } from '@/components/ui/Button'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  useDeleteEvent,
  useDuplicateEvent,
  useEvents,
  useImportLocalDraft,
} from '@/hooks/useEvents'
import { useToast } from '@/hooks/useToast'
import { listUnimportedLocalDraftsForUser } from '@/services/draftEventService'
import { mapAuthError } from '@/utils/authErrors'
import { getEventStats, getFirstName } from '@/utils/eventHelpers'
import { formatRelativeTime } from '@/utils/formatters'

function getTimestamp(value) {
  if (!value) return 0
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}

export function DashboardPage() {
  useDocumentTitle(
    'Overview',
    "Manage your FingerSnap events and bring everyone's memories together.",
  )

  const { user, profile } = useAuth()
  const { addToast } = useToast()

  const { data: events = [], isLoading, isError, error, refetch } = useEvents()
  const deleteMutation = useDeleteEvent()
  const duplicateMutation = useDuplicateEvent()
  const importMutation = useImportLocalDraft()

  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [duplicatingId, setDuplicatingId] = useState('')
  const [importingId, setImportingId] = useState('')
  const [localRefreshTick, setLocalRefreshTick] = useState(0)
  const [recentlyDuplicated, setRecentlyDuplicated] = useState(null)

  const firstName = getFirstName(profile, user)

  const sortedEvents = useMemo(
    () =>
      [...events].sort(
        (a, b) =>
          getTimestamp(b?.updated_at || b?.created_at) -
          getTimestamp(a?.updated_at || a?.created_at),
      ),
    [events],
  )

  const recentEvents = useMemo(() => sortedEvents.slice(0, 6), [sortedEvents])

  const latestDraft = useMemo(
    () => sortedEvents.find((event) => event?.status === 'draft') || null,
    [sortedEvents],
  )

  const stats = useMemo(() => getEventStats(events), [events])
  const hasNonDrafts = stats.published > 0 || stats.archived > 0 || stats.expired > 0

  const unimportedLocalDrafts = useMemo(() => {
    void localRefreshTick
    return listUnimportedLocalDraftsForUser(user?.id)
  }, [user?.id, localRefreshTick])

  const handleOpenDelete = (event) => {
    setDeleteError('')
    setPendingDelete(event)
  }

  const handleCloseDelete = () => {
    if (deleteMutation.isPending) return
    setPendingDelete(null)
    setDeleteError('')
  }

  const handleConfirmDelete = async (eventToDelete) => {
    if (!eventToDelete?.id || deleteMutation.isPending) return
    setDeleteError('')
    try {
      await deleteMutation.mutateAsync(eventToDelete.id)
      addToast({ variant: 'info', title: 'Draft deleted' })
      if (recentlyDuplicated?.id === eventToDelete.id) {
        setRecentlyDuplicated(null)
      }
      setPendingDelete(null)
    } catch (err) {
      const message = mapAuthError(err, 'Could not delete this draft. Please try again.')
      setDeleteError(message)
      addToast({
        variant: 'error',
        title: 'Could not delete draft',
        description: message,
      })
    }
  }

  const handleDuplicate = async (sourceEvent) => {
    if (!sourceEvent?.id || duplicatingId) return
    setDuplicatingId(sourceEvent.id)
    try {
      const created = await duplicateMutation.mutateAsync(sourceEvent)
      setRecentlyDuplicated(created)
      addToast({
        variant: 'success',
        title: 'Draft duplicated',
        description: `Created “${created.title}”. Open it anytime from your events list.`,
      })
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not duplicate draft',
        description: mapAuthError(err, 'Please try again in a moment.'),
      })
    } finally {
      setDuplicatingId('')
    }
  }

  const handleImportDraft = async (localDraft) => {
    if (!user?.id || importingId) return
    setImportingId(localDraft.id)
    try {
      await importMutation.mutateAsync(localDraft)
      setLocalRefreshTick((prev) => prev + 1)
      addToast({
        variant: 'success',
        title: 'Draft imported to your account',
        description: 'Your original browser copy remains preserved.',
      })
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Import failed',
        description: mapAuthError(err, 'Could not save this draft to your account. Please retry.'),
      })
    } finally {
      setImportingId('')
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      {/* Page greeting & primary actions */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-[var(--font-heading)] text-[clamp(1.65rem,3vw,2.25rem)] font-extrabold leading-[1.15] tracking-[-0.03em] text-ink">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary sm:text-[0.9375rem]">
            Manage your events and bring everyone&apos;s memories together.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {latestDraft ? (
            <Link
              to={ROUTES.dashboardEventEdit(latestDraft.id)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink transition-[background-color,border-color,transform] duration-150 hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]"
            >
              <Edit3 className="h-4 w-4 text-ink-tertiary" aria-hidden="true" />
              Continue latest draft
            </Link>
          ) : null}

          <Link
            to={ROUTES.createEvent}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.985]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create event
          </Link>
        </div>
      </div>

      {/* Explicit import banner for pre-existing local browser drafts */}
      {unimportedLocalDrafts.length > 0 ? (
        <section
          aria-label="Import browser drafts"
          className="mt-7 rounded-2xl border border-line bg-bg-secondary p-4 sm:p-5"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <HardDriveDownload className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                {unimportedLocalDrafts.length} saved browser{' '}
                {unimportedLocalDrafts.length === 1 ? 'draft' : 'drafts'} found
              </span>
            </div>
            <span className="text-xs text-ink-tertiary">
              Choose which drafts to import into {user?.email}
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {unimportedLocalDrafts.map((localDraft) => (
              <div
                key={localDraft.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {localDraft.title || localDraft.name || 'Untitled draft'}
                  </p>
                  <p className="truncate text-xs text-ink-secondary">
                    {[localDraft.location, localDraft.date || localDraft.event_date]
                      .filter(Boolean)
                      .join(' · ') || 'Saved in this browser'}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={Boolean(importingId)}
                  onClick={() => handleImportDraft(localDraft)}
                >
                  {importingId === localDraft.id ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Importing...
                    </>
                  ) : (
                    'Import'
                  )}
                </Button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Inline quick-open notice for a freshly duplicated draft */}
      {recentlyDuplicated ? (
        <div
          role="status"
          className="mt-6 flex flex-col gap-3 rounded-xl border border-success/25 bg-[var(--color-success-soft)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-center gap-2.5 text-sm text-ink">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span className="truncate">
              Duplicated draft <strong className="font-semibold">{recentlyDuplicated.title}</strong>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={ROUTES.dashboardEventDetail(recentlyDuplicated.id)}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-bg-secondary"
            >
              Open
            </Link>
            <Link
              to={ROUTES.dashboardEventEdit(recentlyDuplicated.id)}
              className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-white transition-colors hover:bg-primary-hover"
            >
              Edit
            </Link>
            <button
              type="button"
              onClick={() => setRecentlyDuplicated(null)}
              aria-label="Dismiss duplicated draft notice"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-tertiary transition-colors hover:bg-surface/60 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Main dashboard content */}
      <div className="mt-8 space-y-8">
        {isLoading ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <LoadingSkeleton key={idx} className="h-[74px] rounded-2xl" />
              ))}
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <LoadingSkeleton className="h-6 w-36 rounded-lg" />
                <LoadingSkeleton className="h-5 w-28 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-2xl border border-line bg-surface"
                  >
                    <LoadingSkeleton className="aspect-[16/10] w-full rounded-none" />
                    <div className="space-y-3 p-4">
                      <LoadingSkeleton className="h-5 w-24 rounded-full" />
                      <LoadingSkeleton className="h-5 w-3/4 rounded-md" />
                      <LoadingSkeleton className="h-4 w-1/2 rounded-md" />
                      <LoadingSkeleton className="h-4 w-2/3 rounded-md" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : isError ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-12 text-center"
          >
            <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
            <h2 className="mt-3 text-base font-bold text-ink">Could not load your events</h2>
            <p className="mt-1 max-w-md text-sm text-ink-secondary">{mapAuthError(error)}</p>
            <Button variant="outline" size="sm" className="mt-5" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : events.length === 0 ? (
          <DashboardEmptyState />
        ) : (
          <>
            {/* Real event summary strip */}
            {!hasNonDrafts ? (
              <section
                aria-label="Draft summary"
                className="flex flex-col gap-4 rounded-2xl border border-line bg-bg-secondary p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4"
              >
                <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                  <div>
                    <p className="text-xs font-medium text-ink-tertiary">Total drafts</p>
                    <p className="mt-0.5 font-[var(--font-heading)] text-xl font-bold tracking-[-0.02em] text-ink">
                      {stats.drafts}
                    </p>
                  </div>
                  <div className="hidden h-8 w-px bg-line sm:block" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-medium text-ink-tertiary">Latest updated</p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      {latestDraft
                        ? formatRelativeTime(latestDraft.updated_at || latestDraft.created_at)
                        : '—'}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-ink-secondary sm:max-w-xs sm:text-right">
                  Drafts stay private to your account until you publish and share your event link or
                  QR code.
                </p>
              </section>
            ) : (
              <section
                aria-label="Event summary"
                className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
              >
                {[
                  { label: 'Total events', value: stats.total },
                  { label: 'Drafts', value: stats.drafts },
                  { label: 'Published', value: stats.published },
                  { label: 'Archived', value: stats.archived },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-2xl border border-line bg-surface px-4 py-3.5 sm:px-5 sm:py-4"
                  >
                    <p className="text-xs font-medium text-ink-tertiary">{metric.label}</p>
                    <p className="mt-1 font-[var(--font-heading)] text-2xl font-bold tracking-[-0.025em] text-ink">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </section>
            )}

            {/* Recent events grid */}
            <section aria-label="Recent events" className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-[var(--font-heading)] text-lg font-bold tracking-[-0.02em] text-ink">
                    Recent events
                  </h2>
                  {events.length > recentEvents.length ? (
                    <p className="mt-0.5 text-xs text-ink-tertiary">
                      Showing {recentEvents.length} of {events.length} events
                    </p>
                  ) : null}
                </div>

                <Link
                  to={ROUTES.dashboardEvents}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:text-primary-hover"
                >
                  View all events
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {recentEvents.map((event) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    viewMode="grid"
                    onDuplicate={handleDuplicate}
                    onDelete={handleOpenDelete}
                    isDuplicating={duplicatingId === event.id}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      <DeleteEventModal
        event={pendingDelete}
        open={Boolean(pendingDelete)}
        onClose={handleCloseDelete}
        onConfirm={handleConfirmDelete}
        isDeleting={deleteMutation.isPending}
        errorMessage={deleteError}
      />
    </div>
  )
}

export default DashboardPage
