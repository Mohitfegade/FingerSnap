# FingerSnap — Supabase Setup Guide (Module 02)

Follow these steps to connect your local or deployed FingerSnap frontend to a live Supabase project. Never commit real keys or passwords to Git.

---

## 1. Create a Supabase Project

1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click **New project**.
3. Choose your organization, name the project `fingersnap` (or `fingersnap-dev` for development), pick a region close to your users (for India, **Mumbai — `ap-south-1`**), and set a strong database password stored in your password manager.
4. Wait for the project to finish provisioning.

---

## 2. Find the Project URL

1. In your Supabase Dashboard, open **Project Settings** → **API** (or **Data API**).
2. Copy the **Project URL**, which looks like:
   ```text
   https://<your-project-ref>.supabase.co
   ```

---

## 3. Find the Publishable Key

1. Open **Project Settings** → **API Keys**.
2. Copy your **Publishable key** (`sb_publishable_...`).
3. If your project uses legacy API keys, you may alternatively copy the **anon / public** JWT key as `VITE_SUPABASE_ANON_KEY`.
4. **Never** copy the `service_role` or `secret` key into any frontend `.env` file.

---

## 4. Configure `.env.local`

1. Copy `.env.example` to `.env.local` in `d:\FingerSnap`:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Fill in your local values (leave `VITE_GOOGLE_AUTH_ENABLED=false` until Google OAuth is configured in Step 7):
   ```dotenv
   VITE_APP_NAME=FingerSnap
   VITE_APP_URL=http://localhost:5173

   VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...

   VITE_GOOGLE_AUTH_ENABLED=false
   ```
3. Confirm `.env.local` is ignored by Git (`.gitignore` already ignores `.env`, `.env.*`, and `*.local`).
4. Restart `npm run dev` whenever `.env.local` changes.

---

## 5. Apply Database Migrations

The version-controlled SQL migration lives at:

```text
supabase/migrations/20261226000001_module02_initial_schema.sql
```

### Option A — Supabase SQL Editor (Quickest)
1. Open your Supabase Dashboard → **SQL Editor** → **New query**.
2. Paste the entire contents of `supabase/migrations/20261226000001_module02_initial_schema.sql`.
3. Click **Run**. Verify it completes with no errors.

### Option B — Supabase CLI
```powershell
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

The migration is non-destructive and creates:
- Tables: `profiles`, `events`, `event_members`, `event_media`, `media_likes`, `media_reports`, `event_plans`
- Helper functions: `set_updated_at()`, `is_permanent_user()`, `handle_new_user()`, `protect_event_immutable_columns()`
- Least-privilege column `GRANT`s and Row Level Security (RLS) policies on every table
- Provisional read-only seed rows inside `event_plans`

### Module 04 Migration (Required for Publishing & Public `/e/:slug`)
After applying Module 02, also apply:

```text
supabase/migrations/20261226000002_module04_event_publishing.sql
```

This adds lifecycle RPC functions (`publish_event`, `unpublish_event`, `archive_event`, `restore_event`, `update_published_event`), the narrow public lookup RPC (`get_public_event`), strict slug/ownership immutability, and safe published-event update RLS. See [MODULE_04_SETUP.md](./MODULE_04_SETUP.md) for verification queries and cross-device QR testing notes.

### Module 05 Migration (Required for Guest Participation & Memberships)
After applying Modules 02 and 04, also apply:

```text
supabase/migrations/20261226000003_module05_guest_memberships.sql
```

Then enable **Allow anonymous sign-ins** inside **Authentication → Sign In / Providers** in Supabase Dashboard. See [MODULE_05_SETUP.md](./MODULE_05_SETUP.md) for verification queries, CAPTCHA/Turnstile hardening, and venue Wi-Fi rate-limit notes.

### Module 06 Migrations (Required for Cloud Media Storage & Uploads)
After applying Modules 02, 04, and 05, apply these three migrations in order:

```text
supabase/migrations/20261226000004_module06_media_storage.sql
supabase/migrations/20261226000005_module06_storage_policy_fix.sql
supabase/migrations/20261226000006_fix_anon_cover_policy_grant.sql
```

See [MODULE_06_SETUP.md](./MODULE_06_SETUP.md) for private Storage bucket details, plan limits, and cleanup SQL.

---

## 6. Configure Email Authentication

1. Open **Authentication** → **Providers** → **Email**.
2. Ensure **Enable Email provider** is turned **ON**.
3. For strong passwords, open **Authentication** → **Policies** / **Password Security** and set a minimum password length of **8 characters** (letters + digits recommended).

---

## 7. Configure Google Authentication (Optional)

### A. Google Cloud Console
1. Open [https://console.cloud.google.com/](https://console.cloud.google.com/) and select or create a project.
2. Go to **APIs & Services** → **OAuth consent screen** (configure External, add app name `FingerSnap`, support email, and test users while in Testing mode).
3. Go to **APIs & Services** → **Credentials** → **Create Credentials** → **OAuth client ID** → **Web application**.
4. Add **Authorized JavaScript origins**:
   - Local dev: `http://localhost:5173`
   - Production: `https://<your-production-domain>`
