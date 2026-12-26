import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  Archive,
  ArrowUpRight,
  Calendar,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  EyeOff,
  Loader2,
  MapPin,
  MoreHorizontal,
  QrCode,
  Rocket,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { EventCoverImage } from '@/components/events/EventCoverImage'
import { Badge } from '@/components/ui/Badge'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/cn'
import { EVENT_STATUS_META, getCategoryLabel } from '@/utils/eventHelpers'
import { formatEventDate, formatRelativeTime } from '@/utils/formatters'

export function EventCard({
  event,
  viewMode = 'grid',
  onDuplicate,
  onDelete,
  onPublish,
  onUnpublish,
  onArchive,
  onRestore,
  isDuplicating = false,
  isActionPending = false,
}) {
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  const detailUrl = ROUTES.dashboardEventDetail(event.id)
  const editUrl = ROUTES.dashboardEventEdit(event.id)
  const shareUrl = ROUTES.dashboardEventShare(event.id)
  const guestUrl = event.slug ? ROUTES.publicEvent(event.slug) : ''
  const isList = viewMode === 'list'
  const status = event.status || 'draft'
  const isBusy = isDuplicating || isActionPending

  const title = event.title || 'Untitled event'
  const categoryLabel = getCategoryLabel(event.event_type)
  const statusMeta = EVENT_STATUS_META[status] || EVENT_STATUS_META.draft
  const formattedDate = formatEventDate(event.event_date)
  const timestampLabel =
    status === 'published' && event.published_at
      ? `Published ${formatRelativeTime(event.published_at)}`
      : `Edited ${formatRelativeTime(event.updated_at || event.created_at)}`

  useEffect(() => {
    if (!menuOpen) return undefined
    const handlePointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  const handleCardClick = (e) => {
    if (e.target.closest('a, button, [role="menu"]')) return
    navigate(detailUrl)
  }

  const handleToggleMenu = (e) => {
    e.stopPropagation()
    setMenuOpen((prev) => !prev)
  }

  const runAction = (handler) => (e) => {
    e.stopPropagation()
    setMenuOpen(false)
    handler?.(event)
  }

  const menuItemClass =
    'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink disabled:pointer-events-none disabled:opacity-55'

  const menuNode = (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggleMenu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`More actions for ${title}`}
        className={cn(
          'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-ink',
          menuOpen && 'bg-surface-muted text-ink',
        )}
      >
        {isBusy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 2, scale: 0.97 }}
            transition={{ duration: 0.12 }}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full z-40 mt-1.5 w-48 rounded-xl border border-line bg-surface-elevated p-1.5 shadow-[var(--shadow-card)]"
          >
            <Link
              role="menuitem"
              to={detailUrl}
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen(false)
              }}
              className={menuItemClass}
            >
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              Open
            </Link>

            {status === 'draft' ? (
              <>
                <Link
                  role="menuitem"
                  to={editUrl}
                  onClick={(e) => {
                    e.stopPropagation()
                    setMenuOpen(false)
                  }}
                  className={menuItemClass}
                >
                  <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Edit
                </Link>

                {onDuplicate ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={runAction(onDuplicate)}
                    className={menuItemClass}
                  >
                    <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {isDuplicating ? 'Duplicating...' : 'Duplicate'}
                  </button>
                ) : null}

                {onPublish ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={runAction(onPublish)}
                    className={menuItemClass}
                  >
                    <Rocket className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    Publish event
                  </button>
                ) : null}

                {onArchive ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={runAction(onArchive)}
                    className={menuItemClass}
                  >
                    <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Archive
                  </button>
                ) : null}

                {onDelete ? (
                  <>
                    <div className="my-1 border-t border-line" />
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isBusy}
                      onClick={runAction(onDelete)}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-error transition-colors hover:bg-[var(--color-error-soft)] disabled:pointer-events-none disabled:opacity-55"
                    >
                      <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Delete
                    </button>
                  </>
                ) : null}
              </>
            ) : null}

            {status === 'published' ? (
              <>
                {guestUrl ? (
                  <Link
                    role="menuitem"
                    to={guestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuOpen(false)
                    }}
                    className={menuItemClass}
                  >
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                    View guest page
                  </Link>
                ) : null}

                <Link
                  role="menuitem"
                  to={shareUrl}
                  onClick={(e) => {
                    e.stopPropagation()
                    setMenuOpen(false)
                  }}
                  className={menuItemClass}
                >
                  <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Share &amp; QR
                </Link>

                <Link
                  role="menuitem"
                  to={editUrl}
                  onClick={(e) => {
                    e.stopPropagation()
                    setMenuOpen(false)
                  }}
                  className={menuItemClass}
                >
                  <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Edit details
                </Link>

                {onUnpublish || onArchive ? <div className="my-1 border-t border-line" /> : null}

                {onUnpublish ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={runAction(onUnpublish)}
                    className={menuItemClass}
                  >
                    <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Unpublish
                  </button>
                ) : null}

                {onArchive ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={runAction(onArchive)}
                    className={menuItemClass}
                  >
                    <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Archive
                  </button>
                ) : null}
              </>
            ) : null}

            {status === 'archived' && onRestore ? (
              <button
                type="button"
                role="menuitem"
                disabled={isBusy}
                onClick={runAction(onRestore)}
                className={menuItemClass}
              >
                <RotateCcw className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                Restore to draft
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )

  if (isList) {
    return (
      <article
        onClick={handleCardClick}
        className={cn(
          'group relative flex cursor-pointer items-center gap-3.5 rounded-2xl border border-line bg-surface p-3 transition-[border-color,box-shadow] duration-150 hover:border-line-strong sm:gap-4 sm:p-3.5',
          menuOpen ? 'z-30 border-line-strong' : 'z-0 hover:z-10',
        )}
      >
        <Link
          to={detailUrl}
          tabIndex={-1}
          aria-hidden="true"
          className="relative aspect-[16/10] w-24 shrink-0 overflow-hidden rounded-xl bg-surface-muted sm:w-32"
        >
          <EventCoverImage
            coverImagePath={event.cover_image_path}
            eventType={event.event_type}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
            <span className="text-xs font-medium text-ink-tertiary">{categoryLabel}</span>
          </div>

          <h3 className="mt-1 truncate font-[var(--font-heading)] text-[0.9375rem] font-bold tracking-[-0.02em] text-ink sm:text-base">
            <Link
              to={detailUrl}
              className="rounded-sm hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {title}
            </Link>
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-ink-secondary">
            {formattedDate ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
                {formattedDate}
              </span>
            ) : null}
            {event.location ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
                <span className="truncate">{event.location}</span>
              </span>
            ) : null}
            <span className="hidden items-center gap-1 whitespace-nowrap text-ink-tertiary md:inline-flex lg:hidden">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {timestampLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-xs text-ink-tertiary lg:inline">{timestampLabel}</span>
          {menuNode}
        </div>
      </article>
    )
  }

  return (
    <article
      onClick={handleCardClick}
      className={cn(
        'group relative flex cursor-pointer flex-col rounded-2xl border border-line bg-surface transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-[var(--shadow-subtle)]',
        menuOpen ? 'z-30 border-line-strong' : 'z-0 hover:z-10',
      )}
    >
      {/* Cover image frame — overflow-hidden kept here so the actions menu never clips */}
      <Link
        to={detailUrl}
        tabIndex={-1}
        aria-hidden="true"
        className="relative block aspect-[16/10] w-full overflow-hidden rounded-t-[calc(1rem-1px)] bg-surface-muted"
      >
        <EventCoverImage
          coverImagePath={event.cover_image_path}
          eventType={event.event_type}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </Link>

      {/* Card body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
            <span className="truncate text-xs font-medium text-ink-tertiary">{categoryLabel}</span>
          </div>
          {menuNode}
        </div>

        <h3 className="mt-2.5 truncate font-[var(--font-heading)] text-[1.03125rem] font-bold leading-snug tracking-[-0.02em] text-ink">
          <Link
            to={detailUrl}
            className="rounded-sm hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {title}
          </Link>
        </h3>

        <div className="mt-2.5 flex-1 space-y-1.5 text-[0.8125rem] text-ink-secondary">
          {formattedDate ? (
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
              <span className="truncate">{formattedDate}</span>
            </p>
          ) : null}
          {event.location ? (
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
              <span className="truncate">{event.location}</span>
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-tertiary">
          <span className="inline-flex items-center gap-1.5 truncate">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{timestampLabel}</span>
          </span>
          <Link
            to={detailUrl}
            className="inline-flex shrink-0 items-center gap-0.5 font-medium text-ink-secondary transition-colors group-hover:text-primary"
          >
            Open
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}
