import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Copy,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { DashboardEmptyState } from '@/components/dashboard/DashboardEmptyState'
import { DeleteEventModal } from '@/components/dashboard/DeleteEventModal'
import { EventCard } from '@/components/dashboard/EventCard'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dropdown } from '@/components/ui/Dropdown'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { BRAND } from '@/constants/brand'
import { ROUTES } from '@/constants/routes'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useDeleteEvent, useDuplicateEvent, useEvents } from '@/hooks/useEvents'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { mapAuthError } from '@/utils/authErrors'
import { EVENT_STATUS_META, filterAndSortEvents, getEventStats } from '@/utils/eventHelpers'

const VALID_STATUS_FILTERS = ['all', 'draft', 'published', 'archived']

const SORT_OPTIONS = [
  { value: 'updated_desc', label: 'Recently updated' },
  { value: 'created_desc', label: 'Recently created' },
  { value: 'date_asc', label: 'Event date' },
  { value: 'title_asc', label: 'Name A–Z' },
  { value: 'title_desc', label: 'Name Z–A' },
]

const PRIMARY_LINK_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:bg-primary-hover active:scale-[0.985]'

const OUTLINE_LINK_SM_CLASS =
  'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium whitespace-nowrap text-ink transition-[background-color,color,border-color,transform,opacity] duration-150 select-none hover:border-line-strong hover:bg-bg-secondary active:scale-[0.985]'

