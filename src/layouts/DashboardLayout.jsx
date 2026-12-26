import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileEdit,
  HelpCircle,
  Images,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
} from 'lucide-react'
import { BrandLogo, LogoMark } from '@/components/common/BrandLogo'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Drawer } from '@/components/ui/Drawer'
import { BRAND } from '@/constants/brand'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { getInitials } from '@/utils/formatters'

const PRIMARY_NAV = [
  { id: 'overview', label: 'Overview', to: ROUTES.dashboard, icon: LayoutGrid },
  { id: 'events', label: 'My events', to: ROUTES.dashboardEvents, icon: Images },
  { id: 'drafts', label: 'Drafts', to: ROUTES.dashboardDrafts, icon: FileEdit },
]

const SECONDARY_NAV = [
  { id: 'settings', label: 'Account settings', to: ROUTES.settings, icon: Settings },
  { id: 'support', label: 'Help and support', to: ROUTES.contact, icon: HelpCircle },
]

function getActiveNavId(pathname, search) {
  const params = new URLSearchParams(search)
  const status = params.get('status')

  if (pathname === ROUTES.dashboard) return 'overview'
  if (pathname === ROUTES.dashboardEvents) {
    return status === 'draft' ? 'drafts' : 'events'
  }
  if (pathname.startsWith('/dashboard/events/')) return 'events'
  if (pathname === ROUTES.settings) return 'settings'
  if (pathname === ROUTES.contact) return 'support'
  return ''
}

function getHeaderMeta(pathname, search) {
  const params = new URLSearchParams(search)
  const status = params.get('status')
  const draftId = params.get('draft')

  if (pathname === ROUTES.dashboard) {
    return { parent: null, title: 'Overview' }
  }
  if (pathname === ROUTES.dashboardEvents) {
    if (status === 'draft') {
      return { parent: { label: 'Overview', to: ROUTES.dashboard }, title: 'Drafts' }
    }
    return { parent: { label: 'Overview', to: ROUTES.dashboard }, title: 'My events' }
  }
  if (/^\/dashboard\/events\/[^/]+\/share\/?$/.test(pathname)) {
    return {
      parent: { label: 'My events', to: ROUTES.dashboardEvents },
      title: 'Share & QR',
    }
  }
  if (/^\/dashboard\/events\/[^/]+\/participants\/?$/.test(pathname)) {
    return {
      parent: { label: 'My events', to: ROUTES.dashboardEvents },
      title: 'Participants',
    }
  }
  if (/^\/dashboard\/events\/[^/]+\/media\/?$/.test(pathname)) {
    return {
      parent: { label: 'My events', to: ROUTES.dashboardEvents },
      title: 'Media & storage',
    }
  }
  if (pathname.startsWith('/dashboard/events/')) {
    return {
      parent: { label: 'My events', to: ROUTES.dashboardEvents },
      title: 'Event details',
    }
  }
  if (pathname === ROUTES.createEvent) {
    return {
      parent: { label: 'My events', to: ROUTES.dashboardEvents },
      title: draftId ? 'Edit draft' : 'Create event',
    }
  }
  if (pathname === ROUTES.settings) {
    return {
      parent: { label: 'Overview', to: ROUTES.dashboard },
      title: 'Account settings',
    }
  }
  if (pathname === ROUTES.contact) {
    return {
      parent: { label: 'Overview', to: ROUTES.dashboard },
      title: 'Help and support',
    }
  }
  return { parent: null, title: 'Dashboard' }
}

function AccountMenuPanel({
  displayName,
  userEmail,
  onNavigate,
  onSignOut,
  className,
  placement = 'bottom',
}) {
  return (
    <motion.div
      role="menu"
      initial={{ opacity: 0, y: placement === 'top' ? 6 : -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: placement === 'top' ? 4 : -4, scale: 0.98 }}
      transition={{ duration: 0.14 }}
      className={cn(
        'absolute z-50 w-60 overflow-hidden rounded-xl border border-line bg-surface-elevated p-1.5 shadow-[var(--shadow-card)]',
        className,
      )}
    >
      <div className="border-b border-line px-3 py-2.5">
        <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
        {userEmail ? <p className="truncate text-xs text-ink-secondary">{userEmail}</p> : null}
      </div>

      <div className="py-1">
        <Link
          role="menuitem"
          to={ROUTES.dashboardEvents}
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
        >
          <Images className="h-4 w-4 shrink-0" aria-hidden="true" />
          My events
        </Link>
        <Link
          role="menuitem"
          to={ROUTES.settings}
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
        >
          <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
          Account settings
        </Link>
        <Link
          role="menuitem"
          to={ROUTES.demo}
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          Live demo
        </Link>
      </div>

      <div className="border-t border-line pt-1">
        <button
          type="button"
          role="menuitem"
          onClick={onSignOut}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-error transition-colors hover:bg-[var(--color-error-soft)]"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </motion.div>
  )
}

