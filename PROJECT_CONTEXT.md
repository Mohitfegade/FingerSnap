# FingerSnap — Project Context

> Maintained across development modules to preserve product vision, architecture, design decisions, and current implementation status.

---

## 1. Product Vision

- **Name:** FingerSnap
- **Tagline:** *One event. Every perspective.*
- **Category:** Commercial SaaS — collaborative event photo and video sharing platform.
- **Core Solution:** Organisers create an event album, publish it to a unique `/e/:slug` URL, and share a scannable QR code or printable A4 poster. Guests open the event in their mobile browser without downloading an app, join optionally with a display name via anonymous authentication (no email/password/phone), and upload/view approved photos and videos stored in private Supabase Storage buckets.
- **Initial Market:** India (INR pricing, local event culture), architected for international expansion.

### Product Non-Goals (Strict Scope Guardrails)
Do not introduce AI-generated social posts, AI caption generation, chat systems, follower/following graphs, cryptocurrency, unrequested AI features, mandatory guest registration, or unnecessary gamification.

---

## 2. Technology Stack

- **Frontend:** React 19.3 (JSX, no TypeScript), Vite 8.4, Tailwind CSS v4, React Router DOM, Lucide React, Motion for React, React Hook Form + Zod v4, TanStack Query, `@supabase/supabase-js`, `tus-js-client`, `browser-image-compression`, `qrcode.react`, `clsx`, `tailwind-merge`, `oxlint`.
- **Backend:** Supabase PostgreSQL (7 tables with RLS & least-privilege GRANTs), Supabase Auth (PKCE + anonymous guest sign-in enabled), Supabase Storage (3 private buckets planned via Module 06 migration), version-controlled SQL migrations (`supabase/migrations/`).
- **Branding:** Official uploaded FingerSnap logo at `/favicon/android-chrome-512x512.png` (centralised in `BrandLogo.jsx` with `icon`/`wordmark`/`compact`/`full` variants); full favicon & web manifest package in `public/favicon/`.
- **Hosting:** Vercel (`vercel.json` excludes `/assets/` and `/favicon/` from SPA rewrite).

---

## 3. Environment Variables

Defined in `.env.example` (local values in `.env.local`, ignored by Git):
- `VITE_APP_NAME`, `VITE_APP_URL`
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (legacy fallback: `VITE_SUPABASE_ANON_KEY`)
- `VITE_GOOGLE_AUTH_ENABLED` (`false`)
- `VITE_RAZORPAY_KEY_ID` (placeholder, unused in Module 06)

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

## 5. Database Migrations

1. **`20261226000001_module02_initial_schema.sql`** (**Applied & verified live**): 7 tables (`profiles`, `events`, `event_members`, `event_media`, `media_likes`, `media_reports`, `event_plans` — 4 active plans seeded: `free`, `basic`, `premium`, `pro`).
2. **`20261226000002_module04_event_publishing.sql`** (**Applied & verified live**): Lifecycle RPCs & `get_public_event` (`HTTP 200 []`).
3. **`20261226000003_module05_guest_memberships.sql`** (**Applied & verified live**): `get_event_participant_count` (`HTTP 200 null`), `join_event` / `list_event_participants` (`HTTP 401 42501` for anon). **Anonymous Sign-Ins enabled (`external_anonymous_users: true`).**
4. **`20261226000004_module06_media_storage.sql`** (Authored; **awaiting manual application in Supabase SQL Editor**):
   - Creates 3 **private** Storage buckets (`event-media`, `event-thumbnails`, `event-covers`).
   - Adds `events.plan_id` (default `'free'`, immutable via client updates).
   - Extends `event_media` (`original_filename`, `original_file_size`, `upload_status`, unique `storage_path`, composite indexes).
   - Adds 12 `SECURITY DEFINER` RPCs (`get_event_usage`, `reserve_media_upload` with `FOR UPDATE` quota lock, `mark_media_uploading`, idempotent `finalize_media_upload`, `fail_media_upload`, `list_event_media`, `list_my_event_uploads`, `list_organiser_media`, `moderate_event_media`, `delete_event_media`, `update_event_cover`, `reconcile_stale_media_uploads`) and `storage.objects` RLS policies.
   - Live probe confirmed `list_event_media` currently returns `HTTP 404 PGRST202` until applied. See `MODULE_06_SETUP.md`.