export function EventsListPage() {
  useDocumentTitle('My events', 'Search, filter, and manage your FingerSnap events and drafts.')

  const [searchParams, setSearchParams] = useSearchParams()
  const { addToast } = useToast()

  const { data: events = [], isLoading, isError, error, refetch } = useEvents()
  const deleteEvent = useDeleteEvent()
  const duplicateEvent = useDuplicateEvent()

  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('updated_desc')
  const [storedViewMode, setStoredViewMode] = useLocalStorage(
    BRAND.storageKeys.eventsViewMode,
    'grid',
  )
  const viewMode = storedViewMode === 'list' ? 'list' : 'grid'

  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [duplicatingId, setDuplicatingId] = useState('')
  const [lastDuplicated, setLastDuplicated] = useState(null)

  const rawStatusParam = String(searchParams.get('status') || 'all').toLowerCase()
  const activeStatus = VALID_STATUS_FILTERS.includes(rawStatusParam) ? rawStatusParam : 'all'

  const stats = useMemo(() => getEventStats(events), [events])

  const filteredEvents = useMemo(
    () =>
      filterAndSortEvents(events, {
        search: searchQuery,
        status: activeStatus,
        sortBy,
      }),
    [events, searchQuery, activeStatus, sortBy],
  )

  const statusTabs = useMemo(
    () => [
      { value: 'all', label: 'All', count: stats.total },
      { value: 'draft', label: 'Draft', count: stats.drafts },
      { value: 'published', label: 'Published', count: stats.published },
      { value: 'archived', label: 'Archived', count: stats.archived },
    ],
    [stats],
  )

  const handleStatusChange = (nextStatus) => {
    const next = new URLSearchParams(searchParams)
    if (nextStatus === 'all') {
      next.delete('status')
    } else {
      next.set('status', nextStatus)
    }
    setSearchParams(next, { replace: true })
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    if (activeStatus !== 'all') {
      handleStatusChange('all')
    }
  }

  const handleRequestDelete = (event) => {
    setDeleteError('')
    setPendingDelete(event)
  }

  const handleCloseDelete = () => {
    if (deleteEvent.isPending) return
    setDeleteError('')
    setPendingDelete(null)
  }

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleteEvent.isPending) return
    setDeleteError('')
    try {
      await deleteEvent.mutateAsync(pendingDelete.id)
      if (lastDuplicated?.id === pendingDelete.id) {
        setLastDuplicated(null)
      }
      addToast({
        variant: 'info',
        title: 'Draft deleted',
        description: `“${pendingDelete.title}” was removed from your account.`,
      })
      setPendingDelete(null)
    } catch (err) {
      setDeleteError(mapAuthError(err, 'Could not delete this draft. Please try again.'))
    }
  }

  const handleDuplicate = async (sourceEvent) => {
    if (!sourceEvent || duplicateEvent.isPending) return
    setDuplicatingId(sourceEvent.id)
    try {
      const created = await duplicateEvent.mutateAsync(sourceEvent)
      setLastDuplicated(created)
      addToast({
        variant: 'success',
        title: 'Draft duplicated',
        description: `Created “${created.title}”. Use the banner above to open or edit it.`,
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

  const hasActiveFilters = Boolean(searchQuery.trim()) || activeStatus !== 'all'
  const activeStatusLabel =
    activeStatus === 'all' ? 'All' : EVENT_STATUS_META[activeStatus]?.label || activeStatus

  return (
    <div className="space-y-6">
      {/* Page header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-[var(--font-heading)] text-[clamp(1.65rem,3vw,2.15rem)] font-extrabold tracking-[-0.03em] text-ink">
              My events
            </h1>
            {!isLoading && !isError ? (
              <Badge variant="neutral" aria-label={`${stats.total} total events`}>
                {stats.total}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Manage event drafts, review setup progress, and keep preferences ready before launch.
          </p>
        </div>

        <Link to={ROUTES.createEvent} className={PRIMARY_LINK_CLASS}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create event
        </Link>
      </header>

      {/* Post-duplicate quick navigation banner */}
      {lastDuplicated ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary-light/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <Copy className="mt-0.5 h-4 w-4 shrink-0 text-primary sm:mt-0" aria-hidden="true" />
            <p className="min-w-0 text-sm text-ink">
              Duplicated as{' '}
              <span className="font-semibold break-words">“{lastDuplicated.title}”</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              to={ROUTES.dashboardEventDetail(lastDuplicated.id)}
              className={OUTLINE_LINK_SM_CLASS}
            >
              Open duplicate
            </Link>
            <Link
              to={ROUTES.dashboardEventEdit(lastDuplicated.id)}
              className={OUTLINE_LINK_SM_CLASS}
            >
              Edit draft
            </Link>
            <button
              type="button"
              aria-label="Dismiss duplicate confirmation"
              onClick={() => setLastDuplicated(null)}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Filter & view toolbar */}
      {!isError && (isLoading || events.length > 0) ? (
        <section
          aria-label="Filter and sort events"
          className="space-y-3 rounded-2xl border border-line bg-surface p-3 sm:p-4"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Status filter tabs */}
            <div
              role="tablist"
              aria-label="Filter by event status"
              className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-bg-secondary p-1"
            >
              {statusTabs.map((tab) => {
                const isActive = activeStatus === tab.value
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleStatusChange(tab.value)}
                    className={cn(
                      'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                      isActive
                        ? 'bg-surface text-ink shadow-[var(--shadow-subtle)]'
                        : 'text-ink-secondary hover:text-ink',
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums',
                        isActive
                          ? 'bg-primary-light text-primary'
                          : 'bg-surface-muted text-ink-tertiary',
                      )}
                    >
                      {isLoading ? '–' : tab.count}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Search, sort, and view toggle */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:w-64 sm:flex-initial">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search events..."
                  aria-label="Search events by name, category, or location"
                  className="h-10 w-full rounded-lg border border-line bg-bg-secondary pr-9 pl-9 text-sm text-ink placeholder:text-ink-tertiary transition-[border-color,box-shadow,background-color] duration-150 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-ring)]"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-start">
                <Dropdown
                  triggerLabel="Sort"
                  value={sortBy}
                  options={SORT_OPTIONS}
                  onChange={setSortBy}
                  align="right"
                />

                <div
                  role="group"
                  aria-label="View layout"
                  className="inline-flex h-10 shrink-0 items-center rounded-lg border border-line bg-bg-secondary p-1"
                >
                  <button
                    type="button"
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                    onClick={() => setStoredViewMode('grid')}
                    className={cn(
                      'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors',
                      viewMode === 'grid'
                        ? 'bg-surface text-ink shadow-[var(--shadow-subtle)]'
                        : 'text-ink-tertiary hover:text-ink',
                    )}
                  >
                    <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={viewMode === 'list'}
                    onClick={() => setStoredViewMode('list')}
                    className={cn(
                      'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors',
                      viewMode === 'list'
                        ? 'bg-surface text-ink shadow-[var(--shadow-subtle)]'
                        : 'text-ink-tertiary hover:text-ink',
                    )}
                  >
                    <List className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {!isLoading && hasActiveFilters ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-secondary">
              <p>
                Showing <span className="font-semibold text-ink tabular-nums">{filteredEvents.length}</span>{' '}
                of <span className="font-semibold text-ink tabular-nums">{events.length}</span>{' '}
                {events.length === 1 ? 'event' : 'events'}
                {activeStatus !== 'all' ? ` in ${activeStatusLabel}` : ''}
                {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ''}
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="cursor-pointer font-medium text-primary hover:underline"
              >
                Reset filters
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Content states */}
      <section aria-label="Events list">
        {isLoading ? (
          viewMode === 'list' ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((idx) => (
                <LoadingSkeleton key={idx} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <LoadingSkeleton key={idx} className="h-72 w-full rounded-2xl" />
              ))}
            </div>
          )
        ) : isError ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-[var(--color-error-soft)] px-6 py-14 text-center"
          >
            <AlertCircle className="h-6 w-6 text-error" aria-hidden="true" />
            <h2 className="mt-3 text-base font-bold text-ink">Could not load your events</h2>
            <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
              {mapAuthError(error, 'We hit a problem fetching your events. Please retry.')}
            </p>
            <Button variant="outline" size="sm" className="mt-5" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : events.length === 0 ? (
          <DashboardEmptyState />
        ) : filteredEvents.length === 0 && searchQuery.trim() ? (
          <EmptyState
            icon={Search}
            title="No events match your search"
            description={`No events matched “${searchQuery.trim()}” across name, category, or location.`}
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                  Clear search
                </Button>
                {activeStatus !== 'all' ? (
                  <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                    Show all events
                  </Button>
                ) : null}
              </div>
            }
          />
        ) : filteredEvents.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title={`No ${activeStatusLabel.toLowerCase()} events`}
            description={
              activeStatus === 'published'
                ? 'Publishing is launching in a future module. Your saved events stay private as drafts until then.'
                : activeStatus === 'archived'
                  ? 'Archived events will appear here once you archive past events.'
                  : 'There are no events in this view right now.'
            }
            action={
              <Button variant="outline" size="sm" onClick={() => handleStatusChange('all')}>
                Show all events
              </Button>
            }
          />
        ) : viewMode === 'list' ? (
          <div className="space-y-3">
            {filteredEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                viewMode="list"
                onDuplicate={handleDuplicate}
                onDelete={handleRequestDelete}
                isDuplicating={duplicatingId === event.id}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                viewMode="grid"
                onDuplicate={handleDuplicate}
                onDelete={handleRequestDelete}
                isDuplicating={duplicatingId === event.id}
              />
            ))}
          </div>
        )}
      </section>

      <DeleteEventModal
        event={pendingDelete}
        open={Boolean(pendingDelete)}
        onClose={handleCloseDelete}
        onConfirm={handleConfirmDelete}
        isDeleting={deleteEvent.isPending}
        errorMessage={deleteError}
      />
    </div>
  )
}

export default EventsListPage
