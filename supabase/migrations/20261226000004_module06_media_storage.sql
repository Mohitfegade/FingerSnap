-- =============================================================================
-- FingerSnap — Module 06 Cloud Media Storage, Quota Enforcement & Cover Upload
-- File: supabase/migrations/20261226000004_module06_media_storage.sql
--
-- Non-destructive migration layered on top of Modules 02, 04, and 05.
-- Does NOT modify previous migrations, drop tables, or reset existing data.
--
-- Adds:
--   1. Private Supabase Storage buckets (`event-media`, `event-thumbnails`,
--      `event-covers`) with MIME allowlists and file size ceilings.
--   2. `events.plan_id` referencing `public.event_plans` (default `'free'`,
--      immutable via standard client updates so users cannot self-upgrade).
--   3. Module 06 columns/constraints/indexes on `public.event_media`:
--      `original_filename`, `original_file_size`, `upload_status`, unique
--      `storage_path`, and composite query indexes.
--   4. Atomic `SECURITY DEFINER` RPCs enforcing membership, ownership,
--      event lifecycle, upload permission, quota locking (`FOR UPDATE`),
--      idempotent finalisation, moderation, soft-cleanup deletion, and
--      safe event cover persistence.
--   5. Least-privilege RLS policies on `public.event_media` and
--      `storage.objects` (private buckets only — never permanent public URLs).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Create private Supabase Storage buckets (idempotent)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'event-media',
    'event-media',
    false,
    52428800, -- 50 MB ceiling (photos additionally capped at 15 MB in RPC)
    array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
  ),
  (
    'event-thumbnails',
    'event-thumbnails',
    false,
    2097152, -- 2 MB ceiling
    array['image/webp', 'image/jpeg']
  ),
  (
    'event-covers',
    'event-covers',
    false,
    5242880, -- 5 MB ceiling (optimised cover)
    array['image/webp', 'image/jpeg', 'image/png']
  )
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- 2. Add `events.plan_id` (default 'free'; immutable via client updates)
-- -----------------------------------------------------------------------------
alter table public.events
  add column if not exists plan_id text not null default 'free'
    references public.event_plans (id);

create index if not exists idx_events_plan_id
  on public.events (plan_id);

-- Replace immutable column guard to ALSO protect `plan_id` while preserving
-- Module 04's exact transaction-local lifecycle & slug protection semantics.
create or replace function public.protect_event_immutable_columns()
returns trigger
language plpgsql
as $$
declare
  v_lifecycle_op text := current_setting('fingersnap.allow_event_lifecycle', true);
begin
  if new.organiser_id is distinct from old.organiser_id then
    raise exception 'Event ownership cannot be changed via standard updates.'
      using errcode = '42501';
  end if;

  if new.slug is distinct from old.slug then
    raise exception 'Event links cannot be changed after creation.'
      using errcode = '42501';
  end if;

  if new.plan_id is distinct from old.plan_id
     and coalesce(current_setting('fingersnap.allow_plan_change', true), '') <> 'true' then
    raise exception 'Event plans cannot be modified directly by application users.'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if coalesce(v_lifecycle_op, '') <> 'true' then
      raise exception 'Event status must be changed using the publishing workflow.'
        using errcode = '42501';
    end if;
  end if;

  if (new.published_at is distinct from old.published_at
      or new.expires_at is distinct from old.expires_at)
     and coalesce(v_lifecycle_op, '') <> 'true' then
    raise exception 'Event publication timestamps cannot be edited directly.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Extend `public.event_media` non-destructively
-- -----------------------------------------------------------------------------
alter table public.event_media
  add column if not exists original_filename text;

alter table public.event_media
  add column if not exists original_file_size bigint;

