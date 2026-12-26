# FingerSnap — Module 04 Setup Guide (Publishing, QR & Public Events)

This guide documents the database migration, environment variables, QR architecture, local/cross-device testing, and hosting configuration introduced in **Module 04**.

---

## 1. Module 04 Database Migration

**File:** `supabase/migrations/20261226000002_module04_event_publishing.sql`

This is a **non-destructive** migration layered on top of Module 02 (`20261226000001_module02_initial_schema.sql`). It never drops tables or resets existing data.

### What It Adds
1. **Updated immutable-column trigger (`protect_event_immutable_columns`)**
   - Locks `organiser_id` and `slug` permanently so printed QR codes never silently break after editing an event title.
   - Blocks direct client `UPDATE`s to `status`, `published_at`, and `expires_at` unless triggered inside a trusted lifecycle RPC.
   - Validates lifecycle transitions: `draft → published`, `published → draft`, `published → archived`, `draft → archived`, `archived → draft`.
2. **Safe metadata update RLS policy (`events_update_own_published`)**
   - Lets permanent organisers update permitted metadata on their own published events while keeping `privacy_mode` locked to `link_and_qr`.
3. **Trusted `SECURITY DEFINER` lifecycle RPCs (`authenticated` only):**
   - `public.publish_event(p_event_id uuid)` — atomic, idempotent, checks ownership, required readiness fields, slug format, and **blocks unsupported `passcode` / `approval_required` modes**.
   - `public.unpublish_event(p_event_id uuid)` — `published → draft` (disables guest access, preserves slug & data).
   - `public.archive_event(p_event_id uuid)` — `draft | published → archived` (disables guest access, preserves data).
   - `public.restore_event(p_event_id uuid)` — `archived → draft` (never publishes automatically).
   - `public.update_published_event(...)` — updates permitted metadata on an owned published event without changing `slug`, `status`, or `privacy_mode`.
4. **Narrow public event lookup RPC (`anon` & `authenticated`):**
   - `public.get_public_event(p_slug text)` — returns **only** `title`, `description`, `slug`, `event_type`, `event_date`, `location`, `cover_image_path`, `allow_uploads`, `allow_downloads`, `allow_likes`, `published_at`, `expires_at` for valid, `published`, `link_and_qr`, unexpired events. Returns 0 rows for drafts, archived, expired, restricted, or invalid slugs.
   - Never exposes `organiser_id`, email, phone, profiles, billing, memberships, or moderation records.

### How to Apply
1. Open your Supabase Dashboard → **SQL Editor** → **New query**.
2. Paste the entire contents of `supabase/migrations/20261226000002_module04_event_publishing.sql`.
3. Click **Run** and confirm success.

*(Or via Supabase CLI: `npx supabase db push`)*

### Quick Verification Query (SQL Editor)
```sql
select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'publish_event',
    'unpublish_event',
    'archive_event',
    'restore_event',
    'update_published_event',
    'get_public_event'
  )
order by routine_name;
```
Confirm all **6** functions are returned.

---

## 2. Event Lifecycle Summary

| Status | Visible to Organiser | Visible to Guests (`/e/:slug`) | Allowed Actions |
|---|---|---|---|
| `draft` | Yes | No | Open, Edit, Duplicate, Publish (`link_and_qr` only), Archive, Delete |
| `published` | Yes | Yes (if unexpired & `link_and_qr`) | Open, View guest page, Share & QR, Edit details, Unpublish, Archive |
| `archived` | Yes | No | Open, Restore to draft |
| `expired` | Yes | No | Open (details retained) |

---

## 3. Public Event URLs & `VITE_APP_URL`

- **URL format:** `<VITE_APP_URL>/e/<slug>` (e.g., `https://fingersnap.app/e/pcu-hackathon-2027-x7k92m`).
- Slugs include a 6-character random suffix generated via `crypto.getRandomValues` (non-Latin titles fall back cleanly to `event-<suffix>`).
- Slugs are immutable after creation so existing QR codes remain valid when the event title changes.
- **Environment variable:** Set `VITE_APP_URL` in `.env.local` (dev) and your hosting dashboard (production).
  - Never hardcode `localhost` in production QR codes.
  - When running against `localhost`, `127.0.0.1`, `[::1]`, or `*.local`, FingerSnap explicitly warns that phones on another network cannot open a localhost QR code.

---

## 4. Local & Cross-Device QR Testing

1. Start the dev server accessible on your local network:
   ```powershell
   npm run dev -- --host
   ```
2. Find your computer's LAN IP (e.g. `192.168.1.25`) or run a HTTPS dev tunnel.
3. Set `VITE_APP_URL=http://192.168.1.25:5173` in `.env.local` and restart Vite.
4. Open `/dashboard/events/:id/share`, download the QR PNG/SVG or A4 poster, and scan from a phone connected to the same Wi-Fi network.
5. Remember to add your LAN/tunnel callback URLs to Supabase **Authentication → URL Configuration** if testing login on the phone too.

---

## 5. QR Generation & Printable Poster Architecture

- **100% browser-local QR generation** via `qrcode.react` (`QRCodeSVG`) — zero external QR APIs.
- High-contrast WCAG luminance validation (`getContrastRatio` / `isQrColorReadable`) warns below `4.5:1` and blocks PNG/poster export below `3.2:1`.
- Optional centered FingerSnap mark automatically raises error correction to `level="H"`.
- Exports:
  - **SVG** (vector QR)
  - **PNG** (`512`, `1024`, or `2048` px with quiet zone margin)
  - **A4 Portrait Poster PNG** (`1240×1754 px` rendered locally via HTML5 Canvas across **Minimal**, **Celebration**, and **Modern** templates)
  - **Print / Save PDF** (`@media print` isolates `#printable-poster` cleanly on a single A4 page)
- QR visual customisation preferences are stored per event strictly in `localStorage` on the current browser (explicitly labelled in the UI).

---

## 6. Hosting Configuration (Vercel SPA Routing)

`vercel.json` is configured with a catch-all rewrite to `/index.html` (excluding `/assets/*` and `/favicon/*`) so direct navigation and refreshes on `/e/:slug`, `/dashboard/events/:id/share`, and auth callback routes resolve cleanly.

---

## 7. Current Module 04 Scope Limits

- Public event pages (`/e/:slug`) display event metadata and an honest empty guest-album shell.
- Production guest photo/video uploads, anonymous guest sessions/memberships, Supabase Storage media pipelines, realtime galleries, production likes, and moderation queues belong to **Module 05+**.
- `passcode` and `approval_required` events stay private drafts until their guest verification flows are implemented.
- Posters intentionally advertise *"Scan to open the event album"* — not photo uploading — until production uploads launch.
