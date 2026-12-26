-- =============================================================================
-- FingerSnap — Module 05 Guest Participation & Event Membership Migration
-- File: supabase/migrations/20261226000003_module05_guest_memberships.sql
--
-- Non-destructive migration layered on top of Modules 02 & 04.
-- Does NOT modify previous migrations, drop tables, or reset existing data.
--
-- Adds:
--   1. `membership_status` ('active' | 'left' | 'removed') & `updated_at`
--      columns on `public.event_members`, plus index for participant lists.
--   2. Safe RLS policy allowing authenticated users (guest or organiser) to
--      read their own membership row without exposing other guests' identities.
--   3. SECURITY DEFINER RPCs enforcing event eligibility, ownership, Unicode
--      display-name sanitization, uniqueness, and role integrity:
--        - public.join_event(p_slug text, p_display_name text)
--        - public.get_my_event_membership(p_slug text)
--        - public.update_my_guest_name(p_slug text, p_display_name text)
--        - public.leave_event(p_slug text)
--        - public.get_event_participant_count(p_slug text)
--        - public.list_event_participants(p_event_id uuid, p_search text, p_sort text, p_limit int, p_offset int)
--        - public.remove_event_participant(p_event_id uuid, p_membership_id uuid)
--        - public.restore_event_participant(p_event_id uuid, p_membership_id uuid)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Extend existing `public.event_members` non-destructively
-- -----------------------------------------------------------------------------
alter table public.event_members
  add column if not exists membership_status text not null default 'active';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'event_members_membership_status_check'
      and conrelid = 'public.event_members'::regclass
  ) then
    alter table public.event_members
      add constraint event_members_membership_status_check
      check (membership_status in ('active', 'left', 'removed'));
  end if;
end;
$$;

alter table public.event_members
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

drop trigger if exists trg_event_members_updated_at on public.event_members;
create trigger trg_event_members_updated_at
  before update on public.event_members
  for each row
  execute function public.set_updated_at();

create index if not exists idx_event_members_event_status_joined
  on public.event_members (event_id, membership_status, joined_at desc);

-- Ensure direct table writes stay revoked; mutations flow strictly via RPCs.
revoke insert, update, delete on public.event_members from anon, authenticated;
grant select on public.event_members to authenticated;

drop policy if exists "event_members_select_own" on public.event_members;
create policy "event_members_select_own"
  on public.event_members
  for select
  to authenticated
  using (user_id = auth.uid());

-- Helper: sanitize optional guest display name (Unicode-friendly, strips control chars)
create or replace function public.normalize_guest_display_name(p_raw text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      left(
        trim(regexp_replace(coalesce(p_raw, ''), '[[:cntrl:]]+', ' ', 'g')),
        60
      ),
      ''
    ),
    'Guest'
  );
$$;

