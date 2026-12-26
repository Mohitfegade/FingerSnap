export const ROUTES = {
  home: '/',
  demo: '/demo',
  pricing: '/pricing',
  login: '/login',
  signup: '/signup',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  verifyEmail: '/verify-email',
  authCallback: '/auth/callback',
  createEvent: '/create-event',
  dashboard: '/dashboard',
  dashboardEvents: '/dashboard/events',
  dashboardDrafts: '/dashboard/events?status=draft',
  dashboardEventDetail: (id) => `/dashboard/events/${id}`,
  dashboardEventShare: (id) => `/dashboard/events/${id}/share`,
  dashboardEventParticipants: (id) => `/dashboard/events/${id}/participants`,
  dashboardEventMedia: (id) => `/dashboard/events/${id}/media`,
  dashboardEventEdit: (id, step) =>
    `/create-event?draft=${encodeURIComponent(id)}${step ? `&step=${step}` : ''}`,
  publicEvent: (slug) => `/e/${encodeURIComponent(slug)}`,
  settings: '/settings',
  privacy: '/privacy',
  terms: '/terms',
  contact: '/contact',
}

export const AUTH_ROUTES = [
  ROUTES.login,
  ROUTES.signup,
  ROUTES.forgotPassword,
  ROUTES.resetPassword,
  ROUTES.verifyEmail,
  ROUTES.authCallback,
]

export const NAV_LINKS = [
  { label: 'How it works', href: '/#how-it-works', sectionId: 'how-it-works' },
  { label: 'Features', href: '/#features', sectionId: 'features' },
  { label: 'Use cases', href: '/#use-cases', sectionId: 'use-cases' },
  { label: 'Pricing', href: '/#pricing', sectionId: 'pricing' },
  { label: 'Live demo', href: ROUTES.demo },
]
