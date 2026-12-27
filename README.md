<p align="center">
  <img src="public/favicon/android-chrome-512x512.png" alt="FingerSnap Logo" width="88" height="88" />
</p>

<h1 align="center">FingerSnap</h1>

<p align="center"><strong>One event. Every perspective.</strong></p>

<p align="center">
  A mobile-first collaborative event photo and video sharing platform powered by a single QR code.<br />
  No app downloads. No mandatory guest accounts. Every memory gathered in one clean album.
</p>

---

## Product Overview

FingerSnap is a collaborative event gallery SaaS built for gatherings where photos and videos are normally captured on dozens of separate phones. Organisers create an event album, publish it to a unique shareable link and scannable QR code, and bring every guest's perspective into one controlled gallery.

Initially built for events across India (with INR pricing concepts), FingerSnap is architected for international use.

---

## The Problem

After weddings, hackathons, college festivals, birthdays, conferences, and trips, photos and videos end up scattered across individual phones, WhatsApp groups, Google Drive folders, and messaging threads — compressed, buried, or never shared with everyone who attended.

## The Solution

1. **Create an event** — Configure details, pick a built-in cover preset or upload a custom cover, and choose upload, download, and approval preferences.
2. **Share a link or printable QR poster** — Publish to a unique `/e/:slug` URL, download a high-resolution QR code (SVG or PNG), or export one of three A4 printable poster templates (**Minimal**, **Celebration**, **Modern**).
3. **Collect every perspective** — Guests scan with their phone camera, join optionally with a display name (no email, phone, or password required), upload photos and permitted videos, and browse approved memories in one clean album.

---

## Key Features

### Implemented in Application
- **Marketing landing page & interactive demo (`/demo`)** — Photography-led landing page and *Sunset Sessions* sample album using local IndexedDB uploads (no account required, clearly isolated from cloud events).
- **Organiser authentication** — Email/password signup, login, email verification, forgot/reset password, PKCE session persistence, and Google OAuth integration path (`AuthLayout`).
- **Organiser dashboard** — Dedicated workspace with Overview, My events (search, status filters, sorting, grid/list toggle), Drafts, Settings (`Light` / `Dark` / `System`), and collapsible sidebar.
- **3-step event creation wizard** — Event details, Appearance (9 bundled cover presets + custom cover upload with focal-point crop), and guest permissions, plus draft save/resume/duplicate/delete.
- **Event lifecycle & publishing** — Atomic transitions (`Draft → Published`, `Published → Draft`, `Published/Draft → Archived`, `Archived → Draft`) with stable unique slugs (`/e/:slug`).
- **QR code customisation & printable A4 posters** — Local browser QR rendering with WCAG contrast validation, optional centre logo (`Level H`), SVG/PNG exports, WhatsApp/native/copy sharing, and 3 printable A4 templates.
- **Zero-account guest participation** — Optional Unicode display names (English, Hindi, Marathi, etc.), Supabase Anonymous Sign-Ins triggered only on join, guest identity menu, edit name, soft leave, and organiser participant management (`/dashboard/events/:id/participants`) with zero exposed `user_id` or email.
- **Cloud media upload pipeline & gallery foundation** — Magic-byte validation (blocks SVG/executables/HEIC), Web Worker image optimisation (max 2560px, EXIF orientation preserved, location metadata stripped, 480px WebP thumbnails), video metadata & poster extraction, resumable TUS uploads (`>= 6 MB` and videos), 20-file / 3-concurrent queue, cancel/retry, guest `My uploads`, `CloudMediaViewer`, and organiser moderation (`/dashboard/events/:id/media`).

### Planned (Upcoming Modules)
- Realtime gallery synchronisation (`supabase_realtime`)
- Production likes, favourites, and most-liked sorting
- Live event projector slideshow
- Bulk ZIP album downloads
- Automated retention cleanup & payment checkout

---

## Supported Event Types

- Weddings (Haldi, Sangeet, Receptions)
- Birthdays & private celebrations
- Hackathons & developer communities
- College festivals & campus committees
- Corporate events & offsites
- Conferences & exhibitions
- Concerts & live music sessions
- Group trips & travel memories
- Family & community gatherings

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19 (JSX, JavaScript), Vite 8, Tailwind CSS v4, React Router DOM |
| **State & Forms** | TanStack Query v5, React Hook Form, Zod v4 |
| **UI & Motion** | Lucide React, Motion for React, `clsx`, `tailwind-merge` |
| **Media & QR** | `browser-image-compression`, `tus-js-client`, `qrcode.react` |
| **Backend** | Supabase PostgreSQL (RLS + least-privilege `SECURITY DEFINER` RPCs), Supabase Auth (PKCE + Anonymous Sign-Ins), Supabase Storage (private buckets) |
| **Tooling & Hosting** | `oxlint`, Vercel (`vercel.json` SPA rewrites) |

