import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronDown,
  FolderOpen,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
} from 'lucide-react'
import { BrandLogo } from '@/components/common/BrandLogo'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { Drawer } from '@/components/ui/Drawer'
import { NAV_LINKS, ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { useScrolled } from '@/hooks/useScrolled'
import { useTheme } from '@/hooks/useTheme'
import { useToast } from '@/hooks/useToast'
import { getInitials } from '@/utils/formatters'
import { cn } from '@/lib/cn'

export function Navbar() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const profileMenuRef = useRef(null)

  const isScrolled = useScrolled(10)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, profile, isAuthenticated, signOut } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { addToast } = useToast()

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Organiser'
  const userEmail = user?.email || ''
  const initials = getInitials(displayName)

  useEffect(() => {
    if (!profileMenuOpen) return undefined
    const onPointerDown = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setProfileMenuOpen(false)
      }
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setProfileMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [profileMenuOpen])

  const handleNavClick = (event, item) => {
    if (item.sectionId) {
      event.preventDefault()
      setDrawerOpen(false)
      if (location.pathname !== ROUTES.home) {
        navigate(`${ROUTES.home}#${item.sectionId}`)
        window.setTimeout(() => {
          document.getElementById(item.sectionId)?.scrollIntoView({ behavior: 'smooth' })
        }, 120)
      } else {
        document.getElementById(item.sectionId)?.scrollIntoView({ behavior: 'smooth' })
        window.history.replaceState(null, '', `#${item.sectionId}`)
      }
    }
  }

  const handleSignOut = async () => {
    setProfileMenuOpen(false)
    setDrawerOpen(false)
    try {
      await signOut()
      addToast({ variant: 'info', title: 'Signed out' })
      navigate(ROUTES.home, { replace: true })
    } catch {
      addToast({ variant: 'error', title: 'Could not complete sign-out. Please retry.' })
    }
  }

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-50 h-[var(--nav-height)] w-full transition-[background-color,border-color,backdrop-filter] duration-200',
          isScrolled
            ? 'border-b border-line bg-bg/92 backdrop-blur-md'
            : 'border-b border-transparent bg-bg/85 backdrop-blur-sm',
        )}
      >
        <Container className="flex h-full items-center justify-between gap-4">
          {/* Left: Logo + wordmark */}
          <Link
            to={ROUTES.home}
            onClick={() => {
              if (location.pathname === ROUTES.home) {
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }
            }}
            className="inline-flex shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="FingerSnap home"
          >
            <BrandLogo
              variant="wordmark"
              size={40}
              markClassName="h-[34px] w-[34px] sm:h-[40px] sm:w-[40px]"
            />
          </Link>

          {/* Middle navigation (desktop) */}
          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((item) => {
              const isActive =
                (!item.sectionId && location.pathname === item.href) ||
                (item.sectionId &&
                  location.pathname === ROUTES.home &&
                  location.hash === `#${item.sectionId}`)

              return item.sectionId ? (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item)}
                  className={cn(
                    'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'text-ink'
                      : 'text-ink-secondary hover:bg-surface-muted/70 hover:text-ink',
                  )}
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.href}
                  className={cn(
                    'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-light text-primary'
                      : 'text-ink-secondary hover:bg-surface-muted/70 hover:text-ink',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          {/* Right actions (desktop) */}
          <div className="hidden items-center gap-2 lg:flex">
            {isAuthenticated ? (
              <>
                <Link
                  to={ROUTES.dashboard}
                  className={cn(
                    'inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-sm font-medium transition-colors',
                    location.pathname === ROUTES.dashboard
                      ? 'bg-surface-muted text-ink'
                      : 'text-ink-secondary hover:bg-surface-muted hover:text-ink',
                  )}
                >
                  Dashboard
                </Link>
                <Link to={ROUTES.createEvent}>
                  <Button size="sm">Create event</Button>
                </Link>

                {/* Profile avatar dropdown */}
                <div ref={profileMenuRef} className="relative ml-1">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={profileMenuOpen}
                    aria-label="Open account menu"
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface pl-1 pr-2 text-ink transition-colors hover:border-line-strong hover:bg-bg-secondary"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-light text-xs font-bold text-primary">
                      {initials}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 text-ink-tertiary transition-transform',
                        profileMenuOpen && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence>
                    {profileMenuOpen ? (
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.14 }}
                        className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-line bg-surface-elevated p-1.5 shadow-[var(--shadow-card)]"
                      >
                        <div className="border-b border-line px-3 py-2.5">
                          <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                          <p className="truncate text-xs text-ink-secondary">{userEmail}</p>
                        </div>

                        <div className="py-1">
                          <Link
                            role="menuitem"
                            to={ROUTES.dashboard}
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <FolderOpen className="h-4 w-4" aria-hidden="true" />
                            My events
                          </Link>
                          <Link
                            role="menuitem"
                            to={ROUTES.settings}
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <Settings className="h-4 w-4" aria-hidden="true" />
                            Account settings
                          </Link>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={toggleTheme}
                            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                          >
                            <span className="flex items-center gap-2.5">
                              {isDark ? (
                                <Sun className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Moon className="h-4 w-4" aria-hidden="true" />
                              )}
                              Theme
                            </span>
                            <span className="text-xs capitalize text-ink-tertiary">
                              {isDark ? 'Dark' : 'Light'}
                            </span>
                          </button>
                        </div>

                        <div className="border-t border-line pt-1">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleSignOut}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-error transition-colors hover:bg-[var(--color-error-soft)]"
                          >
                            <LogOut className="h-4 w-4" aria-hidden="true" />
                            Sign out
                          </button>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              </>
            ) : (
              <>
                <ThemeToggle />
                <Link
                  to={ROUTES.login}
                  className="inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  Log in
                </Link>
                <Link to={ROUTES.createEvent}>
                  <Button size="sm">Create event</Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile right actions */}
          <div className="flex items-center gap-2 lg:hidden">
            <Link to={ROUTES.createEvent}>
              <Button size="sm" className="h-9 px-3 text-[0.8125rem]">
                Create event
              </Button>
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-muted"
            >
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </Container>
      </header>

      {/* Accessible mobile drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        ariaLabel="FingerSnap navigation menu"
        title={<BrandLogo variant="compact" size={34} />}
      >
        <div className="flex h-full flex-col justify-between gap-8">
          <div className="space-y-4">
            {isAuthenticated ? (
              <div className="flex items-center gap-3 rounded-xl border border-line bg-bg-secondary p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-bold text-primary">
                  {initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                  <p className="truncate text-xs text-ink-secondary">{userEmail}</p>
                </div>
              </div>
            ) : null}

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => {
                const isActive = !item.sectionId && location.pathname === item.href
                return item.sectionId ? (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={(e) => handleNavClick(e, item)}
                    className="flex items-center rounded-xl px-3.5 py-3 text-[0.9375rem] font-medium text-ink transition-colors hover:bg-surface-muted"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.label}
                    to={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={cn(
                      'flex items-center rounded-xl px-3.5 py-3 text-[0.9375rem] font-medium transition-colors',
                      isActive
                        ? 'bg-primary-light text-primary'
                        : 'text-ink hover:bg-surface-muted',
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}

              {isAuthenticated ? (
                <>
                  <Link
                    to={ROUTES.dashboard}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-[0.9375rem] font-medium text-ink transition-colors hover:bg-surface-muted"
                  >
                    <FolderOpen className="h-4 w-4 text-ink-tertiary" aria-hidden="true" />
                    My events
                  </Link>
                  <Link
                    to={ROUTES.settings}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-[0.9375rem] font-medium text-ink transition-colors hover:bg-surface-muted"
                  >
                    <Settings className="h-4 w-4 text-ink-tertiary" aria-hidden="true" />
                    Account settings
                  </Link>
                </>
              ) : null}
            </nav>
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-medium text-ink-secondary">Appearance</span>
              <ThemeToggle />
            </div>

            {isAuthenticated ? (
              <div className="grid grid-cols-1 gap-2.5">
                <Link to={ROUTES.createEvent} onClick={() => setDrawerOpen(false)}>
                  <Button className="w-full">Create event</Button>
                </Link>
                <Button variant="outline" className="w-full text-error" onClick={handleSignOut}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                <Link to={ROUTES.login} onClick={() => setDrawerOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Log in
                  </Button>
                </Link>
                <Link to={ROUTES.createEvent} onClick={() => setDrawerOpen(false)}>
                  <Button className="w-full">Create event</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </Drawer>
    </>
  )
}
