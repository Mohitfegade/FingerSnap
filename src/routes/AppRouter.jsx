import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { PublicOnlyRoute } from '@/components/auth/PublicOnlyRoute'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { ROUTES } from '@/constants/routes'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { MainLayout } from '@/layouts/MainLayout'
import { PublicEventLayout } from '@/layouts/PublicEventLayout'
import { HomePage } from '@/pages/Home/HomePage'

const DemoPage = lazy(() => import('@/pages/Demo/DemoPage'))
const PricingPage = lazy(() => import('@/pages/Pricing/PricingPage'))
const CreateEventPage = lazy(() => import('@/pages/Event/CreateEventPage'))
const DashboardPage = lazy(() => import('@/pages/Dashboard/DashboardPage'))
const EventsListPage = lazy(() => import('@/pages/Dashboard/EventsListPage'))
const EventDetailPage = lazy(() => import('@/pages/Dashboard/EventDetailPage'))
const EventSharePage = lazy(() => import('@/pages/Dashboard/EventSharePage'))
const EventParticipantsPage = lazy(() => import('@/pages/Dashboard/EventParticipantsPage'))
const EventMediaPage = lazy(() => import('@/pages/Dashboard/EventMediaPage'))
const PublicEventPage = lazy(() => import('@/pages/Public/PublicEventPage'))
const SettingsPage = lazy(() => import('@/pages/Settings/SettingsPage'))

const LoginPage = lazy(() => import('@/pages/Auth/LoginPage'))
const SignupPage = lazy(() => import('@/pages/Auth/SignupPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/Auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('@/pages/Auth/ResetPasswordPage'))
const VerifyEmailPage = lazy(() => import('@/pages/Auth/VerifyEmailPage'))
const AuthCallbackPage = lazy(() => import('@/pages/Auth/AuthCallbackPage'))

const PrivacyPage = lazy(() =>
  import('@/pages/Legal/LegalPages').then((m) => ({ default: m.PrivacyPage })),
)
const TermsPage = lazy(() =>
  import('@/pages/Legal/LegalPages').then((m) => ({ default: m.TermsPage })),
)
const ContactPage = lazy(() =>
  import('@/pages/Legal/LegalPages').then((m) => ({ default: m.ContactPage })),
)

function PageFallback() {
  return (
    <Container className="space-y-4 py-16">
      <LoadingSkeleton className="h-9 w-64" />
      <LoadingSkeleton className="h-4 w-full max-w-xl" />
      <LoadingSkeleton className="mt-6 h-72 w-full rounded-2xl" />
    </Container>
  )
}

function DashboardPageFallback() {
  return (
    <div className="space-y-5">
      <LoadingSkeleton className="h-8 w-56" />
      <LoadingSkeleton className="h-4 w-80 max-w-full" />
      <div className="grid grid-cols-1 gap-5 pt-2 sm:grid-cols-2 lg:grid-cols-3">
        <LoadingSkeleton className="h-60 rounded-2xl" />
        <LoadingSkeleton className="h-60 rounded-2xl" />
        <LoadingSkeleton className="h-60 rounded-2xl" />
      </div>
    </div>
  )
}

function NotFoundPage() {
  useDocumentTitle('Page not found', 'The page you opened could not be found on FingerSnap.')
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-xs font-semibold tracking-[0.08em] text-primary uppercase">404</p>
      <h1 className="mt-2 font-[var(--font-heading)] text-3xl font-extrabold text-ink">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm text-ink-secondary">
        The page you opened doesn’t exist or may have been moved.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to={ROUTES.home}>
          <Button>Back to home</Button>
        </Link>
        <Link to={ROUTES.demo}>
          <Button variant="outline">Open live demo</Button>
        </Link>
      </div>
    </Container>
  )
}

export function AppRouter() {
  return (
    <Routes>
      {/* Dedicated guest-facing public event route (mobile-first, zero admin chrome) */}
      <Route element={<PublicEventLayout />}>
        <Route
          path="/e/:slug"
          element={
            <Suspense fallback={<PageFallback />}>
              <PublicEventPage />
            </Suspense>
          }
        />
      </Route>

      {/* Dedicated AuthLayout routes */}
      <Route
        path={ROUTES.login}
        element={
          <Suspense fallback={<PageFallback />}>
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          </Suspense>
        }
      />
      <Route
        path={ROUTES.signup}
        element={
          <Suspense fallback={<PageFallback />}>
            <PublicOnlyRoute>
              <SignupPage />
            </PublicOnlyRoute>
          </Suspense>
        }
      />
      <Route
        path={ROUTES.forgotPassword}
        element={
          <Suspense fallback={<PageFallback />}>
            <ForgotPasswordPage />
          </Suspense>
        }
      />
      <Route
        path={ROUTES.resetPassword}
        element={
          <Suspense fallback={<PageFallback />}>
            <ResetPasswordPage />
          </Suspense>
        }
      />
      <Route
        path={ROUTES.verifyEmail}
        element={
          <Suspense fallback={<PageFallback />}>
            <VerifyEmailPage />
          </Suspense>
        }
      />
      <Route
        path={ROUTES.authCallback}
        element={
          <Suspense fallback={<PageFallback />}>
            <AuthCallbackPage />
          </Suspense>
        }
      />

      {/* Protected organiser workspace routes (dedicated DashboardLayout) */}
      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path={ROUTES.dashboard}
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <DashboardPage />
            </Suspense>
          }
        />
        <Route
          path={ROUTES.dashboardEvents}
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <EventsListPage />
            </Suspense>
          }
        />
        <Route
          path="/dashboard/events/:id"
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <EventDetailPage />
            </Suspense>
          }
        />
        <Route
          path="/dashboard/events/:id/share"
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <EventSharePage />
            </Suspense>
          }
        />
        <Route
          path="/dashboard/events/:id/participants"
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <EventParticipantsPage />
            </Suspense>
          }
        />
        <Route
          path="/dashboard/events/:id/media"
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <EventMediaPage />
            </Suspense>
          }
        />
        <Route
          path={ROUTES.createEvent}
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <CreateEventPage />
            </Suspense>
          }
        />
        <Route
          path={ROUTES.settings}
          element={
            <Suspense fallback={<DashboardPageFallback />}>
              <SettingsPage />
            </Suspense>
          }
        />
      </Route>

      {/* Public marketing & demo routes (MainLayout) */}
      <Route element={<MainLayout />}>
        <Route path={ROUTES.home} element={<HomePage />} />
        <Route
          path={ROUTES.demo}
          element={
            <Suspense fallback={<PageFallback />}>
              <DemoPage />
            </Suspense>
          }
        />
        <Route
          path={ROUTES.pricing}
          element={
            <Suspense fallback={<PageFallback />}>
              <PricingPage />
            </Suspense>
          }
        />
        <Route
          path={ROUTES.privacy}
          element={
            <Suspense fallback={<PageFallback />}>
              <PrivacyPage />
            </Suspense>
          }
        />
        <Route
          path={ROUTES.terms}
          element={
            <Suspense fallback={<PageFallback />}>
              <TermsPage />
            </Suspense>
          }
        />
        <Route
          path={ROUTES.contact}
          element={
            <Suspense fallback={<PageFallback />}>
              <ContactPage />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