-- -----------------------------------------------------------------------------
-- 2. RPC: join_event (atomic, idempotent, authenticated guests & permanent users)
-- Never accepts user_id or role from the client.
-- -----------------------------------------------------------------------------
create or replace function public.join_event(
  p_slug text,
  p_display_name text default null
)
returns table (
  membership_id uuid,
  event_slug text,
  display_name text,
  role text,
  membership_status text,
  joined_at timestamptz,
  updated_at timestamptz,
  is_owner boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_member public.event_members;
  v_clean_name text;
  v_has_explicit_name boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required to join this event.'
      using errcode = '42501';
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'This event is not available right now.'
      using errcode = '22023';
  end if;

  select *
  into v_event
  from public.events e
  where e.slug = lower(trim(p_slug))
    and e.status = 'published'
    and e.privacy_mode = 'link_and_qr'
    and (e.expires_at is null or e.expires_at > timezone('utc', now()))
  for share;

  if not found then
    raise exception 'This event is no longer accepting participants.'
      using errcode = '22023';
  end if;

  v_has_explicit_name := char_length(trim(regexp_replace(coalesce(p_display_name, ''), '[[:cntrl:]]+', ' ', 'g'))) > 0;
  v_clean_name := public.normalize_guest_display_name(p_display_name);

  select *
  into v_member
  from public.event_members m
  where m.event_id = v_event.id
    and m.user_id = v_uid
  for update;

  if found then
    if v_member.membership_status = 'removed' then
      raise exception 'Participation in this event has been restricted by the organiser.'
        using errcode = '42501';
    end if;

    if v_member.membership_status = 'left' then
      update public.event_members
      set membership_status = 'active',
          display_name = case when v_has_explicit_name then v_clean_name else display_name end
      where id = v_member.id
      returning *
      into v_member;
    end if;
  else
    insert into public.event_members (event_id, user_id, display_name, role, membership_status)
    values (v_event.id, v_uid, v_clean_name, 'guest', 'active')
    on conflict (event_id, user_id) do nothing
    returning *
    into v_member;

    -- Handle extreme concurrent insert race safely
    if v_member.id is null then
      select *
      into v_member
      from public.event_members m
      where m.event_id = v_event.id
        and m.user_id = v_uid;

      if v_member.membership_status = 'removed' then
        raise exception 'Participation in this event has been restricted by the organiser.'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return query
  select
    v_member.id,
    v_event.slug,
    v_member.display_name,
    v_member.role,
    v_member.membership_status,
    v_member.joined_at,
    v_member.updated_at,
    (v_event.organiser_id = v_uid and public.is_permanent_user());
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. RPC: get_my_event_membership
-- Returns caller's own membership (plus owner awareness) only while event is
-- published, link_and_qr, and unexpired.
-- -----------------------------------------------------------------------------
create or replace function public.get_my_event_membership(p_slug text)
returns table (
  membership_id uuid,
  event_slug text,
  display_name text,
  role text,
  membership_status text,
  joined_at timestamptz,
  updated_at timestamptz,
  is_owner boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_member public.event_members;
  v_is_owner boolean := false;
begin
  if v_uid is null then
    return;
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    return;
  end if;

  select *
  into v_event
  from public.events e
  where e.slug = lower(trim(p_slug))
    and e.status = 'published'
    and e.privacy_mode = 'link_and_qr'
    and (e.expires_at is null or e.expires_at > timezone('utc', now()));

  if not found then
    return;
  end if;

  v_is_owner := (v_event.organiser_id = v_uid and public.is_permanent_user());

  select *
  into v_member
  from public.event_members m
  where m.event_id = v_event.id
    and m.user_id = v_uid;

  if found then
    return query
    select
      v_member.id,
      v_event.slug,
      v_member.display_name,
      v_member.role,
      v_member.membership_status,
      v_member.joined_at,
      v_member.updated_at,
      v_is_owner;
    return;
  end if;

  if v_is_owner then
    return query
    select
      null::uuid,
      v_event.slug,
      null::text,
      'organiser'::text,
      'owner'::text,
      null::timestamptz,
      null::timestamptz,
      true;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. RPC: update_my_guest_name
-- Updates ONLY display_name on caller's active membership for this event.
-- -----------------------------------------------------------------------------
create or replace function public.update_my_guest_name(
  p_slug text,
  p_display_name text
)
returns table (
  membership_id uuid,
  event_slug text,
  display_name text,
  role text,
  membership_status text,
  joined_at timestamptz,
  updated_at timestamptz,
  is_owner boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_member public.event_members;
  v_clean_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required to update your display name.'
      using errcode = '42501';
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'This event is not available right now.'
      using errcode = '22023';
  end if;

  select *
  into v_event
  from public.events e
  where e.slug = lower(trim(p_slug))
    and e.status = 'published'
    and e.privacy_mode = 'link_and_qr'
    and (e.expires_at is null or e.expires_at > timezone('utc', now()));

  if not found then
    raise exception 'This event is no longer accepting updates.'
      using errcode = '22023';
  end if;

  v_clean_name := public.normalize_guest_display_name(p_display_name);

  update public.event_members
  set display_name = v_clean_name
  where event_id = v_event.id
    and user_id = v_uid
    and membership_status = 'active'
  returning *
  into v_member;

  if not found then
    raise exception 'Active membership not found for this event.'
      using errcode = '42501';
  end if;

  return query
  select
    v_member.id,
    v_event.slug,
    v_member.display_name,
    v_member.role,
    v_member.membership_status,
    v_member.joined_at,
    v_member.updated_at,
    (v_event.organiser_id = v_uid and public.is_permanent_user());
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. RPC: leave_event (soft leave, preserves future media ownership & other events)
-- -----------------------------------------------------------------------------
create or replace function public.leave_event(p_slug text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required.'
      using errcode = '42501';
  end if;

  select e.id
  into v_event_id
  from public.events e
  where p_slug is not null
    and e.slug = lower(trim(p_slug));

  if v_event_id is null then
    return false;
  end if;

  update public.event_members
  set membership_status = 'left'
  where event_id = v_event_id
    and user_id = v_uid
    and membership_status = 'active';

  return found;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. RPC: get_event_participant_count (public aggregate only, zero PII)
-- -----------------------------------------------------------------------------
create or replace function public.get_event_participant_count(p_slug text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(m.id)::integer
  from public.events e
  left join public.event_members m
    on m.event_id = e.id
   and m.membership_status = 'active'
  where p_slug is not null
    and p_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and e.slug = lower(trim(p_slug))
    and e.status = 'published'
    and e.privacy_mode = 'link_and_qr'
    and (e.expires_at is null or e.expires_at > timezone('utc', now()))
  group by e.id;
$$;

-- -----------------------------------------------------------------------------
-- 7. RPC: list_event_participants (organiser only, NEVER returns user_id/email)
-- -----------------------------------------------------------------------------
create or replace function public.list_event_participants(
  p_event_id uuid,
  p_search text default '',
  p_sort text default 'newest',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  display_name text,
  role text,
  membership_status text,
  joined_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_search text := trim(coalesce(p_search, ''));
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can view participants.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and e.organiser_id = auth.uid()
  ) then
    raise exception 'Event not found or you do not have permission to view participants.'
      using errcode = '42501';
  end if;

  return query
  with filtered as (
    select
      m.id,
      m.display_name,
      m.role,
      m.membership_status,
      m.joined_at,
      m.updated_at
    from public.event_members m
    where m.event_id = p_event_id
      and (
        v_search = ''
        or m.display_name ilike ('%' || v_search || '%')
      )
  )
  select
    f.id,
    f.display_name,
    f.role,
    f.membership_status,
    f.joined_at,
    f.updated_at,
    count(*) over () as total_count
  from filtered f
  order by
    case when p_sort = 'oldest' then f.joined_at end asc,
    case when p_sort <> 'oldest' then f.joined_at end desc
  limit v_limit
  offset v_offset;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. RPCs: remove_event_participant & restore_event_participant (organiser only)
-- Soft state changes preserve future media ownership relationships.
-- -----------------------------------------------------------------------------
create or replace function public.remove_event_participant(
  p_event_id uuid,
  p_membership_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can manage participants.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and e.organiser_id = auth.uid()
  ) then
    raise exception 'Event not found or you do not have permission to manage participants.'
      using errcode = '42501';
  end if;

  update public.event_members
  set membership_status = 'removed'
  where id = p_membership_id
    and event_id = p_event_id;

  return found;
end;
$$;

create or replace function public.restore_event_participant(
  p_event_id uuid,
  p_membership_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_permanent_user() then
    raise exception 'Only permanent authenticated organisers can manage participants.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and e.organiser_id = auth.uid()
  ) then
    raise exception 'Event not found or you do not have permission to manage participants.'
      using errcode = '42501';
  end if;

  update public.event_members
  set membership_status = 'active'
  where id = p_membership_id
    and event_id = p_event_id
    and membership_status = 'removed';

  return found;
end;
$$;

-- -----------------------------------------------------------------------------
-- 9. Explicit function execution grants (least privilege)
-- -----------------------------------------------------------------------------
revoke all on function public.join_event(text, text) from public, anon;
revoke all on function public.get_my_event_membership(text) from public, anon;
revoke all on function public.update_my_guest_name(text, text) from public, anon;
revoke all on function public.leave_event(text) from public, anon;
revoke all on function public.get_event_participant_count(text) from public;
revoke all on function public.list_event_participants(uuid, text, text, integer, integer) from public, anon;
revoke all on function public.remove_event_participant(uuid, uuid) from public, anon;
revoke all on function public.restore_event_participant(uuid, uuid) from public, anon;

grant execute on function public.join_event(text, text) to authenticated;
grant execute on function public.get_my_event_membership(text) to authenticated;
grant execute on function public.update_my_guest_name(text, text) to authenticated;
grant execute on function public.leave_event(text) to authenticated;
grant execute on function public.get_event_participant_count(text) to anon, authenticated;
grant execute on function public.list_event_participants(uuid, text, text, integer, integer) to authenticated;
grant execute on function public.remove_event_participant(uuid, uuid) to authenticated;
grant execute on function public.restore_event_participant(uuid, uuid) to authenticated;