export function DashboardLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()
  const { addToast } = useToast()

  const [collapsed, setCollapsed] = useLocalStorage(BRAND.storageKeys.sidebarCollapsed, false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [sidebarMenuOpen, setSidebarMenuOpen] = useState(false)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)

  const sidebarMenuRef = useRef(null)
  const headerMenuRef = useRef(null)

  const activeNavId = useMemo(
    () => getActiveNavId(location.pathname, location.search),
    [location.pathname, location.search],
  )
  const headerMeta = useMemo(
    () => getHeaderMeta(location.pathname, location.search),
    [location.pathname, location.search],
  )
  const isCreateRoute = location.pathname === ROUTES.createEvent

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Organiser'
  const userEmail = user?.email || ''
  const initials = getInitials(displayName)

  // Close menus on outside click and Escape
  useEffect(() => {
    if (!sidebarMenuOpen && !headerMenuOpen) return undefined
    const handlePointerDown = (event) => {
      if (sidebarMenuOpen && sidebarMenuRef.current && !sidebarMenuRef.current.contains(event.target)) {
        setSidebarMenuOpen(false)
      }
      if (headerMenuOpen && headerMenuRef.current && !headerMenuRef.current.contains(event.target)) {
        setHeaderMenuOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSidebarMenuOpen(false)
        setHeaderMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [sidebarMenuOpen, headerMenuOpen])

  const handleSignOut = async () => {
    setSidebarMenuOpen(false)
    setHeaderMenuOpen(false)
    setMobileDrawerOpen(false)
    try {
      await signOut()
      addToast({ variant: 'info', title: 'Signed out' })
      navigate(ROUTES.home, { replace: true })
    } catch {
      addToast({ variant: 'error', title: 'Could not complete sign-out. Please retry.' })
    }
  }

  const renderNavLink = (item, { isCollapsed = false, onSelect } = {}) => {
    const Icon = item.icon
    const isActive = activeNavId === item.id

    return (
      <Link
        key={item.id}
        to={item.to}
        onClick={onSelect}
        title={isCollapsed ? item.label : undefined}
        aria-label={isCollapsed ? item.label : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'group flex h-9 items-center rounded-lg text-sm font-medium transition-colors',
          isCollapsed ? 'mx-auto w-9 justify-center' : 'gap-2.5 px-3',
          isActive
            ? 'bg-primary-light text-primary'
            : 'text-ink-secondary hover:bg-surface-muted hover:text-ink',
        )}
      >
        <Icon
          className={cn(
            'h-[17px] w-[17px] shrink-0 transition-colors',
            isActive ? 'text-primary' : 'text-ink-tertiary group-hover:text-ink-secondary',
          )}
          aria-hidden="true"
        />
        {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
      </Link>
    )
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-bg">
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={cn(
          'sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-line bg-bg-secondary transition-[width] duration-200 ease-out lg:flex',
          collapsed ? 'w-[72px]' : 'w-[240px]',
        )}
      >
        {/* Brand + collapse header */}
        <div
          className={cn(
            'flex h-[var(--nav-height)] shrink-0 items-center border-b border-line',
            collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4',
          )}
        >
          <Link
            to={ROUTES.home}
            title={collapsed ? 'FingerSnap home' : undefined}
            aria-label="FingerSnap home"
            className="inline-flex min-w-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <BrandLogo
              variant={collapsed ? 'icon' : 'compact'}
              size={collapsed ? 32 : 38}
            />
          </Link>

          {!collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-ink"
            >
              <PanelLeftClose className="h-[17px] w-[17px]" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Navigation rails */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4">
          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="mx-auto mb-3 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-tertiary transition-colors hover:bg-surface-muted hover:text-ink"
            >
              <PanelLeftOpen className="h-[17px] w-[17px]" aria-hidden="true" />
            </button>
          ) : null}

          <nav aria-label="Dashboard primary" className="space-y-1">
            {PRIMARY_NAV.map((item) => renderNavLink(item, { isCollapsed: collapsed }))}
          </nav>

          <div className="my-5 border-t border-line" />

          <div className="space-y-1">
            {!collapsed ? (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-tertiary">
                Workspace
              </p>
            ) : null}
            <nav aria-label="Dashboard secondary" className="space-y-1">
              {SECONDARY_NAV.map((item) => renderNavLink(item, { isCollapsed: collapsed }))}
            </nav>
          </div>
        </div>

        {/* Bottom theme + account controls */}
        <div className="shrink-0 space-y-2 border-t border-line p-3">
          {collapsed ? (
            <div className="flex justify-center">
              <ThemeToggle />
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-lg px-2 py-1">
              <span className="text-xs font-medium text-ink-secondary">Appearance</span>
              <ThemeToggle />
            </div>
          )}

          <div ref={sidebarMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSidebarMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={sidebarMenuOpen}
              aria-label="Account menu"
              title={collapsed ? displayName : undefined}
              className={cn(
                'flex w-full cursor-pointer items-center rounded-xl border border-transparent text-left transition-colors hover:border-line hover:bg-surface',
                collapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2 py-2',
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-bold text-primary">
                {initials}
              </span>
              {!collapsed ? (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold leading-tight text-ink">
                      {displayName}
                    </span>
                    <span className="block truncate text-xs leading-tight text-ink-tertiary">
                      {userEmail}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-ink-tertiary transition-transform',
                      sidebarMenuOpen && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </>
              ) : null}
            </button>

            <AnimatePresence>
              {sidebarMenuOpen ? (
                <AccountMenuPanel
                  displayName={displayName}
                  userEmail={userEmail}
                  onNavigate={() => setSidebarMenuOpen(false)}
                  onSignOut={handleSignOut}
                  placement="top"
                  className={cn('bottom-full mb-2', collapsed ? 'left-0' : 'left-0 right-0 w-auto')}
                />
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky top header */}
        <header className="sticky top-0 z-20 flex h-[var(--nav-height)] shrink-0 items-center justify-between gap-3 border-b border-line bg-bg/92 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          {/* Mobile header left */}
          <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open dashboard menu"
              aria-expanded={mobileDrawerOpen}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-muted"
            >
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <Link
              to={ROUTES.dashboard}
              aria-label="FingerSnap overview"
              className="inline-flex shrink-0 items-center rounded-lg"
            >
              <LogoMark size={34} />
            </Link>
            <span className="truncate font-[var(--font-heading)] text-[0.9375rem] font-bold tracking-[-0.02em] text-ink">
              {headerMeta.title}
            </span>
          </div>

          {/* Desktop breadcrumb / title */}
          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 lg:flex">
            {headerMeta.parent ? (
              <>
                <Link
                  to={headerMeta.parent.to}
                  className="truncate text-sm font-medium text-ink-secondary transition-colors hover:text-ink"
                >
                  {headerMeta.parent.label}
                </Link>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
              </>
            ) : null}
            <span className="truncate font-[var(--font-heading)] text-[0.9375rem] font-bold tracking-[-0.02em] text-ink">
              {headerMeta.title}
            </span>
          </nav>

          {/* Header right actions */}
          <div className="flex shrink-0 items-center gap-2.5">
            {!isCreateRoute &&
            location.pathname !== ROUTES.dashboard &&
            location.pathname !== ROUTES.dashboardEvents ? (
              <Link
                to={ROUTES.createEvent}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium whitespace-nowrap text-white shadow-[var(--shadow-subtle)] transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.985]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Create event</span>
                <span className="sm:hidden">Create</span>
              </Link>
            ) : null}

            {/* Desktop account dropdown trigger */}
            <div ref={headerMenuRef} className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setHeaderMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={headerMenuOpen}
                aria-label="Open account menu"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface pl-1 pr-2 text-ink transition-colors hover:border-line-strong hover:bg-bg-secondary"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-light text-xs font-bold text-primary">
                  {initials}
                </span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 text-ink-tertiary transition-transform',
                    headerMenuOpen && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {headerMenuOpen ? (
                  <AccountMenuPanel
                    displayName={displayName}
                    userEmail={userEmail}
                    onNavigate={() => setHeaderMenuOpen(false)}
                    onSignOut={handleSignOut}
                    placement="bottom"
                    className="right-0 mt-2"
                  />
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Active dashboard route content */}
        <main id="main-content" className="min-w-0 flex-1 bg-bg">
          <Outlet />
        </main>
      </div>

      {/* Accessible mobile navigation drawer */}
      <Drawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        side="left"
        ariaLabel="Dashboard navigation"
        title={<BrandLogo variant="compact" size={34} />}
      >
        <div className="flex h-full flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-xl border border-line bg-bg-secondary p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-bold text-primary">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                {userEmail ? (
                  <p className="truncate text-xs text-ink-secondary">{userEmail}</p>
                ) : null}
              </div>
            </div>

            <nav aria-label="Mobile dashboard primary" className="space-y-1">
              {PRIMARY_NAV.map((item) =>
                renderNavLink(item, { onSelect: () => setMobileDrawerOpen(false) }),
              )}
            </nav>

            <div className="border-t border-line pt-4">
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-tertiary">
                Workspace
              </p>
              <nav aria-label="Mobile dashboard secondary" className="space-y-1">
                {SECONDARY_NAV.map((item) =>
                  renderNavLink(item, { onSelect: () => setMobileDrawerOpen(false) }),
                )}
                <Link
                  to={ROUTES.demo}
                  onClick={() => setMobileDrawerOpen(false)}
                  className="group flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <ExternalLink
                    className="h-[17px] w-[17px] shrink-0 text-ink-tertiary group-hover:text-ink-secondary"
                    aria-hidden="true"
                  />
                  <span>Live demo</span>
                </Link>
              </nav>
            </div>
          </div>

          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-medium text-ink-secondary">Appearance</span>
              <ThemeToggle />
            </div>

            {!isCreateRoute ? (
              <Link
                to={ROUTES.createEvent}
                onClick={() => setMobileDrawerOpen(false)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white shadow-[var(--shadow-subtle)] transition-[background-color,transform] hover:bg-primary-hover active:scale-[0.985]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create event
              </Link>
            ) : null}

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-error transition-colors hover:border-error/30 hover:bg-[var(--color-error-soft)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </Drawer>
    </div>
  )
}

export default DashboardLayout
