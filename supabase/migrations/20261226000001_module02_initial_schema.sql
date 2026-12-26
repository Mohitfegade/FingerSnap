-- =============================================================================
-- FingerSnap — Module 02 Initial Schema Migration
-- File: supabase/migrations/20261226000001_module02_initial_schema.sql
--
-- Non-destructive migration: creates tables, enums/checks, indexes, triggers,
-- grants, Row Level Security (RLS) policies, and initial read-only event_plans.
-- Does NOT drop existing tables or reset an existing database.
-- =============================================================================

-- Ensure pgcrypto is available for gen_random_uuid()
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Utility functions
-- -----------------------------------------------------------------------------

-- Keeps updated_at accurate on row modification
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- True only for permanent (non-anonymous) Supabase authenticated users.
-- Distinguishes organiser accounts from future Supabase anonymous guest users.
create or replace function public.is_permanent_user()
returns boolean
language sql
stable
as $$
  select
    auth.uid() is not null
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

-- -----------------------------------------------------------------------------
-- TABLE 1: profiles
-- Application-specific organiser data linked 1:1 with auth.users.
-- Auth email & credentials remain strictly in auth.users.
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  avatar_url text,
  phone text,
  organisation_name text,
  organiser_type text check (
    organiser_type is null
    or organiser_type in (
      'individual',
      'photographer',
      'event_organiser',
      'college_committee',
      'community_manager',
      'business',
      'other'
    )
  ),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- Automatically create a profile row on email or Google signup without ever
-- blocking registration if metadata is missing or malformed.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  raw_name text;
  raw_avatar text;
  is_anon boolean;
begin
  is_anon := coalesce((new.raw_app_meta_data ->> 'provider') = 'anonymous', false)
             or coalesce(new.is_anonymous, false);

  if is_anon then
    return new;
  end if;

  raw_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'given_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Organiser'
  );

  raw_avatar := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
  );

  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, left(raw_name, 80), raw_avatar)
  on conflict (id) do nothing;

  return new;
exception
  when others then
    raise warning 'handle_new_user skipped profile creation for %: %', new.id, sqlerrm;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- TABLE 2: events
-- Organiser-owned event albums. Draft creation never publishes automatically.
-- Guest access remains closed during Module 02.
-- -----------------------------------------------------------------------------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 80),
  description text check (description is null or char_length(description) <= 400),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 64),
  event_type text not null default 'wedding' check (
    event_type in (
      'wedding',
      'birthday',
      'hackathon',
      'college_festival',
      'corporate',
      'conference',
      'concert',
      'trip',
      'other'
    )
  ),
  event_date date,
  location text not null check (char_length(trim(location)) between 2 and 120),
  cover_image_path text,
  status text not null default 'draft' check (
    status in ('draft', 'published', 'archived', 'expired')
  ),
  privacy_mode text not null default 'link_and_qr' check (
    privacy_mode in ('link_and_qr', 'passcode', 'approval_required')
  ),
  allow_uploads boolean not null default true,
  allow_downloads boolean not null default true,
  allow_likes boolean not null default true,
  require_approval boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  published_at timestamptz,
  expires_at timestamptz
);

create index if not exists idx_events_organiser_updated
  on public.events (organiser_id, updated_at desc);

create index if not exists idx_events_status
  on public.events (status);

create trigger trg_events_updated_at
  before update on public.events
  for each row
  execute function public.set_updated_at();

-- Defense in depth: prevent client-side ownership transfer or status escalation
create or replace function public.protect_event_immutable_columns()
returns trigger
language plpgsql
as $$
begin
  if new.organiser_id is distinct from old.organiser_id then
    raise exception 'Event ownership cannot be changed via standard updates.';
  end if;
  if new.status is distinct from old.status then
    raise exception 'Event status cannot be modified directly during Module 02.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_events_protect_immutable on public.events;
create trigger trg_events_protect_immutable
  before update on public.events
  for each row
  execute function public.protect_event_immutable_columns();

-- -----------------------------------------------------------------------------
-- TABLE 3: event_members
-- Structural preparation for future guest / moderator participation.
-- events.organiser_id remains the single source of truth for ownership.
-- -----------------------------------------------------------------------------
create table if not exists public.event_members (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null default 'Guest' check (char_length(trim(display_name)) between 1 and 60),
  role text not null default 'guest' check (role in ('guest', 'moderator')),
  joined_at timestamptz not null default timezone('utc', now()),
  unique (event_id, user_id)
);

create index if not exists idx_event_members_event
  on public.event_members (event_id);

create index if not exists idx_event_members_user
  on public.event_members (user_id);