---

## Project Architecture

FingerSnap separates public marketing, authentication, organiser management, and guest experiences into dedicated layouts:

- **`MainLayout`** — `/`, `/demo`, `/pricing`, `/privacy`, `/terms`, `/contact`
- **`AuthLayout`** — `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/callback`
- **`DashboardLayout`** *(protected; permanent organiser accounts only)* — `/dashboard`, `/dashboard/events`, `/dashboard/events/:id`, `/dashboard/events/:id/share`, `/dashboard/events/:id/participants`, `/dashboard/events/:id/media`, `/create-event`, `/settings`
- **`PublicEventLayout`** *(mobile-first; zero organiser chrome)* — `/e/:slug`

### Security & Storage Model
- **Row Level Security (RLS)** enabled across all 7 tables (`profiles`, `events`, `event_members`, `event_media`, `media_likes`, `media_reports`, `event_plans`).
- **Private Storage buckets only** (`event-media`, `event-thumbnails`, `event-covers`). PostgreSQL stores object paths — never permanent public URLs or signed URLs. Access uses short-lived signed URLs cached in memory and cleared on sign-out.
- **Anonymous guest isolation** — Anonymous sessions (`is_anonymous = true`) never receive organiser dashboard access or profile rows.
- **Server-side plan quotas** — `events.plan_id` defaults to `'free'` and is immutable to client updates; `reserve_media_upload` locks the event row (`FOR UPDATE`) to prevent concurrent uploads from exceeding plan limits.

---

## Folder Structure

```text
FingerSnap/
├── public/
│   └── favicon/                  # Official FingerSnap favicons, PNG logo & site.webmanifest
├── src/
│   ├── assets/                   # Bundled photography presets & sample demo reels
│   ├── components/
│   │   ├── auth/                 # ProtectedRoute, PublicOnlyRoute, AuthLoadingScreen
│   │   ├── common/               # BrandLogo, ThemeToggle, FAQAccordion, ErrorBoundary
│   │   ├── dashboard/            # EventCard, DraftCard, DeleteEventModal, empty states
│   │   ├── events/               # QR code, posters, lifecycle modals, CustomCoverEditor
│   │   ├── gallery/              # Demo & cloud media cards and full-screen viewers
│   │   ├── landing/              # Hero, How it works, Features, Use cases, Pricing, FAQ
│   │   ├── layout/               # Navbar, Footer
│   │   ├── public/               # GuestAlbumShell, JoinEventSheet, GuestIdentityMenu
│   │   ├── ui/                   # Reusable primitives (Button, Modal, Drawer, Badge, etc.)
│   │   └── upload/               # GuestUploadSheet, DemoUploadModal
│   ├── constants/                # Routes, brand copy, pricing config, media limits
│   ├── context/                  # AuthContext, ThemeContext, ToastContext
│   ├── data/                     # Cover presets, demo gallery, FAQs, use cases
│   ├── hooks/                    # TanStack Query, upload queue, guest session & UI hooks
│   ├── layouts/                  # MainLayout, AuthLayout, DashboardLayout, PublicEventLayout
│   ├── lib/                      # Classname helpers
│   ├── pages/                    # Home, Demo, Pricing, Auth, Dashboard, Event, Public, Settings
│   ├── routes/                   # AppRouter
│   ├── schemas/                  # Zod validation schemas
│   ├── services/                 # Supabase client, auth, events, memberships, storage, upload
│   ├── styles/                   # Tailwind v4 & semantic light/dark design tokens
│   └── utils/                    # Validation, image/video processing, QR export, formatters
├── supabase/
│   └── migrations/               # Version-controlled SQL migrations (Modules 02, 04, 05, 06)
├── .env.example                  # Placeholder environment variable template
├── index.html                    # App entry HTML & favicon links
├── package.json
├── vercel.json                   # SPA rewrite excluding /assets/ and /favicon/
├── vite.config.js
├── SUPABASE_SETUP.md
├── MODULE_04_SETUP.md
├── MODULE_05_SETUP.md
├── MODULE_06_SETUP.md
└── PROJECT_CONTEXT.md
```

---

## Local Installation

### Prerequisites
- Node.js 20+ and npm
- A Supabase project (optional for viewing `/` and `/demo`; required for auth, dashboard, publishing, guest joining, and cloud uploads)

### Steps

```bash
git clone https://github.com/Mohitfegade/FingerSnap.git
cd FingerSnap
npm install
```

Copy the environment template and fill in your Supabase credentials:

```bash
# Windows PowerShell
Copy-Item .env.example .env.local

# macOS / Linux
cp .env.example .env.local
```

Start the development server:

