# FingerSnap — Module 06 Setup Guide (Cloud Media Storage & Uploads)

> Applies to Module 06 migrations applied in order:
> - `supabase/migrations/20261226000004_module06_media_storage.sql`
> - `supabase/migrations/20261226000005_module06_storage_policy_fix.sql`
> - `supabase/migrations/20261226000006_fix_anon_cover_policy_grant.sql`
>
> Prerequisite migrations (all verified **LIVE** on Supabase):
> - `20261226000001_module02_initial_schema.sql`
> - `20261226000002_module04_event_publishing.sql`
> - `20261226000003_module05_guest_memberships.sql` (and **Anonymous Sign-Ins** enabled — verified `true`)

---

## 1. Apply the Module 06 SQL Migrations

1. Open your **Supabase Dashboard** → **SQL Editor** → **New query**.
2. Run [`supabase/migrations/20261226000004_module06_media_storage.sql`](supabase/migrations/20261226000004_module06_media_storage.sql), then [`supabase/migrations/20261226000005_module06_storage_policy_fix.sql`](supabase/migrations/20261226000005_module06_storage_policy_fix.sql), then [`supabase/migrations/20261226000006_fix_anon_cover_policy_grant.sql`](supabase/migrations/20261226000006_fix_anon_cover_policy_grant.sql) in exact order.
3. All three are **non-destructive**:
   - `000004`: Creates/configures 3 **private** Storage buckets (`public = false`), adds `events.plan_id` (default `'free'`, immutable to client updates), extends `public.event_media`, and installs 12 least-privilege `SECURITY DEFINER` RPCs and `storage.objects` RLS policies.
   - `000005`: Aligns `protect_event_immutable_columns()` lifecycle session flags and replaces inline `storage.objects` subqueries with `SECURITY DEFINER` helpers.
   - `000006`: Grants `anon` execute on `is_event_owner_by_object_name` (returns `false` for `anon`) for pre-join custom covers and qualifies `finalize_media_upload` RHS columns with `v_row.*` to eliminate PostgreSQL `42702`.

### Verify Migration & Buckets

Run in SQL Editor:

```sql
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('event-media', 'event-thumbnails', 'event-covers')
order by id;

select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'get_event_usage', 'reserve_media_upload', 'mark_media_uploading',
    'finalize_media_upload', 'fail_media_upload', 'list_event_media',
    'list_my_event_uploads', 'list_organiser_media', 'moderate_event_media',
    'delete_event_media', 'update_event_cover', 'reconcile_stale_media_uploads'
  )
order by routine_name;
```

Expect **3 private buckets** (`public = false`) and **12 RPCs**.

---

## 2. Storage Buckets & Path Conventions

All buckets are strictly **PRIVATE**. Only object paths are stored in PostgreSQL — **never** permanent public URLs or signed URLs.

| Bucket | Path Pattern | Size Ceiling | Allowed MIME Types |
| --- | --- | --- | --- |
| `event-media` | `{event_id}/{uploader_id}/{media_uuid}.{ext}` | 50 MB (photos capped at **15 MB** in RPC) | `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm`, `video/quicktime` |
| `event-thumbnails` | `{event_id}/{uploader_id}/{media_uuid}.webp` | 2 MB | `image/webp`, `image/jpeg` |
| `event-covers` | `{event_id}/{cover_uuid}.webp` (stored as `cover:{path}` in `events.cover_image_path`) | 5 MB | `image/webp`, `image/jpeg`, `image/png` |

> **Note:** Check **Storage → Configuration / Settings** in your Supabase Dashboard to confirm your project plan's global **File upload size limit** is at least **50 MB** if you enable video uploads on Premium/Pro test events. (Free Supabase projects default to 50 MB per file.)

---

## 3. Storage Access Policies & Signed URL Expiry

- **Unauthenticated visitors:** Cannot upload, list, or read `event-media` / `event-thumbnails`. On `event-covers`, they may only read the exact object referenced by a `published`, `link_and_qr`, unexpired event's `cover_image_path`.
- **Active event members (anonymous guests or signed-in users):**
  - Can upload only to their own reserved `{event_id}/{auth.uid()}/{uuid}.{ext}` path when `allow_uploads = true` and the event is `published`, `link_and_qr`, and unexpired.
  - Can view `ready` + `approved` media for their joined event and their own uploads (including `pending`).
  - Can delete only their own media (removing both DB row and Storage objects).
- **Owning organisers:** Full read/upload/moderate/delete access across their owned events (including `pending` and `rejected` items and `event-covers`).
- **Signed URL lifetime:** Short-lived signed URLs default to **900 seconds (15 minutes)** and are cached in memory per session (refreshed 60 seconds before expiry, cleared on sign-out). **Limitation:** Once a signed URL has been issued, anyone possessing that URL can fetch the object until its TTL expires.

---

## 4. Plan Limits & Video Testing

Actual limits are enforced **atomically server-side** using `SELECT ... FOR UPDATE` on the parent `public.events` row during `reserve_media_upload` so concurrent uploads cannot exceed plan capacity:

| Plan ID | Photos | Videos | Storage Ceiling (provisional) | Duration |
| --- | --- | --- | --- | --- |
| `free` (default) | 30 | **0** | 150 MB | 2 days |
| `basic` | 200 | **0** | 1 GB | 15 days |
| `premium` | 1,000 | **25** | 10 GB | 30 days |
| `pro` | 3,000 | **100** | 30 GB | 90 days |

**Ordinary clients cannot change `events.plan_id`.** To test video uploads on a single dedicated test event, promote that event explicitly in the **Supabase SQL Editor**:

