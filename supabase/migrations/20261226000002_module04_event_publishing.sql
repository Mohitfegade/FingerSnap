-- =============================================================================
-- FingerSnap — Module 04 Event Publishing & Controlled Public Lookup Migration
-- File: supabase/migrations/20261226000002_module04_event_publishing.sql
--
-- Non-destructive migration layered on top of Module 02.
-- Preserves all existing tables, data, RLS policies, and column grants.
-- Adds:
--   1. Updated immutable-column trigger enforcing strict lifecycle transitions
--      (Draft -> Published -> Draft, Draft/Published -> Archived -> Draft)
--      and locking organiser_id + slug forever once created.
--   2. Safe organiser RLS update policy for permitted metadata on published events.
--   3. SECURITY DEFINER RPCs for atomic validated lifecycle operations:
--        - public.publish_event(p_event_id uuid)
--        - public.unpublish_event(p_event_id uuid)
--        - public.archive_event(p_event_id uuid)
--        - public.restore_event(p_event_id uuid)
--        - public.update_published_event(...)
--   4. Narrow public lookup RPC returning ONLY explicitly safe guest fields:
--        - public.get_public_event(p_slug text)
--      Never exposes organiser_id, email, phone, billing, moderation, or private rows.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enforce strict event immutability & validated status transitions
-- -----------------------------------------------------------------------------
create or replace function public.protect_event_immutable_columns()
returns trigger
language plpgsql
as $$
declare
  lifecycle_allowed boolean;
begin
  -- Ownership and URL slug are immutable across the entire lifecycle so
  -- existing shared links and printed QR codes never silently break.
  if new.organiser_id is distinct from old.organiser_id then
    raise exception 'Event ownership cannot be changed.';
  end if;

  if new.slug is distinct from old.slug then
    raise exception 'Event URL slug cannot be changed once created.';
  end if;

  -- Status, published_at, and expires_at can only mutate inside trusted
  -- lifecycle RPC functions via a transaction-local flag.
  if new.status is distinct from old.status
     or new.published_at is distinct from old.published_at
     or new.expires_at is distinct from old.expires_at then

    lifecycle_allowed := coalesce(current_setting('app.allow_event_lifecycle', true), 'false') = 'true';

    if not lifecycle_allowed then
      raise exception 'Event status and publication timestamps must be updated through lifecycle actions.';
    end if;

    if new.status is distinct from old.status then
      if not (
        (old.status = 'draft' and new.status in ('published', 'archived'))
        or (old.status = 'published' and new.status in ('draft', 'archived'))
        or (old.status = 'archived' and new.status = 'draft')
      ) then
        raise exception 'Invalid event status transition from % to %.', old.status, new.status;
      end if;
    end if;
  end if;

  return new;
end;
$$;

-- Allow permanent organisers to update permitted metadata on their OWN published
-- events while keeping privacy_mode locked to 'link_and_qr' (unpublish first to
-- change access mode). Status, slug, ownership, published_at, expires_at remain
-- revoked from column UPDATE grants.
drop policy if exists "events_update_own_published" on public.events;
create policy "events_update_own_published"
  on public.events
  for update
  to authenticated
  using (
    public.is_permanent_user()
    and organiser_id = auth.uid()
    and status = 'published'
  )
  with check (
    public.is_permanent_user()
    and organiser_id = auth.uid()
    and status = 'published'
    and privacy_mode = 'link_and_qr'
  );