```bash
npm run dev
```

Open `http://localhost:5173`.

### Useful Scripts

```bash
npm run lint     # Run oxlint across the codebase
npm run build    # Create production bundle in dist/
npm run preview  # Preview the production build locally
```

---

## Environment Variable Setup

Only placeholder keys are committed in `.env.example`. Configure real values inside `.env.local` (ignored by Git):

| Variable | Description |
| --- | --- |
| `VITE_APP_NAME` | Display name (`FingerSnap`) |
| `VITE_APP_URL` | Origin used for auth redirects, `/e/:slug` links, and QR codes (use LAN/tunnel URL for phone testing, live HTTPS origin in production) |
| `VITE_SUPABASE_URL` | Supabase project URL (`Settings -> API Keys`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable client key (legacy fallback: `VITE_SUPABASE_ANON_KEY`) |
| `VITE_GOOGLE_AUTH_ENABLED` | Set to `true` only after configuring Google OAuth in Supabase |
| `VITE_RAZORPAY_KEY_ID` | Reserved placeholder (unused) |

Never place `service_role` keys, database passwords, or OAuth client secrets inside frontend `VITE_*` variables.

---

## Supabase Configuration & Database Migrations

Apply the version-controlled SQL migrations in order inside **Supabase Dashboard → SQL Editor**:

1. `supabase/migrations/20261226000001_module02_initial_schema.sql` — 7 core tables, RLS policies, grants, and initial read-only `event_plans` rows (`free`, `basic`, `premium`, `pro`).
2. `supabase/migrations/20261226000002_module04_event_publishing.sql` — Event lifecycle RPCs, immutable slug/ownership guards, and narrow `get_public_event` lookup.
3. `supabase/migrations/20261226000003_module05_guest_memberships.sql` — Guest membership extensions, Unicode display-name sanitization, and 8 membership/participant RPCs.
4. `supabase/migrations/20261226000004_module06_media_storage.sql` — 3 private Storage buckets (`event-media`, `event-thumbnails`, `event-covers`), `events.plan_id`, `event_media` upload lifecycle columns, atomic quota enforcement, and 12 media/cover RPCs.
5. `supabase/migrations/20261226000005_module06_storage_policy_fix.sql` — Lifecycle guard fix and `SECURITY DEFINER` helpers for `storage.objects` policies.
6. `supabase/migrations/20261226000006_fix_anon_cover_policy_grant.sql` — Pre-join `anon` cover policy grant and `finalize_media_upload` column-qualification fix.

Additional setup steps:
- **Auth redirects & email verification:** See [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md)
- **Event publishing & QR posters:** See [`MODULE_04_SETUP.md`](MODULE_04_SETUP.md)
- **Anonymous guest sign-in, CAPTCHA/Turnstile & venue rate limits:** See [`MODULE_05_SETUP.md`](MODULE_05_SETUP.md)
- **Private Storage buckets, media processing, test video plan & cleanup SQL:** See [`MODULE_06_SETUP.md`](MODULE_06_SETUP.md)

---

## Development Roadmap

- **Module 01** — Design system, branding, landing page, interactive demo (`/demo`), pricing & FAQ
- **Module 02** — Supabase Auth, protected routing, 7-table schema & RLS foundation
- **Module 03** — Organiser dashboard, event list, detail workspace, 3-step creation wizard & settings
- **Module 04** — Event publishing lifecycle, `/e/:slug` guest page, QR customisation & A4 printable posters
- **Module 05** — Anonymous guest auth, event memberships & organiser participant management
- **Module 06** — Cloud photo & video uploads, private Storage buckets, image/video optimisation, moderation & custom covers
- **Module 07 (Planned)** — Realtime gallery sync, production likes, favourites & most-liked sorting
- **Module 08+ (Planned)** — Live slideshow, bulk album downloads, retention automation & payment checkout

---

## Current Implementation Status

| Area | Status |
| --- | --- |
| Landing page, interactive `/demo`, branding & favicons | Implemented and verified locally |
| Database Modules 02, 04, 05 & 06 migrations (`000001`–`000006`) | Applied and verified live on Supabase (`Anonymous Sign-Ins` enabled, 3 private Storage buckets) |
| Module 06 codebase & UI (uploads, gallery, moderation, custom covers) | Implemented and verified live for guest photo uploads, cross-origin sharing, downloads, and custom covers |
| Live video upload (Premium test event) & live moderation queue QA | Pending dedicated test event runs |
| Production deployment | Preparing Vercel HTTPS deployment (Module 06.6) |

---

## Founder & Developer

**Mohit Sunil Fegade**  
GitHub: [https://github.com/Mohitfegade](https://github.com/Mohitfegade)

---

*All rights reserved. No open-source licence has been granted for this repository.*
