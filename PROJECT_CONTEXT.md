# FingerSnap — Project Context

> Maintained across development modules to preserve product vision, architecture, design decisions, and current implementation status.

---

## 1. Product Vision

- **Name:** FingerSnap
- **Tagline:** *One event. Every perspective.*
- **Category:** Commercial SaaS — collaborative event photo and video sharing platform.
- **Core Solution:** Organisers create an event album, publish it to a unique `/e/:slug` URL, and share a scannable QR code or printable A4 poster. Guests open the event in their mobile browser without downloading an app, join optionally with a display name via anonymous authentication (no email/password/phone), and upload/view approved photos and permitted videos stored in private Supabase Storage buckets.
- **Initial Market:** India (INR pricing, local event culture), architected for international expansion.

### Product Non-Goals (Strict Scope Guardrails)
Do not introduce AI-generated social posts, AI caption generation, chat systems, follower/following graphs, cryptocurrency, unrequested AI features, mandatory guest registration, or unnecessary gamification.

---

## 2. Technology Stack

- **Frontend:** React 19.3 (JSX, no TypeScript), Vite 8.4, Tailwind CSS v4, React Router DOM, Lucide React, Motion for React, React Hook Form + Zod v4, TanStack Query, `@supabase/supabase-js`, `tus-js-client`, `browser-image-compression`, `qrcode.react`, `clsx`, `tailwind-merge`, `oxlint`.
- **Backend:** Supabase PostgreSQL (7 tables with RLS & least-privilege GRANTs), Supabase Auth (PKCE + anonymous guest sign-in enabled), Supabase Storage (3 private buckets), version-controlled SQL migrations (`supabase/migrations/`).
- **Branding:** Official uploaded FingerSnap logo at `/favicon/android-chrome-512x512.png` (centralised in `BrandLogo.jsx` with `icon`/`wordmark`/`compact`/`full` variants); full favicon & web manifest package in `public/favicon/`.
- **Hosting:** Vercel (`vercel.json` excludes `/assets/` and `/favicon/` from SPA rewrite).

---

## 3. Environment Variables

Defined in `.env.example` (local values in `.env.local`, ignored by Git):
- `VITE_APP_NAME`, `VITE_APP_URL`
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (legacy fallback: `VITE_SUPABASE_ANON_KEY`)
- `VITE_GOOGLE_AUTH_ENABLED` (`false`)
- `VITE_RAZORPAY_KEY_ID` (placeholder, unused)

*(No extra frontend env vars are required for Storage or TUS resumable uploads.)*

---

## 4. Architecture & Key Routes

- **Public marketing & demo (`MainLayout`):** `/`, `/demo`, `/pricing`, `/privacy`, `/terms`, `/contact`
- **Auth screens (`AuthLayout`):** `/login`, `/signup` (`PublicOnlyRoute`), `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/callback`
- **Protected organiser workspace (`DashboardLayout` inside `ProtectedRoute`):**
  - `/dashboard` — Personalised overview
  - `/dashboard/events` — Search, filter, sort, Grid/List view
  - `/dashboard/events/:id` — Lifecycle workspace (Publish/Unpublish/Archive/Restore, **Participants**, **Media**, **Share & QR**)
  - `/dashboard/events/:id/share` — QR customisation, sharing, 3 printable A4 posters (**Minimal**, **Celebration**, **Modern**) supporting custom uploaded covers
  - `/dashboard/events/:id/participants` — Search, sort, pagination, soft remove/restore (zero exposed `user_id`/email)
  - `/dashboard/events/:id/media` — Organiser media management, real quota/storage usage, uploads, approval/rejection, delete confirmation
  - `/create-event` — 3-step wizard with `CustomCoverEditor` (9 presets + custom cover upload with focal-point crop)
  - `/settings` — Profile, Account, Appearance (`Light`/`Dark`/`System`)
- **Public guest route (`PublicEventLayout`):** `/e/:slug` — Join flow + `GuestAlbumShell` real cloud gallery + `GuestUploadSheet` + `My uploads` + `CloudMediaViewer`

---

## 5. Database Migrations (All 6 Applied & Verified Live)