alter table public.event_media
  add column if not exists upload_status text not null default 'ready';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'event_media_original_file_size_check'
      and conrelid = 'public.event_media'::regclass
  ) then
    alter table public.event_media
      add constraint event_media_original_file_size_check
      check (original_file_size is null or original_file_size > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'event_media_upload_status_check'
      and conrelid = 'public.event_media'::regclass
  ) then
    alter table public.event_media
      add constraint event_media_upload_status_check
      check (upload_status in ('pending', 'uploading', 'ready', 'failed'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'event_media_storage_path_key'
      and conrelid = 'public.event_media'::regclass
  ) then
    alter table public.event_media
      add constraint event_media_storage_path_key unique (storage_path);
  end if;
end;
$$;

create index if not exists idx_event_media_event_status_created
  on public.event_media (event_id, upload_status, moderation_status, created_at desc);

create index if not exists idx_event_media_uploader_event_created
  on public.event_media (event_id, uploader_id, upload_status, created_at desc);

create index if not exists idx_event_media_thumbnail_path
  on public.event_media (thumbnail_path)
  where thumbnail_path is not null;

-- Lock down direct mutations on event_media; writes go strictly via RPCs.
revoke insert, update, delete on public.event_media from anon, authenticated;
grant select on public.event_media to authenticated;

drop policy if exists "event_media_select_active_member_approved" on public.event_media;
create policy "event_media_select_active_member_approved"
  on public.event_media
  for select
  to authenticated
  using (
    (
      uploader_id = auth.uid()
      and upload_status in ('pending', 'uploading', 'ready')
    )
    or (
      upload_status = 'ready'
      and moderation_status = 'approved'
      and exists (
        select 1
        from public.events e
        join public.event_members m on m.event_id = e.id
        where e.id = event_media.event_id
          and e.status = 'published'
          and e.privacy_mode = 'link_and_qr'
          and (e.expires_at is null or e.expires_at > timezone('utc', now()))
          and m.user_id = auth.uid()
          and m.membership_status = 'active'
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 4. Small validation helper
-- -----------------------------------------------------------------------------
create or replace function public.sanitize_original_filename(p_raw text)
returns text
language sql
immutable
as $$
  select nullif(
    left(
      trim(regexp_replace(coalesce(p_raw, ''), '[[:cntrl:]/\\]+', ' ', 'g')),
      180
    ),
    ''
  );
$$;

-- Helper returning true if caller owns the event as a permanent organiser
create or replace function public.is_event_owner(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_permanent_user()
    and exists (
      select 1
      from public.events e
      where e.id = p_event_id
        and e.organiser_id = auth.uid()
    );
$$;

-- Helper returning true if caller has active membership in a live, link_and_qr event
create or replace function public.is_active_live_event_member(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from public.events e
      join public.event_members m on m.event_id = e.id
      where e.id = p_event_id
        and e.status = 'published'
        and e.privacy_mode = 'link_and_qr'
        and (e.expires_at is null or e.expires_at > timezone('utc', now()))
        and m.user_id = auth.uid()
        and m.membership_status = 'active'
    );
$$;

-- -----------------------------------------------------------------------------
-- 5. RPC: get_event_usage
-- Computes real DB usage counts & active plan limits (stale reservations > 2h excluded).
-- -----------------------------------------------------------------------------
create or replace function public.get_event_usage(
  p_event_id uuid default null,
  p_slug text default null
)
returns table (
  event_id uuid,
  plan_id text,
  plan_name text,
  photo_limit integer,
  video_limit integer,
  storage_limit_bytes bigint,
  max_photo_bytes bigint,
  max_video_bytes bigint,
  photos_used integer,
  videos_used integer,
  pending_photos integer,
  pending_videos integer,
  storage_used_bytes bigint,
  photos_remaining integer,
  videos_remaining integer,
  allow_uploads boolean,
  require_approval boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_plan public.event_plans;
  v_is_owner boolean := false;
  v_is_member boolean := false;
  v_stale_cutoff timestamptz := timezone('utc', now()) - interval '2 hours';
  v_photos_ready integer := 0;
  v_videos_ready integer := 0;
  v_photos_pending integer := 0;
  v_videos_pending integer := 0;
  v_bytes_used bigint := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required to inspect event usage.'
      using errcode = '42501';
  end if;

  if p_event_id is not null then
    select * into v_event from public.events e where e.id = p_event_id;
  elsif p_slug is not null and p_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    select * into v_event from public.events e where e.slug = lower(trim(p_slug));
  end if;

  if v_event.id is null then
    return;
  end if;

  v_is_owner := (v_event.organiser_id = v_uid and public.is_permanent_user());
  v_is_member := public.is_active_live_event_member(v_event.id);

  if not v_is_owner and not v_is_member then
    raise exception 'You do not have permission to view usage for this event.'
      using errcode = '42501';
  end if;

  select * into v_plan from public.event_plans where id = v_event.plan_id;
  if v_plan.id is null then
    select * into v_plan from public.event_plans where id = 'free';
  end if;

  select
    count(*) filter (where m.media_type = 'photo' and m.upload_status = 'ready' and m.moderation_status <> 'rejected')::integer,
    count(*) filter (where m.media_type = 'video' and m.upload_status = 'ready' and m.moderation_status <> 'rejected')::integer,
    count(*) filter (where m.media_type = 'photo' and m.upload_status in ('pending', 'uploading') and m.created_at > v_stale_cutoff)::integer,
    count(*) filter (where m.media_type = 'video' and m.upload_status in ('pending', 'uploading') and m.created_at > v_stale_cutoff)::integer,
    coalesce(sum(m.file_size) filter (
      where (m.upload_status = 'ready' and m.moderation_status <> 'rejected')
         or (m.upload_status in ('pending', 'uploading') and m.created_at > v_stale_cutoff)
    ), 0)::bigint
  into v_photos_ready, v_videos_ready, v_photos_pending, v_videos_pending, v_bytes_used
  from public.event_media m
  where m.event_id = v_event.id;

  return query
  select
    v_event.id,
    v_plan.id,
    v_plan.name,
    v_plan.photo_limit,
    v_plan.video_limit,
    v_plan.storage_limit_bytes,
    15728640::bigint, -- 15 MB per photo
    52428800::bigint, -- 50 MB per video
    v_photos_ready,
    v_videos_ready,
    v_photos_pending,
    v_videos_pending,
    v_bytes_used,
    greatest(0, v_plan.photo_limit - v_photos_ready - v_photos_pending)::integer,
    greatest(0, v_plan.video_limit - v_videos_ready - v_videos_pending)::integer,
    v_event.allow_uploads,
    v_event.require_approval;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. RPC: reserve_media_upload
-- Locks the parent `events` row (`FOR UPDATE`) to prevent concurrent uploads
-- from exceeding `event_plans` photo/video/storage quotas.
-- -----------------------------------------------------------------------------
create or replace function public.reserve_media_upload(
  p_slug text default null,
  p_event_id uuid default null,
  p_media_type text default 'photo',
  p_mime_type text default 'image/jpeg',
  p_expected_file_size bigint default 0,
  p_original_filename text default null,
  p_extension text default 'jpg'
)
returns table (
  id uuid,
  event_id uuid,
  uploader_id uuid,
  storage_path text,
  thumbnail_path text,
  media_type text,
  mime_type text,
  upload_status text,
  moderation_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_plan public.event_plans;
  v_is_owner boolean := false;
  v_is_member boolean := false;
  v_media_type text := lower(trim(coalesce(p_media_type, '')));
  v_mime text := lower(trim(coalesce(p_mime_type, '')));
  v_ext text := lower(regexp_replace(trim(coalesce(p_extension, '')), '^\.', ''));
  v_stale_cutoff timestamptz := timezone('utc', now()) - interval '2 hours';
  v_photos_taken integer := 0;
  v_videos_taken integer := 0;
  v_bytes_taken bigint := 0;
  v_media_id uuid := gen_random_uuid();
  v_storage_path text;
  v_thumb_path text;
  v_moderation text;
begin
  if v_uid is null then
    raise exception 'Authentication required to upload media.'
      using errcode = '42501';
  end if;

  if v_media_type not in ('photo', 'video') then
    raise exception 'Unsupported media type.'
      using errcode = '22023';
  end if;

  if v_media_type = 'photo' then
    if v_mime not in ('image/jpeg', 'image/png', 'image/webp') then
      raise exception 'Unsupported photo format. Use JPG, PNG, or WebP.'
        using errcode = '22023';
    end if;
    if v_ext not in ('jpg', 'jpeg', 'png', 'webp') then
      v_ext := case v_mime
        when 'image/png' then 'png'
        when 'image/webp' then 'webp'
        else 'jpg'
      end;
    end if;
    if p_expected_file_size is null or p_expected_file_size <= 0 or p_expected_file_size > 15728640 then
      raise exception 'Photos must be larger than 0 bytes and at most 15 MB.'
        using errcode = '22023';
    end if;
  else
    if v_mime not in ('video/mp4', 'video/webm', 'video/quicktime') then
      raise exception 'Unsupported video format. Use MP4, WebM, or MOV.'
        using errcode = '22023';
    end if;
    if v_ext not in ('mp4', 'webm', 'mov') then
      v_ext := case v_mime
        when 'video/webm' then 'webm'
        when 'video/quicktime' then 'mov'
        else 'mp4'
      end;
    end if;
    if p_expected_file_size is null or p_expected_file_size <= 0 or p_expected_file_size > 52428800 then
      raise exception 'Videos must be larger than 0 bytes and at most 50 MB.'
        using errcode = '22023';
    end if;
  end if;

  -- Lock parent event row atomically to serialize quota reservations
  if p_event_id is not null then
    select * into v_event from public.events e where e.id = p_event_id for update;
  elsif p_slug is not null and p_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    select * into v_event from public.events e where e.slug = lower(trim(p_slug)) for update;
  end if;

  if v_event.id is null then
    raise exception 'This event is not available for uploads.'
      using errcode = '22023';
  end if;

  v_is_owner := (v_event.organiser_id = v_uid and public.is_permanent_user());

  if not v_is_owner then
    if v_event.status <> 'published'
       or v_event.privacy_mode <> 'link_and_qr'
       or (v_event.expires_at is not null and v_event.expires_at <= timezone('utc', now())) then
      raise exception 'This event is no longer accepting uploads.'
        using errcode = '22023';
    end if;

    if not v_event.allow_uploads then
      raise exception 'Uploads are currently disabled for this event.'
        using errcode = '42501';
    end if;

    select exists (
      select 1
      from public.event_members m
      where m.event_id = v_event.id
        and m.user_id = v_uid
        and m.membership_status = 'active'
    )
    into v_is_member;

    if not v_is_member then
      raise exception 'Join this event before uploading photos or videos.'
        using errcode = '42501';
    end if;
  end if;

  -- Reconcile expired pending/uploading reservations before counting
  update public.event_media
  set upload_status = 'failed'
  where public.event_media.event_id = v_event.id
    and public.event_media.upload_status in ('pending', 'uploading')
    and public.event_media.created_at <= v_stale_cutoff;

  select * into v_plan from public.event_plans where public.event_plans.id = v_event.plan_id;
  if v_plan.id is null then
    select * into v_plan from public.event_plans where public.event_plans.id = 'free';
  end if;

  select
    count(*) filter (where m.media_type = 'photo' and m.upload_status in ('pending', 'uploading', 'ready') and m.moderation_status <> 'rejected')::integer,
    count(*) filter (where m.media_type = 'video' and m.upload_status in ('pending', 'uploading', 'ready') and m.moderation_status <> 'rejected')::integer,
    coalesce(sum(m.file_size) filter (where m.upload_status in ('pending', 'uploading', 'ready') and m.moderation_status <> 'rejected'), 0)::bigint
  into v_photos_taken, v_videos_taken, v_bytes_taken
  from public.event_media m
  where m.event_id = v_event.id;

  if v_media_type = 'photo' and v_photos_taken >= v_plan.photo_limit then
    raise exception 'This event has reached its % plan photo limit (% photos).', v_plan.name, v_plan.photo_limit
      using errcode = 'P0001';
  end if;

  if v_media_type = 'video' then
    if v_plan.video_limit <= 0 then
      raise exception 'Video uploads are not included in the % plan.', v_plan.name
        using errcode = 'P0001';
    end if;
    if v_videos_taken >= v_plan.video_limit then
      raise exception 'This event has reached its % plan video limit (% videos).', v_plan.name, v_plan.video_limit
        using errcode = 'P0001';
    end if;
  end if;

  if (v_bytes_taken + p_expected_file_size) > v_plan.storage_limit_bytes then
    raise exception 'This event has reached its storage quota.'
      using errcode = 'P0001';
  end if;

  v_storage_path := format('%s/%s/%s.%s', v_event.id, v_uid, v_media_id, v_ext);
  v_thumb_path := format('%s/%s/%s.webp', v_event.id, v_uid, v_media_id);
  v_moderation := case when v_is_owner or not v_event.require_approval then 'approved' else 'pending' end;

  insert into public.event_media (
    id,
    event_id,
    uploader_id,
    storage_path,
    thumbnail_path,
    original_filename,
    media_type,
    mime_type,
    file_size,
    original_file_size,
    upload_status,
    moderation_status
  )
  values (
    v_media_id,
    v_event.id,
    v_uid,
    v_storage_path,
    v_thumb_path,
    public.sanitize_original_filename(p_original_filename),
    v_media_type,
    v_mime,
    p_expected_file_size,
    p_expected_file_size,
    'pending',
    v_moderation
  );

  return query
  select
    v_media_id,
    v_event.id,
    v_uid,
    v_storage_path,
    v_thumb_path,
    v_media_type,
    v_mime,
    'pending'::text,
    v_moderation;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. RPCs: mark_media_uploading, finalize_media_upload (idempotent), fail_media_upload
-- -----------------------------------------------------------------------------
create or replace function public.mark_media_uploading(p_media_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  update public.event_media
  set upload_status = 'uploading'
  where id = p_media_id
    and uploader_id = auth.uid()
    and upload_status in ('pending', 'uploading');

  return found;
end;
$$;

create or replace function public.finalize_media_upload(
  p_media_id uuid,
  p_file_size bigint default null,
  p_original_file_size bigint default null,
  p_mime_type text default null,
  p_width integer default null,
  p_height integer default null,
  p_video_duration integer default null,
  p_has_thumbnail boolean default false
)
returns table (
  id uuid,
  event_id uuid,
  storage_path text,
  thumbnail_path text,
  media_type text,
  mime_type text,
  file_size bigint,
  original_file_size bigint,
  width integer,
  height integer,
  video_duration integer,
  upload_status text,
  moderation_status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.event_media;
  v_obj_size bigint;
  v_thumb_exists boolean := false;
  v_final_size bigint;
  v_final_mime text;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_row
  from public.event_media m
  where m.id = p_media_id
    and m.uploader_id = v_uid
  for update;

  if v_row.id is null then
    raise exception 'Upload reservation not found.' using errcode = '42501';
  end if;

  -- Idempotent return when already finalised
  if v_row.upload_status = 'ready' then
    return query
    select
      v_row.id, v_row.event_id, v_row.storage_path, v_row.thumbnail_path,
      v_row.media_type, v_row.mime_type, v_row.file_size, v_row.original_file_size,
      v_row.width, v_row.height, v_row.video_duration, v_row.upload_status,
      v_row.moderation_status, v_row.created_at;
    return;
  end if;

  -- Verify uploaded storage object exists inside private `event-media` bucket
  select nullif((o.metadata ->> 'size')::bigint, 0)
  into v_obj_size
  from storage.objects o
  where o.bucket_id = 'event-media'
    and o.name = v_row.storage_path
  limit 1;

  if not found then
    raise exception 'Uploaded file could not be verified in storage yet.' using errcode = 'P0001';
  end if;

  if p_has_thumbnail and v_row.thumbnail_path is not null then
    select exists (
      select 1 from storage.objects o
      where o.bucket_id = 'event-thumbnails'
        and o.name = v_row.thumbnail_path
    )
    into v_thumb_exists;
  end if;

  v_final_size := coalesce(v_obj_size, nullif(p_file_size, 0), v_row.file_size);
  v_final_mime := case
    when p_mime_type is not null
         and lower(trim(p_mime_type)) in (
           'image/jpeg', 'image/png', 'image/webp',
           'video/mp4', 'video/webm', 'video/quicktime'
         )
    then lower(trim(p_mime_type))
    else v_row.mime_type
  end;

  update public.event_media
  set
    upload_status = 'ready',
    file_size = greatest(1, v_final_size),
    original_file_size = case
      when p_original_file_size is not null and p_original_file_size > 0 then p_original_file_size
      else original_file_size
    end,
    mime_type = v_final_mime,
    width = case when p_width is not null and p_width > 0 then p_width else width end,
    height = case when p_height is not null and p_height > 0 then p_height else height end,
    video_duration = case when p_video_duration is not null and p_video_duration >= 0 then p_video_duration else video_duration end,
    thumbnail_path = case when v_thumb_exists then thumbnail_path else null end
  where public.event_media.id = v_row.id
  returning *
  into v_row;

  return query
  select
    v_row.id, v_row.event_id, v_row.storage_path, v_row.thumbnail_path,
    v_row.media_type, v_row.mime_type, v_row.file_size, v_row.original_file_size,
    v_row.width, v_row.height, v_row.video_duration, v_row.upload_status,
    v_row.moderation_status, v_row.created_at;
end;
$$;

create or replace function public.fail_media_upload(p_media_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  update public.event_media
  set upload_status = 'failed'
  where id = p_media_id
    and uploader_id = auth.uid()
    and upload_status in ('pending', 'uploading');

  return found;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. RPCs: list_event_media (guest gallery) & list_my_event_uploads
-- NEVER exposes uploader auth `user_id` or email addresses.
-- -----------------------------------------------------------------------------
create or replace function public.list_event_media(
  p_slug text,
  p_media_type text default 'all',
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  event_id uuid,
  storage_path text,
  thumbnail_path text,
  media_type text,
  mime_type text,
  file_size bigint,
  width integer,
  height integer,
  video_duration integer,
  moderation_status text,
  upload_status text,
  contributor_name text,
  is_mine boolean,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_is_owner boolean := false;
  v_is_member boolean := false;
  v_limit integer := greatest(1, least(coalesce(p_limit, 24), 60));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_filter text := lower(trim(coalesce(p_media_type, 'all')));
begin
  if v_uid is null then
    raise exception 'Join this event to view the gallery.' using errcode = '42501';
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    return;
  end if;

  select * into v_event
  from public.events e
  where e.slug = lower(trim(p_slug));

  if v_event.id is null then
    return;
  end if;

  v_is_owner := (v_event.organiser_id = v_uid and public.is_permanent_user());
  v_is_member := public.is_active_live_event_member(v_event.id);

  if not v_is_owner and not v_is_member then
    raise exception 'Join this event to view the shared gallery.' using errcode = '42501';
  end if;

  return query
  with filtered as (
    select
      m.id,
      m.event_id,
      m.storage_path,
      m.thumbnail_path,
      m.media_type,
      m.mime_type,
      m.file_size,
      m.width,
      m.height,
      m.video_duration,
      m.moderation_status,
      m.upload_status,
      case
        when m.uploader_id = v_event.organiser_id then 'Event organiser'
        else coalesce(nullif(trim(em.display_name), ''), 'Guest')
      end as contributor_name,
      (m.uploader_id = v_uid) as is_mine,
      m.created_at
    from public.event_media m
    left join public.event_members em
      on em.event_id = m.event_id
     and em.user_id = m.uploader_id
    where m.event_id = v_event.id
      and m.upload_status = 'ready'
      and m.moderation_status = 'approved'
      and (
        v_filter = 'all'
        or (v_filter = 'photo' and m.media_type = 'photo')
        or (v_filter = 'video' and m.media_type = 'video')
      )
  )
  select
    f.id, f.event_id, f.storage_path, f.thumbnail_path, f.media_type,
    f.mime_type, f.file_size, f.width, f.height, f.video_duration,
    f.moderation_status, f.upload_status, f.contributor_name, f.is_mine,
    f.created_at,
    count(*) over () as total_count
  from filtered f
  order by f.created_at desc, f.id desc
  limit v_limit
  offset v_offset;
end;
$$;

create or replace function public.list_my_event_uploads(
  p_slug text,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  event_id uuid,
  storage_path text,
  thumbnail_path text,
  original_filename text,
  media_type text,
  mime_type text,
  file_size bigint,
  width integer,
  height integer,
  video_duration integer,
  moderation_status text,
  upload_status text,
  contributor_name text,
  is_mine boolean,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_limit integer := greatest(1, least(coalesce(p_limit, 24), 60));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    return;
  end if;

  select * into v_event from public.events e where e.slug = lower(trim(p_slug));
  if v_event.id is null then
    return;
  end if;

  return query
  with filtered as (
    select
      m.id,
      m.event_id,
      m.storage_path,
      m.thumbnail_path,
      m.original_filename,
      m.media_type,
      m.mime_type,
      m.file_size,
      m.width,
      m.height,
      m.video_duration,
      m.moderation_status,
      m.upload_status,
      case
        when m.uploader_id = v_event.organiser_id then 'Event organiser'
        else coalesce(nullif(trim(em.display_name), ''), 'You')
      end as contributor_name,
      true as is_mine,
      m.created_at
    from public.event_media m
    left join public.event_members em
      on em.event_id = m.event_id
     and em.user_id = m.uploader_id
    where m.event_id = v_event.id
      and m.uploader_id = v_uid
      and m.upload_status in ('ready', 'pending', 'uploading')
  )
  select
    f.id, f.event_id, f.storage_path, f.thumbnail_path, f.original_filename,
    f.media_type, f.mime_type, f.file_size, f.width, f.height, f.video_duration,
    f.moderation_status, f.upload_status, f.contributor_name, f.is_mine,
    f.created_at,
    count(*) over () as total_count
  from filtered f
  order by f.created_at desc, f.id desc
  limit v_limit
  offset v_offset;
end;
$$;

-- -----------------------------------------------------------------------------
-- 9. RPCs: organiser media management, moderation, deletion & cover update
-- -----------------------------------------------------------------------------
create or replace function public.list_organiser_media(
  p_event_id uuid,
  p_filter text default 'all',
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  event_id uuid,
  storage_path text,
  thumbnail_path text,
  original_filename text,
  media_type text,
  mime_type text,
  file_size bigint,
  original_file_size bigint,
  width integer,
  height integer,
  video_duration integer,
  moderation_status text,
  upload_status text,
  contributor_name text,
  is_mine boolean,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_limit integer := greatest(1, least(coalesce(p_limit, 24), 60));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_filter text := lower(trim(coalesce(p_filter, 'all')));
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can manage event media.'
      using errcode = '42501';
  end if;

  select * into v_event
  from public.events e
  where e.id = p_event_id
    and e.organiser_id = v_uid;

  if v_event.id is null then
    raise exception 'Event not found or you do not have permission to manage media.'
      using errcode = '42501';
  end if;

  return query
  with filtered as (
    select
      m.id,
      m.event_id,
      m.storage_path,
      m.thumbnail_path,
      m.original_filename,
      m.media_type,
      m.mime_type,
      m.file_size,
      m.original_file_size,
      m.width,
      m.height,
      m.video_duration,
      m.moderation_status,
      m.upload_status,
      case
        when m.uploader_id = v_event.organiser_id then 'Event organiser'
        else coalesce(nullif(trim(em.display_name), ''), 'Guest')
      end as contributor_name,
      (m.uploader_id = v_uid) as is_mine,
      m.created_at
    from public.event_media m
    left join public.event_members em
      on em.event_id = m.event_id
     and em.user_id = m.uploader_id
    where m.event_id = v_event.id
      and m.upload_status = 'ready'
      and (
        v_filter = 'all'
        or (v_filter = 'photo' and m.media_type = 'photo')
        or (v_filter = 'video' and m.media_type = 'video')
        or (v_filter = 'pending' and m.moderation_status = 'pending')
        or (v_filter = 'approved' and m.moderation_status = 'approved')
        or (v_filter = 'rejected' and m.moderation_status = 'rejected')
      )
  )
  select
    f.id, f.event_id, f.storage_path, f.thumbnail_path, f.original_filename,
    f.media_type, f.mime_type, f.file_size, f.original_file_size,
    f.width, f.height, f.video_duration, f.moderation_status, f.upload_status,
    f.contributor_name, f.is_mine, f.created_at,
    count(*) over () as total_count
  from filtered f
  order by f.created_at desc, f.id desc
  limit v_limit
  offset v_offset;
end;
$$;

create or replace function public.moderate_event_media(
  p_media_id uuid,
  p_decision text
)
returns table (
  id uuid,
  moderation_status text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_decision text := lower(trim(coalesce(p_decision, '')));
  v_event_id uuid;
  v_updated public.event_media;
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can moderate media.'
      using errcode = '42501';
  end if;

  if v_decision not in ('approved', 'rejected', 'pending') then
    raise exception 'Invalid moderation decision.' using errcode = '22023';
  end if;

  select m.event_id into v_event_id
  from public.event_media m
  join public.events e on e.id = m.event_id
  where m.id = p_media_id
    and e.organiser_id = auth.uid();

  if v_event_id is null then
    raise exception 'Media item not found or you do not have permission to moderate it.'
      using errcode = '42501';
  end if;

  update public.event_media
  set moderation_status = v_decision
  where public.event_media.id = p_media_id
  returning *
  into v_updated;

  return query select v_updated.id, v_updated.moderation_status, v_updated.updated_at;
end;
$$;

create or replace function public.delete_event_media(p_media_id uuid)
returns table (
  deleted_id uuid,
  storage_path text,
  thumbnail_path text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.event_media;
  v_is_owner boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select m.* into v_row
  from public.event_media m
  where m.id = p_media_id;

  if v_row.id is null then
    raise exception 'Media item not found.' using errcode = '22023';
  end if;

  v_is_owner := public.is_event_owner(v_row.event_id);

  if not v_is_owner and v_row.uploader_id is distinct from v_uid then
    raise exception 'You do not have permission to delete this media item.'
      using errcode = '42501';
  end if;

  delete from public.event_media where id = v_row.id;

  return query select v_row.id, v_row.storage_path, v_row.thumbnail_path;
end;
$$;

create or replace function public.update_event_cover(
  p_event_id uuid,
  p_cover_path text default null
)
returns table (
  new_cover_path text,
  previous_cover_path text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
  v_clean text := nullif(trim(coalesce(p_cover_path, '')), '');
  v_prev text;
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can update event covers.'
      using errcode = '42501';
  end if;

  select * into v_event
  from public.events e
  where e.id = p_event_id
    and e.organiser_id = auth.uid()
  for update;

  if v_event.id is null then
    raise exception 'Event not found or you do not have permission to edit it.'
      using errcode = '42501';
  end if;

  if v_clean is not null then
    if not (
      v_clean ~ '^preset:[a-z0-9-]+$'
      or (
        v_clean like ('cover:' || p_event_id::text || '/%')
        and v_clean ~ '^cover:[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|jpeg|png)$'
      )
    ) then
      raise exception 'Invalid cover image reference.' using errcode = '22023';
    end if;
  end if;

  v_prev := v_event.cover_image_path;

  update public.events
  set cover_image_path = v_clean
  where id = p_event_id;

  return query select v_clean, v_prev;
end;
$$;

create or replace function public.reconcile_stale_media_uploads(p_max_age_hours integer default 2)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.event_media
  set upload_status = 'failed'
  where upload_status in ('pending', 'uploading')
    and created_at <= timezone('utc', now()) - make_interval(hours => greatest(1, p_max_age_hours));

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- 10. Storage RLS policies (`storage.objects`) — private buckets only
-- -----------------------------------------------------------------------------

-- `event-media`: upload strictly into reserved `{event_id}/{uid}/{uuid}.{ext}`
drop policy if exists "event_media_objects_insert_reserved" on storage.objects;
create policy "event_media_objects_insert_reserved"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-media'
    and exists (
      select 1
      from public.event_media m
      where m.storage_path = name
        and m.uploader_id = auth.uid()
        and m.upload_status in ('pending', 'uploading')
    )
  );

drop policy if exists "event_media_objects_update_reserved" on storage.objects;
create policy "event_media_objects_update_reserved"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-media'
    and exists (
      select 1
      from public.event_media m
      where m.storage_path = name
        and m.uploader_id = auth.uid()
        and m.upload_status in ('pending', 'uploading')
    )
  )
  with check (
    bucket_id = 'event-media'
    and exists (
      select 1
      from public.event_media m
      where m.storage_path = name
        and m.uploader_id = auth.uid()
        and m.upload_status in ('pending', 'uploading')
    )
  );

drop policy if exists "event_media_objects_select_authorized" on storage.objects;
create policy "event_media_objects_select_authorized"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'event-media'
    and exists (
      select 1
      from public.event_media m
      where m.storage_path = name
        and (
          public.is_event_owner(m.event_id)
          or m.uploader_id = auth.uid()
          or (
            m.upload_status = 'ready'
            and m.moderation_status = 'approved'
            and public.is_active_live_event_member(m.event_id)
          )
        )
    )
  );

drop policy if exists "event_media_objects_delete_authorized" on storage.objects;
create policy "event_media_objects_delete_authorized"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-media'
    and (
      -- Allows cleanup after DB row deletion OR active owner/uploader removal
      split_part(name, '/', 2) = auth.uid()::text
      or exists (
        select 1
        from public.events e
        where e.id::text = split_part(name, '/', 1)
          and e.organiser_id = auth.uid()
          and public.is_permanent_user()
      )
    )
  );

-- `event-thumbnails`: same authorization semantics tied to `{event_id}/{uid}/{uuid}.webp`
drop policy if exists "event_thumbnails_objects_insert_reserved" on storage.objects;
create policy "event_thumbnails_objects_insert_reserved"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-thumbnails'
    and exists (
      select 1
      from public.event_media m
      where m.thumbnail_path = name
        and m.uploader_id = auth.uid()
        and m.upload_status in ('pending', 'uploading')
    )
  );

drop policy if exists "event_thumbnails_objects_update_reserved" on storage.objects;
create policy "event_thumbnails_objects_update_reserved"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-thumbnails'
    and exists (
      select 1
      from public.event_media m
      where m.thumbnail_path = name
        and m.uploader_id = auth.uid()
        and m.upload_status in ('pending', 'uploading')
    )
  );

drop policy if exists "event_thumbnails_objects_select_authorized" on storage.objects;
create policy "event_thumbnails_objects_select_authorized"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'event-thumbnails'
    and exists (
      select 1
      from public.event_media m
      where m.thumbnail_path = name
        and (
          public.is_event_owner(m.event_id)
          or m.uploader_id = auth.uid()
          or (
            m.upload_status = 'ready'
            and m.moderation_status = 'approved'
            and public.is_active_live_event_member(m.event_id)
          )
        )
    )
  );

drop policy if exists "event_thumbnails_objects_delete_authorized" on storage.objects;
create policy "event_thumbnails_objects_delete_authorized"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-thumbnails'
    and (
      split_part(name, '/', 2) = auth.uid()::text
      or exists (
        select 1
        from public.events e
        where e.id::text = split_part(name, '/', 1)
          and e.organiser_id = auth.uid()
          and public.is_permanent_user()
      )
    )
  );

-- `event-covers`: organiser writes; exact active cover readable for published event pages
drop policy if exists "event_covers_objects_insert_owner" on storage.objects;
create policy "event_covers_objects_insert_owner"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-covers'
    and public.is_permanent_user()
    and exists (
      select 1
      from public.events e
      where e.id::text = split_part(name, '/', 1)
        and e.organiser_id = auth.uid()
    )
  );

drop policy if exists "event_covers_objects_update_owner" on storage.objects;
create policy "event_covers_objects_update_owner"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-covers'
    and public.is_permanent_user()
    and exists (
      select 1
      from public.events e
      where e.id::text = split_part(name, '/', 1)
        and e.organiser_id = auth.uid()
    )
  );

drop policy if exists "event_covers_objects_delete_owner" on storage.objects;
create policy "event_covers_objects_delete_owner"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-covers'
    and public.is_permanent_user()
    and exists (
      select 1
      from public.events e
      where e.id::text = split_part(name, '/', 1)
        and e.organiser_id = auth.uid()
    )
  );

drop policy if exists "event_covers_objects_select_authorized" on storage.objects;
create policy "event_covers_objects_select_authorized"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'event-covers'
    and (
      (
        public.is_permanent_user()
        and exists (
          select 1
          from public.events e
          where e.id::text = split_part(name, '/', 1)
            and e.organiser_id = auth.uid()
        )
      )
      or exists (
        select 1
        from public.events e
        where e.cover_image_path = ('cover:' || name)
          and e.status = 'published'
          and e.privacy_mode = 'link_and_qr'
          and (e.expires_at is null or e.expires_at > timezone('utc', now()))
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 11. Explicit function execution grants (least privilege)
-- -----------------------------------------------------------------------------
revoke all on function public.get_event_usage(uuid, text) from public, anon;
revoke all on function public.reserve_media_upload(text, uuid, text, text, bigint, text, text) from public, anon;
revoke all on function public.mark_media_uploading(uuid) from public, anon;
revoke all on function public.finalize_media_upload(uuid, bigint, bigint, text, integer, integer, integer, boolean) from public, anon;
revoke all on function public.fail_media_upload(uuid) from public, anon;
revoke all on function public.list_event_media(text, text, integer, integer) from public, anon;
revoke all on function public.list_my_event_uploads(text, integer, integer) from public, anon;
revoke all on function public.list_organiser_media(uuid, text, integer, integer) from public, anon;
revoke all on function public.moderate_event_media(uuid, text) from public, anon;
revoke all on function public.delete_event_media(uuid) from public, anon;
revoke all on function public.update_event_cover(uuid, text) from public, anon;
revoke all on function public.reconcile_stale_media_uploads(integer) from public, anon, authenticated;

grant execute on function public.get_event_usage(uuid, text) to authenticated;
grant execute on function public.reserve_media_upload(text, uuid, text, text, bigint, text, text) to authenticated;
grant execute on function public.mark_media_uploading(uuid) to authenticated;
grant execute on function public.finalize_media_upload(uuid, bigint, bigint, text, integer, integer, integer, boolean) to authenticated;
grant execute on function public.fail_media_upload(uuid) to authenticated;
grant execute on function public.list_event_media(text, text, integer, integer) to authenticated;
grant execute on function public.list_my_event_uploads(text, integer, integer) to authenticated;
grant execute on function public.list_organiser_media(uuid, text, integer, integer) to authenticated;
grant execute on function public.moderate_event_media(uuid, text) to authenticated;
grant execute on function public.delete_event_media(uuid) to authenticated;
grant execute on function public.update_event_cover(uuid, text) to authenticated;
