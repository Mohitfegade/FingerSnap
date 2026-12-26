-- =============================================================================
-- FingerSnap — Module 06.5 Follow-Up Fix Migration
-- File: supabase/migrations/20261226000006_fix_anon_cover_policy_grant.sql
--
-- Fixes TWO real live bugs caught during end-to-end Guest 1 testing:
--   1. Grants `EXECUTE` on `public.is_event_owner_by_object_name(text)` to `anon`
--      so unauthenticated visitors can sign published event custom covers
--      from private bucket `event-covers` (the function always returns false
--      for `anon` because `is_permanent_user()` checks `auth.uid() is not null`,
--      allowing the `OR public.is_public_event_cover(name)` branch to run).
--   2. Fixes `42702: column reference "original_file_size" is ambiguous` inside
--      `public.finalize_media_upload(...)` by qualifying every RHS column
--      (`original_file_size`, `width`, `height`, `video_duration`,
--      `thumbnail_path`) with `v_row.*` so PL/pgSQL output parameters never
--      collide with table columns.
-- =============================================================================

grant execute on function public.is_event_owner_by_object_name(text) to anon, authenticated;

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

  update public.event_media as em
  set
    upload_status = 'ready',
    file_size = greatest(1, v_final_size),
    original_file_size = case
      when p_original_file_size is not null and p_original_file_size > 0 then p_original_file_size
      else v_row.original_file_size
    end,
    mime_type = v_final_mime,
    width = case when p_width is not null and p_width > 0 then p_width else v_row.width end,
    height = case when p_height is not null and p_height > 0 then p_height else v_row.height end,
    video_duration = case when p_video_duration is not null and p_video_duration >= 0 then p_video_duration else v_row.video_duration end,
    thumbnail_path = case when v_thumb_exists then v_row.thumbnail_path else null end
  where em.id = v_row.id
  returning em.*
  into v_row;

  return query
  select
    v_row.id, v_row.event_id, v_row.storage_path, v_row.thumbnail_path,
    v_row.media_type, v_row.mime_type, v_row.file_size, v_row.original_file_size,
    v_row.width, v_row.height, v_row.video_duration, v_row.upload_status,
    v_row.moderation_status, v_row.created_at;
end;
$$;