1. **`20261226000001_module02_initial_schema.sql`** — 7 tables (`profiles`, `events`, `event_members`, `event_media`, `media_likes`, `media_reports`, `event_plans` — 4 active plans seeded: `free`, `basic`, `premium`, `pro`).
2. **`20261226000002_module04_event_publishing.sql`** — Lifecycle RPCs & `get_public_event`.
3. **`20261226000003_module05_guest_memberships.sql`** — Guest membership extensions, Unicode display-name sanitization, and 8 RPCs. **Anonymous Sign-Ins enabled (`external_anonymous_users: true`).**
4. **`20261226000004_module06_media_storage.sql`** — 3 private Storage buckets (`event-media`, `event-thumbnails`, `event-covers`), `events.plan_id` (default `'free'`), `event_media` upload lifecycle columns, atomic `FOR UPDATE` quota locking, and 12 media/cover RPCs.
5. **`20261226000005_module06_storage_policy_fix.sql`** — Restored Module 04 `app.allow_event_lifecycle` flag compatibility in `protect_event_immutable_columns()` and replaced inline `public.events` / `public.event_media` subqueries in `storage.objects` RLS policies with narrow `SECURITY DEFINER` helpers.
6. **`20261226000006_fix_anon_cover_policy_grant.sql`** — Granted `EXECUTE` on `is_event_owner_by_object_name(text)` to `anon` (fixing pre-join custom cover signing) and qualified RHS columns in `finalize_media_upload` with `v_row.*` (fixing `42702` ambiguity error).

---

## 6. Module 06.5 Live Verification Status

### Verified LIVE on Supabase (`FingerSnap Test Event.` — `/e/fingersnap-test-event-tz49g5`)
- **Database, Auth & Storage:** All 6 migrations, 7 tables, 4 `event_plans`, Anonymous Sign-Ins, and 3 private buckets verified live.
- **Custom cover & publishing:** Real custom cover uploaded and signed `HTTP 200 OK` for `anon` (pre-join), Guest 1, Guest 2, and Organiser.
- **Guest 1 (`http://127.0.0.1:4174`, independent origin):** Joined anonymously as `Guest One` (`1 joined`), confirmed failed prior uploads released quota (`0 / 30`), optimised & uploaded 3 real JPGs (`158→140 KB`, `125→108 KB`, `202→186 KB`), `finalize_media_upload` `200 OK` × 3, `3 / 30 · 434 KB / 150.0 MB` persisted across refresh, full-size viewer `200 OK`, download succeeded (`190,554` bytes), `My uploads` showed all 3 `Approved` items with zero duplicates.
- **Guest 2 (`http://127.0.0.1:4175`, independent origin):** Pre-join custom cover loaded `200 OK`, joined as `Guest Two` (`2 joined`), saw all 3 Guest 1 photos immediately, viewed & downloaded Guest 1 photo (`190,554` bytes), uploaded 4th photo, `4 / 30 · 562 KB / 150.0 MB` persisted across refresh, `My uploads` strictly isolated to `1` item.
- **Participant count:** `get_event_participant_count` returned **`2`**.
- **Code & UX cleanup:** Removed duplicate Upload CTA on `PublicEventPage.jsx`, relocated toasts top-right below sticky navbar, sanitized raw Postgres `42702` errors, scoped `useResolvedCover` by auth identity, invalidated gallery & `My uploads` caches immediately inside `handleUploadComplete`, and cleaned outdated `"upcoming modules"` / `"Module 0X"` copy across 21 files.
- **Lint & build:** `oxlint` **`0 warnings, 0 errors`** (141 files) | `vite build` clean (**1.21s**).

### Not Yet Tested Live
- Video upload on a dedicated `premium`-promoted test event (do not upgrade ordinary events).
- Organiser approval/rejection workflow on a live event with `Require approval` enabled (verified in isolated fixture QA).
- Cross-device mobile phone QR scan on a deployed HTTPS domain.

### Ready for Module 07
- Realtime gallery sync (`supabase_realtime`), production likes/favourites (`media_likes`), and most-liked sorting can now build directly onto the verified live `GuestAlbumShell`, `CloudMediaCard`, and `CloudMediaViewer`.
