-- 02 of 3: ADD SECURE ACCESS
--
-- Adds everything the new app needs. It removes nothing, and the allow-all policies stay in
-- place, so the current live app keeps working after this runs.
--
-- Run on: the dev project, then production BEFORE deploying the new code.
-- Before running on production: export session_results. From this point, a group whose last
-- member leaves is deleted, along with its results.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------------------

-- Nullable until 03, because the current live app doesn't send it.
alter table public.group_members
  add column user_id uuid references auth.users (id) on delete cascade;

create unique index group_members_group_id_user_id_key
  on public.group_members (group_id, user_id);
create index group_members_user_id_idx on public.group_members (user_id);

-- ---------------------------------------------------------------------------------------
-- Locations
-- ---------------------------------------------------------------------------------------

-- Separate from group_members because RLS works on whole rows, and Realtime sends whole rows.
-- This table is deliberately NOT in the Realtime publication.
create table public.member_locations (
  member_id uuid primary key references public.group_members (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

create index member_locations_group_id_idx on public.member_locations (group_id);

alter table public.member_locations enable row level security;
revoke all on public.member_locations from anon;
grant select, insert, update on public.member_locations to authenticated;

-- ---------------------------------------------------------------------------------------
-- Private helpers (not reachable through the API)
-- ---------------------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Policies on group_members can't query group_members directly without infinite recursion,
-- so these look it up as the table owner.
create function private.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = (select auth.uid())
  );
$$;

create function private.is_group_host(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = (select auth.uid()) and m.is_host
  );
$$;

-- True when this member row belongs to the caller and sits in the given group.
create function private.owns_member(p_member_id uuid, p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.id = p_member_id and m.group_id = p_group_id and m.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_group_member(uuid) from public, anon;
revoke all on function private.is_group_host(uuid) from public, anon;
revoke all on function private.owns_member(uuid, uuid) from public, anon;
grant execute on function private.is_group_member(uuid) to authenticated;
grant execute on function private.is_group_host(uuid) to authenticated;
grant execute on function private.owns_member(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------
-- Round stored coordinates to 3 decimal places (about 100 m)
-- ---------------------------------------------------------------------------------------

-- The app rounds before sending as well. These triggers make it a rule the database enforces,
-- so a client calling the API directly can't store anything more precise.

create function private.round_member_location()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.lat := round(new.lat::numeric, 3)::double precision;
  new.lng := round(new.lng::numeric, 3)::double precision;
  new.updated_at := now();
  return new;
end;
$$;

create trigger round_member_location
  before insert or update on public.member_locations
  for each row execute function private.round_member_location();

create function private.round_group_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_lat := round(new.search_lat::numeric, 3)::double precision;
  new.search_lng := round(new.search_lng::numeric, 3)::double precision;
  return new;
end;
$$;

create trigger round_group_search
  before insert or update of search_lat, search_lng on public.groups
  for each row execute function private.round_group_search();

create function private.round_search_center()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.search_center ->> 'lat' is not null then
    new.search_center := new.search_center
      || jsonb_build_object('lat', round((new.search_center ->> 'lat')::numeric, 3));
  end if;
  if new.search_center ->> 'lng' is not null then
    new.search_center := new.search_center
      || jsonb_build_object('lng', round((new.search_center ->> 'lng')::numeric, 3));
  end if;
  return new;
end;
$$;

create trigger round_search_center
  before insert or update of search_center on public.group_restaurant_results
  for each row execute function private.round_search_center();

-- ---------------------------------------------------------------------------------------
-- When a member goes: pass on host status, clear an anchor, or close the group
-- ---------------------------------------------------------------------------------------

-- A trigger rather than a client call, so it covers every route out: Leave, Back to home, a
-- kick, a closed tab, and a deleted anonymous user. SECURITY DEFINER because the person
-- leaving usually isn't allowed to change other members' rows or the group.
create function private.handle_member_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next_member uuid;
begin
  -- Locking the group stops two people leaving at once from both skipping or both promoting.
  -- No row means the group itself is being deleted, so there's nothing to do.
  perform 1 from public.groups g where g.id = old.group_id for update;
  if not found then
    return null;
  end if;

  select m.id into v_next_member
  from public.group_members m
  where m.group_id = old.group_id
  order by m.created_at, m.id
  limit 1;

  if v_next_member is null then
    delete from public.groups g where g.id = old.group_id;
    return null;
  end if;

  if not exists (
    select 1 from public.group_members m
    where m.group_id = old.group_id and m.is_host
  ) then
    update public.group_members m set is_host = true where m.id = v_next_member;
  end if;

  -- Without this, the group would keep showing a search based on someone who has gone.
  update public.groups g
  set search_mode = 'default',
      search_lat = null,
      search_lng = null,
      search_label = null,
      search_anchor_member_id = null
  where g.id = old.group_id and g.search_anchor_member_id = old.id;

  return null;
end;
$$;

create trigger handle_member_removed
  after delete on public.group_members
  for each row execute function private.handle_member_removed();

-- ---------------------------------------------------------------------------------------
-- Creating and joining
-- ---------------------------------------------------------------------------------------

create function private.clean_display_name(p_display_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_name text := btrim(p_display_name);
begin
  if v_name is null or v_name = '' or char_length(v_name) > 40 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;
  return v_name;
end;
$$;

revoke all on function private.clean_display_name(text) from public, anon, authenticated;

create function public.create_group(p_display_name text)
returns table (group_id uuid, room_code text, member_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  -- Leaves out 0/O and 1/I/L so codes are easy to read aloud.
  c_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_user uuid := auth.uid();
  v_name text;
  v_bytes bytea;
  v_code text;
  v_group uuid;
  v_member uuid;
begin
  if v_user is null then
    raise exception 'NOT_SIGNED_IN' using errcode = 'P0001';
  end if;
  v_name := private.clean_display_name(p_display_name);

  for attempt in 1..5 loop
    v_bytes := extensions.gen_random_bytes(5);
    v_code := '';
    for i in 0..4 loop
      v_code := v_code || substr(c_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
    end loop;

    begin
      insert into public.groups (room_code) values (v_code) returning id into v_group;
      exit;
    exception when unique_violation then
      v_group := null; -- Code already taken, so try another.
    end;
  end loop;

  if v_group is null then
    raise exception 'NO_ROOM_CODE' using errcode = 'P0001';
  end if;

  insert into public.group_members (group_id, display_name, is_host, user_id)
  values (v_group, v_name, true, v_user)
  returning id into v_member;

  group_id := v_group;
  room_code := v_code;
  member_id := v_member;
  return next;
end;
$$;

create function public.join_group(p_room_code text, p_display_name text)
returns table (group_id uuid, room_code text, member_id uuid, is_host boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_name text;
  v_code text := upper(btrim(p_room_code));
  v_group public.groups%rowtype;
  v_member uuid;
  v_is_host boolean;
begin
  if v_user is null then
    raise exception 'NOT_SIGNED_IN' using errcode = 'P0001';
  end if;
  v_name := private.clean_display_name(p_display_name);

  -- Wrong code and expired group give the same error, so guessing reveals nothing. The
  -- 24-hour limit keeps the pool of guessable live codes small.
  select g.* into v_group
  from public.groups g
  where g.room_code = v_code and g.created_at > now() - interval '24 hours'
  for update;

  if not found then
    raise exception 'GROUP_NOT_FOUND' using errcode = 'P0001';
  end if;

  select m.id, m.is_host into v_member, v_is_host
  from public.group_members m
  where m.group_id = v_group.id and m.user_id = v_user;

  if v_member is null then
    if v_group.round_started then
      raise exception 'GROUP_ALREADY_STARTED' using errcode = 'P0001';
    end if;

    insert into public.group_members (group_id, display_name, is_host, user_id)
    values (v_group.id, v_name, false, v_user)
    returning id into v_member;
    v_is_host := false;
  end if;

  group_id := v_group.id;
  room_code := v_group.room_code;
  member_id := v_member;
  is_host := v_is_host;
  return next;
end;
$$;

revoke all on function public.create_group(text) from public, anon;
revoke all on function public.join_group(text, text) from public, anon;
grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text, text) to authenticated;

-- ---------------------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------------------

-- These do nothing extra until 03 removes the allow-all policies, because Postgres allows a
-- request if ANY permissive policy allows it. Anonymous sign-ins use the authenticated role.
-- group_members has no insert or update policy on purpose: joining only happens through the
-- functions above, so nobody can skip the room code or make themselves host.

create policy "Members can read their group" on public.groups
  for select to authenticated
  using (private.is_group_member(id));

create policy "Host can update the group" on public.groups
  for update to authenticated
  using (private.is_group_host(id))
  with check (private.is_group_host(id));

create policy "Members can read their group's members" on public.group_members
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "Members can leave and the host can remove" on public.group_members
  for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_group_host(group_id));

create policy "Own location or host can read" on public.member_locations
  for select to authenticated
  using (private.owns_member(member_id, group_id) or private.is_group_host(group_id));

create policy "Members can add their own location" on public.member_locations
  for insert to authenticated
  with check (private.owns_member(member_id, group_id));

create policy "Members can update their own location" on public.member_locations
  for update to authenticated
  using (private.owns_member(member_id, group_id))
  with check (private.owns_member(member_id, group_id));

create policy "Members can read their group's swipes" on public.swipes
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "Members can add their own swipes" on public.swipes
  for insert to authenticated
  with check (private.owns_member(member_id, group_id));

create policy "Host can clear swipes" on public.swipes
  for delete to authenticated
  using (private.is_group_host(group_id));

create policy "Members can read their group's tally" on public.group_tallies
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "Host can create the tally" on public.group_tallies
  for insert to authenticated
  with check (private.is_group_host(group_id));

create policy "Host can update the tally" on public.group_tallies
  for update to authenticated
  using (private.is_group_host(group_id))
  with check (private.is_group_host(group_id));

create policy "Host can clear the tally" on public.group_tallies
  for delete to authenticated
  using (private.is_group_host(group_id));

create policy "Members can read their group's results" on public.session_results
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "Host can record results" on public.session_results
  for insert to authenticated
  with check (private.is_group_host(group_id));

create policy "Members can read their group's restaurants" on public.group_restaurant_results
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "Host can create restaurant results" on public.group_restaurant_results
  for insert to authenticated
  with check (private.is_group_host(group_id));

create policy "Host can update restaurant results" on public.group_restaurant_results
  for update to authenticated
  using (private.is_group_host(group_id))
  with check (private.is_group_host(group_id));

create policy "Host can clear restaurant results" on public.group_restaurant_results
  for delete to authenticated
  using (private.is_group_host(group_id));

create policy "Everyone can read food items" on public.food_items
  for select to anon, authenticated
  using (true);

-- ---------------------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------------------

-- Nothing in the app subscribes to this table.
alter publication supabase_realtime drop table public.session_results;