5. Add **Authorized redirect URIs**:
   - `https://<your-project-ref>.supabase.co/auth/v1/callback`
6. Save and copy the **Client ID** and **Client Secret**.

### B. Supabase Google Provider
1. In Supabase Dashboard, open **Authentication** → **Providers** → **Google**.
2. Toggle **Enable Google provider** **ON**.
3. Paste your Google **Client ID** and **Client Secret** (never put the Client Secret in the frontend!).
4. Save changes.

### C. Enable the Button in the App
Set in `.env.local` (and in Vercel environment variables for production):
```dotenv
VITE_GOOGLE_AUTH_ENABLED=true
```
Restart `npm run dev`.

---

## 8. Configure Redirect URLs

In Supabase Dashboard → **Authentication** → **URL Configuration**:

- **Site URL** (local dev or production primary):
  - Local dev: `http://localhost:5173`
  - Production: `https://<your-production-domain>`
- **Additional Redirect URLs** (add all that apply):
  - `http://localhost:5173/**`
  - `https://<your-production-domain>/auth/callback`
  - `https://<your-production-domain>/auth/callback**` *(required so `?returnTo=...` query parameters are allowed)*
  - `https://<your-production-domain>/reset-password`
  - `https://<your-production-domain>/verify-email` *(optional)*

---

## 9. Enable Email Verification

1. Open **Authentication** → **Providers** → **Email**.
2. Toggle **Confirm email** **ON**.
3. Optionally customize email templates under **Authentication** → **Email Templates** (**Confirm signup** and **Reset password**).
4. Note: Supabase's built-in mailer has strict hourly rate limits for development; configure custom SMTP (e.g., Resend / Postmark / SES) before public launch.

---

## 10. Confirm the Database Setup Is Working

1. In **Table Editor**, confirm all 7 tables appear with the RLS shield badge enabled:
   - `profiles`, `events`, `event_members`, `event_media`, `media_likes`, `media_reports`, `event_plans`
2. Open `event_plans` and confirm 4 active rows exist (`free`, `basic`, `premium`, `pro`).
3. Run a quick verification query in **SQL Editor**:
   ```sql
   select tablename, rowsecurity
   from pg_tables
   where schemaname = 'public'
     and tablename in (
       'profiles', 'events', 'event_members',
       'event_media', 'media_likes', 'media_reports', 'event_plans'
     )
   order by tablename;
   ```
   Every row should return `rowsecurity = true`.
4. Sign up via `/signup` in the app, confirm the email, sign in, and verify:
   - A matching row is created in `public.profiles`.
   - Creating a draft at `/create-event` inserts a row in `public.events` with `status = 'draft'`.
   - Logging in with a **second** test account cannot see or edit the first account's profile or draft events.

---

## 11. Run the Project Locally

```powershell
npm install
npm run dev      # http://localhost:5173
npm run lint     # oxlint
npm run build    # production build -> dist/
npm run preview  # preview dist/ locally
```

*(Note: `/` and `/demo` work offline/without Supabase credentials. Protected organiser routes and authentication screens clearly display setup instructions until `.env.local` is configured.)*

---

## 12. Module 06 — Cloud Media Storage & Uploads

After applying Modules 02, 04, and 05 and enabling **Anonymous Sign-Ins**, follow [MODULE_06_SETUP.md](MODULE_06_SETUP.md) to apply `supabase/migrations/20261226000004_module06_media_storage.sql`, verify the three private buckets (`event-media`, `event-thumbnails`, `event-covers`), confirm the 50 MB project upload limit, and run the live cloud upload checklist.