-- -----------------------------------------------------------------------------
-- TABLE 4: event_media
-- Stores storage object paths only (never permanent public URLs or signed URLs).
-- Production uploads are NOT implemented in Module 02.
-- -----------------------------------------------------------------------------
create table if not exists public.event_media (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  uploader_id uuid references auth.users (id) on delete set null,
  storage_path text not null,
  thumbnail_path text,
  media_type text not null check (media_type in ('photo', 'video')),
  mime_type text not null,
  file_size bigint not null check (file_size > 0),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  video_duration integer check (video_duration is null or video_duration >= 0),
  moderation_status text not null default 'pending' check (
    moderation_status in ('pending', 'approved', 'rejected')
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_event_media_event_created
  on public.event_media (event_id, created_at desc);

create index if not exists idx_event_media_moderation
  on public.event_media (event_id, moderation_status);

create trigger trg_event_media_updated_at
  before update on public.event_media
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- TABLE 5: media_likes
-- No client-controlled like counts; aggregate counts derive from this table.
-- -----------------------------------------------------------------------------
create table if not exists public.media_likes (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.event_media (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (media_id, user_id)
);

create index if not exists idx_media_likes_media
  on public.media_likes (media_id);

create index if not exists idx_media_likes_user_created
  on public.media_likes (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- TABLE 6: media_reports
-- Internal moderation reports — never exposed publicly.
-- -----------------------------------------------------------------------------
create table if not exists public.media_reports (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.event_media (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  reason text not null check (char_length(trim(reason)) between 2 and 80),
  description text check (description is null or char_length(description) <= 500),
  status text not null default 'pending' check (
    status in ('pending', 'reviewed', 'dismissed', 'action_taken')
  ),
  created_at timestamptz not null default timezone('utc', now()),
  resolved_at timestamptz
);

create index if not exists idx_media_reports_status_created
  on public.media_reports (status, created_at desc);

create index if not exists idx_media_reports_media
  on public.media_reports (media_id);

-- -----------------------------------------------------------------------------
-- TABLE 7: event_plans
-- Read-only pricing catalogue using integer paise values.
-- Ordinary users cannot insert, update, or delete plans or assign entitlements.
-- -----------------------------------------------------------------------------
create table if not exists public.event_plans (
  id text primary key,
  name text not null,
  price_in_paise integer not null check (price_in_paise >= 0),
  photo_limit integer not null check (photo_limit >= 0),
  video_limit integer not null check (video_limit >= 0),
  storage_limit_bytes bigint not null check (storage_limit_bytes >= 0),
  duration_days integer not null check (duration_days > 0),
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

-- Proposed experimental launch plans (values remain configurable; payments inactive)
insert into public.event_plans (
  id,
  name,
  price_in_paise,
  photo_limit,
  video_limit,
  storage_limit_bytes,
  duration_days,
  features,
  is_active
)
values
  (
    'free',
    'Free',
    0,
    30,
    0,
    157286400, -- 150 MB provisional
    2,
    '["30 photos", "2 days storage", "QR code sharing", "Guest uploads without account", "Likes and favourites"]'::jsonb,
    true
  ),
  (
    'basic',
    'Basic',
    29900,
    200,
    0,
    1073741824, -- 1 GB provisional
    15,
    '["200 photos", "15 days storage", "QR code sharing", "Live slideshow", "Album downloads"]'::jsonb,
    true
  ),
  (
    'premium',
    'Premium',
    79900,
    1000,
    25,
    10737418240, -- 10 GB provisional
    30,
    '["1,000 photos", "Limited video uploads", "30 days storage", "Custom branding", "Live slideshow", "Bulk download", "Moderation tools"]'::jsonb,
    true
  ),
  (
    'pro',
    'Pro',
    149900,
    3000,
    100,
    32212254720, -- 30 GB provisional
    90,
    '["3,000 photos", "Higher video allowance", "90 days storage", "Custom branding", "Advanced moderation", "Sponsor branding", "Event analytics"]'::jsonb,
    true
  )
on conflict (id) do nothing;

-- =============================================================================
-- ROW LEVEL SECURITY & LEAST-PRIVILEGE GRANTS
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_members enable row level security;
alter table public.event_media enable row level security;
alter table public.media_likes enable row level security;
alter table public.media_reports enable row level security;
alter table public.event_plans enable row level security;

-- Lock down default table privileges first
revoke all on public.profiles from anon, authenticated;
revoke all on public.events from anon, authenticated;
revoke all on public.event_members from anon, authenticated;
revoke all on public.event_media from anon, authenticated;
revoke all on public.media_likes from anon, authenticated;
revoke all on public.media_reports from anon, authenticated;
revoke all on public.event_plans from anon, authenticated;

-- ---- PROFILES GRANTS & POLICIES ----
grant select on public.profiles to authenticated;
grant insert (id, full_name, avatar_url) on public.profiles to authenticated;
grant update (
  full_name,
  avatar_url,
  phone,
  organisation_name,
  organiser_type,
  onboarding_completed
) on public.profiles to authenticated;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (public.is_permanent_user() and id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (public.is_permanent_user() and id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (public.is_permanent_user() and id = auth.uid())
  with check (public.is_permanent_user() and id = auth.uid());

-- ---- EVENTS GRANTS & POLICIES ----
grant select on public.events to authenticated;
grant insert (
  organiser_id,
  title,
  description,
  slug,
  event_type,
  event_date,
  location,
  cover_image_path,
  status,
  privacy_mode,
  allow_uploads,
  allow_downloads,
  allow_likes,
  require_approval
) on public.events to authenticated;
grant update (
  title,
  description,
  event_type,
  event_date,
  location,
  cover_image_path,
  privacy_mode,
  allow_uploads,
  allow_downloads,
  allow_likes,
  require_approval
) on public.events to authenticated;
grant delete on public.events to authenticated;

drop policy if exists "events_select_own" on public.events;
create policy "events_select_own"
  on public.events
  for select
  to authenticated
  using (public.is_permanent_user() and organiser_id = auth.uid());

drop policy if exists "events_insert_own_draft" on public.events;
create policy "events_insert_own_draft"
  on public.events
  for insert
  to authenticated
  with check (
    public.is_permanent_user()
    and organiser_id = auth.uid()
    and status = 'draft'
  );

drop policy if exists "events_update_own_draft" on public.events;
create policy "events_update_own_draft"
  on public.events
  for update
  to authenticated
  using (
    public.is_permanent_user()
    and organiser_id = auth.uid()
    and status = 'draft'
  )
  with check (
    public.is_permanent_user()
    and organiser_id = auth.uid()
    and status = 'draft'
  );

drop policy if exists "events_delete_own_draft" on public.events;
create policy "events_delete_own_draft"
  on public.events
  for delete
  to authenticated
  using (
    public.is_permanent_user()
    and organiser_id = auth.uid()
    and status = 'draft'
  );

-- ---- EVENT MEMBERS GRANTS & POLICIES ----
-- Organisers can view members of their own events; self-joining and moderator
-- assignment remain locked down until guest access flows launch in later modules.
grant select on public.event_members to authenticated;

drop policy if exists "event_members_select_organiser" on public.event_members;
create policy "event_members_select_organiser"
  on public.event_members
  for select
  to authenticated
  using (
    public.is_permanent_user()
    and exists (
      select 1
      from public.events e
      where e.id = event_members.event_id
        and e.organiser_id = auth.uid()
    )
  );

-- ---- EVENT MEDIA GRANTS & POLICIES ----
-- Restricted strictly to owning organisers during Module 02.
grant select on public.event_media to authenticated;

drop policy if exists "event_media_select_organiser" on public.event_media;
create policy "event_media_select_organiser"
  on public.event_media
  for select
  to authenticated
  using (
    public.is_permanent_user()
    and exists (
      select 1
      from public.events e
      where e.id = event_media.event_id
        and e.organiser_id = auth.uid()
    )
  );

-- ---- MEDIA LIKES GRANTS & POLICIES ----
-- Restricted to permanent authenticated user's own likes; guest likes stay closed
-- until event membership validation is implemented.
grant select on public.media_likes to authenticated;

drop policy if exists "media_likes_select_own" on public.media_likes;
create policy "media_likes_select_own"
  on public.media_likes
  for select
  to authenticated
  using (public.is_permanent_user() and user_id = auth.uid());

-- ---- MEDIA REPORTS GRANTS & POLICIES ----
-- Never exposed publicly. Owning organisers may view reports for their own events.
grant select on public.media_reports to authenticated;

drop policy if exists "media_reports_select_organiser" on public.media_reports;
create policy "media_reports_select_organiser"
  on public.media_reports
  for select
  to authenticated
  using (
    public.is_permanent_user()
    and exists (
      select 1
      from public.event_media m
      join public.events e on e.id = m.event_id
      where m.id = media_reports.media_id
        and e.organiser_id = auth.uid()
    )
  );

-- ---- EVENT PLANS GRANTS & POLICIES ----
-- Read-only active plan catalogue; no write grants to ordinary users.
grant select on public.event_plans to anon, authenticated;

drop policy if exists "event_plans_select_active" on public.event_plans;
create policy "event_plans_select_active"
  on public.event_plans
  for select
  to anon, authenticated
  using (is_active = true);
