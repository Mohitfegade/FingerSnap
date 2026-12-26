-- =============================================================================
-- FingerSnap — Module 06.5 Critical Trigger & Storage RLS Fix Migration
-- File: supabase/migrations/20261226000005_module06_storage_policy_fix.sql
--
-- Non-destructive fix resolving TWO real bugs caught during Module 06.5 live checks:
--   1. `protect_event_immutable_columns()` in Module 06 checked
--      `fingersnap.allow_event_lifecycle` while Module 04 lifecycle RPCs set
--      `app.allow_event_lifecycle`. Restoring compatibility allows
--      `publish_event`, `unpublish_event`, `archive_event`, and `restore_event`
--      to execute while keeping `organiser_id`, `slug`, `plan_id`, `status`,
--      `published_at`, and `expires_at` protected against direct client edits.
--   2. Replaces inline subqueries against `public.events` / `public.event_media`
--      inside `storage.objects` RLS policies with narrow `SECURITY DEFINER`
--      helpers so `anon` never hits `permission denied for table events` when
--      reading published event custom covers.
-- =============================================================================

create or replace function public.protect_event_immutable_columns()
returns trigger
language plpgsql
as $$
declare
  v_lifecycle_op boolean :=
    coalesce(current_setting('app.allow_event_lifecycle', true), '') = 'true'
    or coalesce(current_setting('fingersnap.allow_event_lifecycle', true), '') = 'true';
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

  if new.status is distinct from old.status and not v_lifecycle_op then
    raise exception 'Event status must be changed using the publishing workflow.'
      using errcode = '42501';
  end if;

  if (new.published_at is distinct from old.published_at
      or new.expires_at is distinct from old.expires_at)
     and not v_lifecycle_op then
    raise exception 'Event publication timestamps cannot be edited directly.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create or replace function public.is_public_event_cover(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_object_name is not null
    and exists (
      select 1
      from public.events e
      where e.cover_image_path = ('cover:' || p_object_name)
        and e.status = 'published'
        and e.privacy_mode = 'link_and_qr'
        and (e.expires_at is null or e.expires_at > timezone('utc', now()))
    );
$$;

create or replace function public.is_event_owner_by_object_name(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_folder text := split_part(coalesce(p_object_name, ''), '/', 1);
  v_event_id uuid;
begin
  if not public.is_permanent_user() then
    return false;
  end if;

  if v_folder !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;

  v_event_id := v_folder::uuid;

  return exists (
    select 1
    from public.events e
    where e.id = v_event_id
      and e.organiser_id = auth.uid()
  );
end;
$$;

create or replace function public.can_upload_media_object(p_bucket text, p_object_name text)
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
      from public.event_media m
      where (
        (p_bucket = 'event-media' and m.storage_path = p_object_name)
        or (p_bucket = 'event-thumbnails' and m.thumbnail_path = p_object_name)
      )
        and m.uploader_id = auth.uid()
        and m.upload_status in ('pending', 'uploading')
    );
$$;

create or replace function public.can_read_media_object(p_bucket text, p_object_name text)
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
      from public.event_media m
      where (
        (p_bucket = 'event-media' and m.storage_path = p_object_name)
        or (p_bucket = 'event-thumbnails' and m.thumbnail_path = p_object_name)
      )
        and (
          public.is_event_owner(m.event_id)
          or m.uploader_id = auth.uid()
          or (
            m.upload_status = 'ready'
            and m.moderation_status = 'approved'
            and public.is_active_live_event_member(m.event_id)
          )
        )
    );
$$;

revoke all on function public.is_public_event_cover(text) from public;
revoke all on function public.is_event_owner_by_object_name(text) from public, anon;
revoke all on function public.can_upload_media_object(text, text) from public, anon;
revoke all on function public.can_read_media_object(text, text) from public, anon;

grant execute on function public.is_public_event_cover(text) to anon, authenticated;
grant execute on function public.is_event_owner_by_object_name(text) to authenticated;
grant execute on function public.can_upload_media_object(text, text) to authenticated;
grant execute on function public.can_read_media_object(text, text) to authenticated;

-- Re-bind `storage.objects` policies using the SECURITY DEFINER helpers
drop policy if exists "event_media_objects_insert_reserved" on storage.objects;
create policy "event_media_objects_insert_reserved"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-media'
    and public.can_upload_media_object('event-media', name)
  );

drop policy if exists "event_media_objects_update_reserved" on storage.objects;
create policy "event_media_objects_update_reserved"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-media'
    and public.can_upload_media_object('event-media', name)
  )
  with check (
    bucket_id = 'event-media'
    and public.can_upload_media_object('event-media', name)
  );

drop policy if exists "event_media_objects_select_authorized" on storage.objects;
create policy "event_media_objects_select_authorized"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'event-media'
    and public.can_read_media_object('event-media', name)
  );

drop policy if exists "event_media_objects_delete_authorized" on storage.objects;
create policy "event_media_objects_delete_authorized"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-media'
    and (
      split_part(name, '/', 2) = auth.uid()::text
      or public.is_event_owner_by_object_name(name)
    )
  );

drop policy if exists "event_thumbnails_objects_insert_reserved" on storage.objects;
create policy "event_thumbnails_objects_insert_reserved"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-thumbnails'
    and public.can_upload_media_object('event-thumbnails', name)
  );

drop policy if exists "event_thumbnails_objects_update_reserved" on storage.objects;
create policy "event_thumbnails_objects_update_reserved"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-thumbnails'
    and public.can_upload_media_object('event-thumbnails', name)
  );

drop policy if exists "event_thumbnails_objects_select_authorized" on storage.objects;
create policy "event_thumbnails_objects_select_authorized"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'event-thumbnails'
    and public.can_read_media_object('event-thumbnails', name)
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
      or public.is_event_owner_by_object_name(name)
    )
  );

drop policy if exists "event_covers_objects_insert_owner" on storage.objects;
create policy "event_covers_objects_insert_owner"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-covers'
    and public.is_event_owner_by_object_name(name)
  );

drop policy if exists "event_covers_objects_update_owner" on storage.objects;
create policy "event_covers_objects_update_owner"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-covers'
    and public.is_event_owner_by_object_name(name)
  );

drop policy if exists "event_covers_objects_delete_owner" on storage.objects;
create policy "event_covers_objects_delete_owner"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-covers'
    and public.is_event_owner_by_object_name(name)
  );

drop policy if exists "event_covers_objects_select_authorized" on storage.objects;
create policy "event_covers_objects_select_authorized"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'event-covers'
    and (
      public.is_event_owner_by_object_name(name)
      or public.is_public_event_cover(name)
    )
  );