-- -----------------------------------------------------------------------------
-- 2. Lifecycle RPC: publish_event
-- Atomically validates ownership, readiness, slug, and privacy mode before
-- publishing. Idempotent on already-published events.
-- -----------------------------------------------------------------------------
create or replace function public.publish_event(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can publish events.'
      using errcode = '42501';
  end if;

  select *
  into v_event
  from public.events
  where id = p_event_id
    and organiser_id = auth.uid()
  for update;

  if not found then
    raise exception 'Event not found or you do not have permission to publish it.'
      using errcode = '42501';
  end if;

  -- Idempotent: repeated clicks on an already-published event return safely
  if v_event.status = 'published' then
    return v_event;
  end if;

  if v_event.status <> 'draft' then
    raise exception 'Only draft events can be published. Restore archived events to draft first.'
      using errcode = '22023';
  end if;

  -- Validate required readiness fields
  if char_length(trim(coalesce(v_event.title, ''))) < 3 then
    raise exception 'Add an event title with at least 3 characters before publishing.'
      using errcode = '22023';
  end if;

  if v_event.event_type is null then
    raise exception 'Select an event category before publishing.'
      using errcode = '22023';
  end if;

  if v_event.event_date is null then
    raise exception 'Set an event date before publishing.'
      using errcode = '22023';
  end if;

  if char_length(trim(coalesce(v_event.location, ''))) < 2 then
    raise exception 'Add a city or venue location before publishing.'
      using errcode = '22023';
  end if;

  if v_event.slug is null or v_event.slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Event URL slug is invalid.'
      using errcode = '22023';
  end if;

  -- Block unsupported private / PIN-protected modes honestly instead of
  -- silently exposing private events as public.
  if v_event.privacy_mode <> 'link_and_qr' then
    raise exception 'Passcode-protected and approval-required event publishing are not available yet. Switch privacy mode to Link & QR code only, or keep this event as a draft.'
      using errcode = '22023';
  end if;

  perform set_config('app.allow_event_lifecycle', 'true', true);

  update public.events
  set status = 'published',
      published_at = coalesce(published_at, timezone('utc', now()))
  where id = v_event.id
    and organiser_id = auth.uid()
  returning *
  into v_event;

  return v_event;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Lifecycle RPC: unpublish_event (Published -> Draft)
-- Disables guest access immediately while preserving slug, data, and media.
-- -----------------------------------------------------------------------------
create or replace function public.unpublish_event(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can unpublish events.'
      using errcode = '42501';
  end if;

  select *
  into v_event
  from public.events
  where id = p_event_id
    and organiser_id = auth.uid()
  for update;

  if not found then
    raise exception 'Event not found or you do not have permission to modify it.'
      using errcode = '42501';
  end if;

  if v_event.status = 'draft' then
    return v_event;
  end if;

  if v_event.status <> 'published' then
    raise exception 'Only published events can be unpublished.'
      using errcode = '22023';
  end if;

  perform set_config('app.allow_event_lifecycle', 'true', true);

  update public.events
  set status = 'draft'
  where id = v_event.id
    and organiser_id = auth.uid()
  returning *
  into v_event;

  return v_event;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Lifecycle RPC: archive_event (Draft | Published -> Archived)
-- Disables guest access and preserves event details and stored media.
-- -----------------------------------------------------------------------------
create or replace function public.archive_event(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can archive events.'
      using errcode = '42501';
  end if;

  select *
  into v_event
  from public.events
  where id = p_event_id
    and organiser_id = auth.uid()
  for update;

  if not found then
    raise exception 'Event not found or you do not have permission to archive it.'
      using errcode = '42501';
  end if;

  if v_event.status = 'archived' then
    return v_event;
  end if;

  if v_event.status not in ('draft', 'published') then
    raise exception 'Only draft or published events can be archived.'
      using errcode = '22023';
  end if;

  perform set_config('app.allow_event_lifecycle', 'true', true);

  update public.events
  set status = 'archived'
  where id = v_event.id
    and organiser_id = auth.uid()
  returning *
  into v_event;

  return v_event;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Lifecycle RPC: restore_event (Archived -> Draft)
-- Always restores to draft — never publishes automatically.
-- -----------------------------------------------------------------------------
create or replace function public.restore_event(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can restore events.'
      using errcode = '42501';
  end if;

  select *
  into v_event
  from public.events
  where id = p_event_id
    and organiser_id = auth.uid()
  for update;

  if not found then
    raise exception 'Event not found or you do not have permission to restore it.'
      using errcode = '42501';
  end if;

  if v_event.status = 'draft' then
    return v_event;
  end if;

  if v_event.status <> 'archived' then
    raise exception 'Only archived events can be restored to draft.'
      using errcode = '22023';
  end if;

  perform set_config('app.allow_event_lifecycle', 'true', true);

  update public.events
  set status = 'draft'
  where id = v_event.id
    and organiser_id = auth.uid()
  returning *
  into v_event;

  return v_event;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Safe metadata RPC: update_published_event
-- Updates only permitted metadata on an owned published event. Never changes
-- slug, status, ownership, privacy_mode (stays link_and_qr), published_at, or
-- expires_at.
-- -----------------------------------------------------------------------------
create or replace function public.update_published_event(
  p_event_id uuid,
  p_title text,
  p_description text,
  p_event_type text,
  p_event_date date,
  p_location text,
  p_cover_image_path text,
  p_allow_uploads boolean,
  p_allow_downloads boolean,
  p_allow_likes boolean,
  p_require_approval boolean
)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can update published events.'
      using errcode = '42501';
  end if;

  select *
  into v_event
  from public.events
  where id = p_event_id
    and organiser_id = auth.uid()
    and status = 'published'
  for update;

  if not found then
    raise exception 'Published event not found or you do not have permission to edit it.'
      using errcode = '42501';
  end if;

  if char_length(trim(coalesce(p_title, ''))) < 3 then
    raise exception 'Event title must be at least 3 characters.'
      using errcode = '22023';
  end if;

  if p_event_date is null then
    raise exception 'Event date is required.'
      using errcode = '22023';
  end if;

  if char_length(trim(coalesce(p_location, ''))) < 2 then
    raise exception 'Event location must be at least 2 characters.'
      using errcode = '22023';
  end if;

  update public.events
  set title = trim(p_title),
      description = nullif(trim(coalesce(p_description, '')), ''),
      event_type = p_event_type,
      event_date = p_event_date,
      location = trim(p_location),
      cover_image_path = nullif(trim(coalesce(p_cover_image_path, '')), ''),
      allow_uploads = coalesce(p_allow_uploads, true),
      allow_downloads = coalesce(p_allow_downloads, true),
      allow_likes = coalesce(p_allow_likes, true),
      require_approval = coalesce(p_require_approval, false)
  where id = v_event.id
    and organiser_id = auth.uid()
    and status = 'published'
  returning *
  into v_event;

  return v_event;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Narrow public event lookup RPC: get_public_event
-- Callable by guests (anon) and signed-in users (authenticated).
-- Returns ONLY non-sensitive guest-facing fields for a valid, published,
-- link_and_qr, unexpired event. Returns 0 rows for drafts, archived, expired,
-- restricted, or missing slugs so private existence is never disclosed.
-- -----------------------------------------------------------------------------
create or replace function public.get_public_event(p_slug text)
returns table (
  title text,
  description text,
  slug text,
  event_type text,
  event_date date,
  location text,
  cover_image_path text,
  allow_uploads boolean,
  allow_downloads boolean,
  allow_likes boolean,
  published_at timestamptz,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.title,
    e.description,
    e.slug,
    e.event_type,
    e.event_date,
    e.location,
    e.cover_image_path,
    e.allow_uploads,
    e.allow_downloads,
    e.allow_likes,
    e.published_at,
    e.expires_at
  from public.events e
  where p_slug is not null
    and p_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and e.slug = lower(trim(p_slug))
    and e.status = 'published'
    and e.privacy_mode = 'link_and_qr'
    and (e.expires_at is null or e.expires_at > timezone('utc', now()))
  limit 1;
$$;

-- -----------------------------------------------------------------------------
-- 8. Explicit function execution grants (least privilege)
-- -----------------------------------------------------------------------------
revoke all on function public.publish_event(uuid) from public, anon;
revoke all on function public.unpublish_event(uuid) from public, anon;
revoke all on function public.archive_event(uuid) from public, anon;
revoke all on function public.restore_event(uuid) from public, anon;
revoke all on function public.update_published_event(
  uuid, text, text, text, date, text, text, boolean, boolean, boolean, boolean
) from public, anon;
revoke all on function public.get_public_event(text) from public;

grant execute on function public.publish_event(uuid) to authenticated;
grant execute on function public.unpublish_event(uuid) to authenticated;
grant execute on function public.archive_event(uuid) to authenticated;
grant execute on function public.restore_event(uuid) to authenticated;
grant execute on function public.update_published_event(
  uuid, text, text, text, date, text, text, boolean, boolean, boolean, boolean
) to authenticated;
grant execute on function public.get_public_event(text) to anon, authenticated;

-- Helpful partial index for fast public slug resolution on published events
create index if not exists idx_events_published_slug
  on public.events (slug)
  where status = 'published' and privacy_mode = 'link_and_qr';