```sql
begin;
select set_config('fingersnap.allow_plan_change', 'true', true);
update public.events
set plan_id = 'premium'
where id = '<YOUR_TEST_EVENT_UUID>';
commit;
```

---

## 5. Media Processing & Upload Lifecycle

1. **Client-side validation (`mediaValidation.js`):** Magic-byte signature check (JPEG/PNG/WebP/MP4/WebM/MOV), rejects empty files, SVG/XML/HTML/executables, and HEIC/HEIF with clear guidance.
2. **Client-side optimisation (`imageProcessor.js` / `videoProcessor.js`):**
   - Photos: resized to max **2560px** long edge at **87%** quality via `browser-image-compression` (Web Worker), EXIF orientation preserved, location metadata stripped, PNG alpha preserved, **480px** WebP thumbnail generated (JPEG fallback).
   - *Disclosure:* Downloads serve the optimised gallery image, not the untouched camera RAW/original.
   - Videos: metadata (`duration`, `width`, `height`) and **480px** poster frame extracted via detached `<video preload="metadata">` with strict `finally` memory cleanup. Heavy client-side transcoding is intentionally avoided.
3. **Upload queue (`uploadService.js` / `useUploadQueue.js`):**
   - Max **20 files** per batch, max **3 simultaneous** uploads, duplicate selection check within the batch.
   - **Standard upload** for files `<= 6 MB`; **TUS resumable upload** (`tus-js-client` to `/storage/v1/upload/resumable`, 6 MB chunks, real transferred-byte progress, abort & retry) for larger files and videos.
   - Atomic lifecycle: `reserve_media_upload` → `mark_media_uploading` → Storage upload + thumbnail upload → idempotent `finalize_media_upload` (verifies `storage.objects` existence).
   - Failed/cancelled uploads call `fail_media_upload` and best-effort delete partial objects. **Note:** Uploads cannot resume automatically across a full browser tab reload.

---

## 6. Orphaned Object Cleanup & Reconciliation

- **Stale DB reservations:** Run periodically via SQL Editor or a future scheduled Edge Function:
  ```sql
  select public.reconcile_stale_media_uploads(2);
  ```
- **Inspect potential orphan objects** (uploaded to `event-media` with no matching `ready` row older than 24 hours):
  ```sql
  select o.name, o.created_at, (o.metadata ->> 'size')::bigint as bytes
  from storage.objects o
  left join public.event_media m on m.storage_path = o.name
  where o.bucket_id = 'event-media'
    and m.id is null
    and o.created_at < timezone('utc', now()) - interval '24 hours'
  order by o.created_at desc
  limit 100;
  ```
  Delete confirmed orphans using the Supabase Storage API or Dashboard — never blindly run raw `DELETE FROM storage.objects`.

---

## 7. Storage & Bandwidth Cost Considerations (Estimates Only)

Assuming optimised photos average **~600 KB** (`~18 KB` thumbnail) and short compressed 1080p clips average **~20 MB**:
- **50 guests** (avg 4 photos each = 200 photos): ~120 MB originals + ~3.6 MB thumbnails.
- **200 guests** (avg 4 photos = 800 photos): ~480 MB originals + ~14.4 MB thumbnails.
- **500 guests** (avg 4 photos = 2,000 photos): ~1.2 GB originals + ~36 MB thumbnails.
- **1,000 guests** (avg 4 photos = 4,000 photos): ~2.4 GB originals + ~72 MB thumbnails.

Egress dominates once guests browse galleries repeatedly; loading **480px thumbnails** in the grid and fetching full-size photos/videos only in the viewer reduces initial gallery egress by ~95%+. Evaluate Cloudflare R2 migration once monthly Storage/Egress approaches Supabase Pro overages.

---

## 8. Manual Live Test Checklist (Tests A–G)

1. **Photo upload (Test A):** Publish event → join as guest → upload JPG, PNG, WebP → verify rows in `event_media` (`upload_status = 'ready'`) and objects in `event-media` + `event-thumbnails` → refresh and confirm persistence.
2. **Video upload (Test B):** Promote a single test event to `premium` (SQL above) → upload MP4 → verify thumbnail, duration badge, playback, refresh.
3. **Batch/cancel/retry (Test C):** Select 4+ files → remove one → upload → cancel one → retry failed → verify no duplicate DB rows.
4. **Cross-browser sharing (Test D):** Browser A joins & uploads → Browser B joins independently → refresh → verify photo appears with contributor name (zero `user_id`/email).
5. **Approval workflow (Test E):** Enable `Require approval` → guest uploads → verify `Pending approval` in `My uploads` and hidden from other guests → approve at `/dashboard/events/:id/media` → verify guest visibility → repeat rejection check.
6. **Event restrictions (Test F):** Disable uploads / unpublish event → verify guest upload controls lock cleanly → restore event → verify approved media remains intact.
7. **Limits (Test G):** Test oversized file (>15 MB photo), unsupported file (SVG/HEIC/TXT), empty file, duplicate selection, >20 files, video on `free` plan, and reaching 30-photo cap.
8. **Custom cover:** Upload custom cover in `/create-event` Step 2 (reposition focal point) → verify on Dashboard card, Event Detail, `/e/:slug`, Share page, and A4 poster → duplicate event and verify duplicate uses preset/null safely.

---

## 9. Remaining Configuration & Future Modules

- No new frontend secrets are required. Never place `service_role` keys in `.env.local`.
- **Module 07 (planned):** Realtime gallery sync, production likes & favourites, most-liked sorting.
- **Future:** Automated retention/expiration cleanup Edge Function, bulk ZIP downloads, Razorpay plan checkout, Cloudflare R2 evaluation.
