# FingerSnap — Module 05 Setup Guide (Guest Participation & Event Memberships)

This guide covers Supabase anonymous authentication, the Module 05 database migration, membership privacy rules, CAPTCHA/rate-limit protection, and venue capacity planning.

---

## 1. Module 05 Database Migration

**File:** `supabase/migrations/20261226000003_module05_guest_memberships.sql`

Non-destructive migration layered on top of Modules 02 & 04.

### What It Adds
1. Extends `public.event_members` with:
   - `membership_status` (`'active' | 'left' | 'removed'`, default `'active'`)
   - `updated_at` (`timestamptz`, auto-updated via `set_updated_at()` trigger)
   - Index `idx_event_members_event_status_joined` for fast organiser participant queries
2. Adds RLS policy `event_members_select_own` so authenticated guests/users can read **only** their own row (direct `INSERT`/`UPDATE`/`DELETE` remain revoked).
3. Adds atomic `SECURITY DEFINER` RPCs:
   - `public.join_event(p_slug, p_display_name)` (`authenticated`)
   - `public.get_my_event_membership(p_slug)` (`authenticated`)
   - `public.update_my_guest_name(p_slug, p_display_name)` (`authenticated`)
   - `public.leave_event(p_slug)` (`authenticated`)
   - `public.get_event_participant_count(p_slug)` (`anon`, `authenticated`) — aggregate count only, zero PII
   - `public.list_event_participants(p_event_id, p_search, p_sort, p_limit, p_offset)` (`authenticated`, organiser-only, **never returns `user_id` or email**)
   - `public.remove_event_participant(p_event_id, p_membership_id)` (`authenticated`, soft removal)
   - `public.restore_event_participant(p_event_id, p_membership_id)` (`authenticated`, restores removed participant)

### How to Apply
1. Open Supabase Dashboard → **SQL Editor** → **New query**.
2. Paste `supabase/migrations/20261226000003_module05_guest_memberships.sql` and click **Run**.
3. Verify all **8** RPC functions exist:
   ```sql
   select routine_name
   from information_schema.routines
   where routine_schema = 'public'
     and routine_name in (
       'join_event', 'get_my_event_membership', 'update_my_guest_name',
       'leave_event', 'get_event_participant_count', 'list_event_participants',
       'remove_event_participant', 'restore_event_participant'
     )
   order by routine_name;
   ```

---

## 2. Enable Supabase Anonymous Authentication

1. Open Supabase Dashboard → **Authentication** → **Sign In / Providers** (or **Settings**).
2. Enable **Allow anonymous sign-ins**.
3. Note: FingerSnap **never** calls `signInAnonymously()` simply because someone opens `/e/:slug`. Anonymous sessions are created silently **only when a guest clicks to join an event**, and an existing permanent organiser session is **never** replaced.

---

## 3. Abuse Protection: CAPTCHA / Turnstile & Rate Limits

Because anonymous sign-ins create records in `auth.users`, enable protections before opening large public events:

1. **CAPTCHA (Recommended for Production):**
   - Create a **Cloudflare Turnstile** (or hCaptcha) site key and secret key.
   - Enable **Bot and Abuse Protection** in Supabase **Authentication → Settings**.
   - Paste the secret key into Supabase; pass the site key cleanly when wiring captcha tokens in a future production hardening step.
2. **Rate Limits:**
   - Supabase's default anonymous sign-in rate limit is ~**30 requests/hour per IP address** (check your project's **Authentication → Rate Limits**).
   - **Important for India/campus venues:** Hundreds of guests on shared **venue Wi-Fi or college NAT** often share a single public IP address! Raise the anonymous sign-in rate limit appropriately for scheduled events *or* instruct guests to use mobile data alongside Wi-Fi.
3. **Cleanup:** Periodically review/prune stale unused anonymous accounts in Supabase using scheduled maintenance jobs without removing accounts tied to retained event media.

---

## 4. Guest Identity Persistence & Limitations

- Anonymous guest identity persists in browser `localStorage` (`fingersnap-supabase-auth`).
- Returning guests on the same phone browser skip the Join modal and keep their exact event-specific display name.
- **Limitations:** Clearing browser storage, using Private/Incognito tabs, or switching devices creates a new anonymous identity. Do **not** promise permanent cross-device guest identity without optional account linking in a future release.
- Organisers visiting another organiser's event reuse their existing permanent identity with `guest` role on that event. Leaving an event never signs out a permanent organiser account and never leaves unrelated events.

---

## 5. Event Lifecycle & Membership Behaviour

- **Unpublish / Archive / Expired:** Public event lookup and `get_my_event_membership` immediately return empty — restricted event details disappear from guest view, while membership records remain preserved in PostgreSQL.
- **Republish:** Existing active memberships restore automatically without creating duplicates.
- **Organiser Removal:** Soft-sets `membership_status = 'removed'` so guests cannot automatically rejoin and future media ownership remains intact. Organisers can restore removed participants anytime from `/dashboard/events/:id/participants`.

---

## 6. Estimated Event Capacity Planning (Not Load-Tested)

These figures are **architectural estimates**, not completed load-test benchmarks:

| Event Size | Shared Venue Wi-Fi Note | Recommended Prep |
|---|---|---|
| **50 guests** | Default/low IP contention | Confirm anonymous auth ON; standard Supabase tier |
| **200 guests** | ~100–200 may share 1 venue NAT IP | Increase Supabase anon auth per-IP rate limit before event start |
| **500 guests** | Heavy burst during opening/encore | Raise per-IP limit, enable Turnstile/CAPTCHA, consider Pro plan connection pool |
| **1,000+ guests** | Peak spike (100+ joins/min) | Dedicated load test prior to launch, raised Supabase Auth limits, CDN caching on public reads, custom cleanup policies |

---

## 7. Remaining Scope (Module 06+)

Production photo/video uploads, Supabase Storage buckets, signed URLs, production likes, realtime media galleries, live slideshows, and payments belong to subsequent modules.