---

## 6. Module 06 Status & Next Steps

### Completed in Module 06
- **Validation & processing:** `mediaValidation.js` (magic-byte checks, SVG/EXE/HEIC rejection, size/type limits), `imageProcessor.js` (`browser-image-compression` Web Worker, max 2560px, EXIF orientation + location strip, PNG alpha preservation, 480px WebP thumbnail, 16:10 focal-crop cover), `videoProcessor.js` (metadata + 480px poster frame extraction with strict cleanup).
- **Storage, services & queue:** `storageService.js` (TTL signed-URL cache + batched `createSignedUrls` + `tus-js-client` resumable uploads >= 6 MB / videos), `mediaService.js` (all RPC wrappers + `MODULE_06_MIGRATION_REQUIRED` error handling), `uploadService.js` (atomic reservation/finalisation/cleanup), `useUploadQueue.js` (20-file batch, 3 concurrent, duplicate check, bounded transient auto-retry, cancel/retry, object URL cleanup), `useEventMedia.js`, `useMyUploads.js`, `useResolvedCover.js`.
- **Auth cache cleanup:** `AuthContext.jsx` calls `clearSignedUrlCache()` and clears all 4 Module 06 query keys on sign-out/account switch.
- **Guest UI/UX:** `GuestUploadSheet.jsx` (mobile bottom sheet + desktop drag-and-drop + camera capture + honest optimisation & approval messaging), `CloudMediaCard.jsx`, `CloudMediaViewer.jsx` (lazy original signed fetch, video playback, swipe/keyboard, download gating, own-upload delete), upgraded `GuestAlbumShell.jsx` & `PublicEventPage.jsx` (join-then-upload intent preservation).
- **Organiser & custom covers:** `EventCoverImage.jsx`, `CustomCoverEditor.jsx` (9 presets + custom cover upload + focal reposition), `EventMediaPage.jsx` (`/dashboard/events/:id/media`), updated `EventDetailPage.jsx`, `CreateEventPage.jsx`, `EventCard.jsx`, `QRPosterPreview.jsx`, `EventSharePage.jsx`, and `eventService.js` (safe duplication clearing `cover:` paths).
- **Docs:** `MODULE_06_SETUP.md`, updated `SUPABASE_SETUP.md` & `.env.example`.
- **Verified:** `oxlint` (**0 warnings, 0 errors** on 141 files), `vite build` clean (**983ms**), inline Node validation checks, isolated fixture browser QA across gallery/upload sheet/video viewer/`My uploads`/organiser media/pending approval/custom cover/dark mode & responsive sweep (`320px`–`1920px`), live app regressions (`/`, `/demo`, `/login`, `/signup`, `/dashboard/events/evt-1/media`, `/e/nonexistent-test-slug`).

### Pending Manual Steps / Unverified Live Cloud Flows
- Apply `20261226000004_module06_media_storage.sql` in Supabase SQL Editor and confirm project Storage upload ceiling is >= 50 MB.
- Run live cloud verification checklist (Tests A–G in `MODULE_06_SETUP.md`): JPG/PNG/WebP uploads, video upload on a promoted `premium` test event, batch cancel/retry, cross-browser sharing, approval/rejection workflow, event restrictions, limits, and custom cover persistence.
- Run interactive multi-file upload/progress/failed-retry browser checks with staged upload files.

### Ready for Module 07
- Realtime gallery sync (`supabase_realtime`), production likes/favourites (`media_likes`), most-liked sorting, and guest reaction controls wired directly into `GuestAlbumShell.jsx`, `CloudMediaCard.jsx`, and `CloudMediaViewer.jsx`.
