-- CARRY ON WITHOUT SOMEONE: notice when a phone has gone quiet
--
-- NOT APPLIED YET. Run on the DEV project first and test it. Production only after the owner says so.
-- Needs 20261222000001_refresh_and_return.sql, which is already on both.
--
-- Why: someone is only dropped from a round if their phone gets a last "I'm leaving" out
-- (member_step_away). A flat battery, no signal, or a browser that shuts the tab too fast says nothing,
-- and everybody else was left waiting for them for good.
--
-- What it does instead: the database notes when it last heard from each person. Being quiet never gets
-- anyone dropped by itself, because a locked phone is quiet too, and only the people in the room know
-- which it is. Once someone has been quiet for 30 seconds, the people waiting for them get a button.
--
-- It is ADDITIVE: the app version that doesn't know about it keeps working, and the new app version
-- works without it (there, nobody ever counts as quiet).
--
--   private.member_last_seen   A member id and a time, nothing else. In the private schema with no
--                              grants, so the app can't read or write it directly. It goes when the
--                              member goes.
--   member_check_in(member)    Already there, called every 10 seconds or so by each open app. It now
--                              also notes the time. Everything else about it is unchanged.
--   get_quiet_members(group)   Who has been quiet for 30 seconds: id, name and whether they are the
--                              host. Only for the caller's own group, and never the caller.
--   carry_on_without(member)   The button. Removes that person, as if they had left, votes included.
--                              Only during a round: in the lobby, removing people is up to the host.
--   take_over_hosting(group)   Makes the caller host instead of a host who has gone quiet. The old host
--                              stays in the group and keeps their votes. For when the group is waiting
--                              for something only the host's app does.
--   Both only work in the caller's own group, on someone who is quiet at that moment. So nobody whose app
--   is open can be removed or replaced, whatever a browser sends.
--
-- Undo: supabase/rollback/undo_carry_on_without.sql

begin;

create table private.member_last_seen (
  member_id uuid primary key references public.group_members (id) on delete cascade,
  seen_at timestamptz not null default now()
);

-- Two locks: no grants, and no policies. Only the functions below reach it.
alter table private.member_last_seen enable row level security;
revoke all on private.member_last_seen from public, anon, authenticated;

-- The same as in 20261222000001_refresh_and_return.sql, plus the insert.
create or replace function public.member_check_in(p_member_id uuid)
returns table (is_host boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group uuid;
begin
  select m.group_id into v_group
  from public.group_members m
  where m.id = p_member_id and m.user_id = v_user;
  if v_group is null then
    return;
  end if;

  insert into private.member_last_seen (member_id) values (p_member_id)
  on conflict (member_id) do update set seen_at = now();

  delete from private.away_members a where a.member_id = p_member_id;

  -- The trigger handle_member_removed does the rest: a new host if needed, no empty groups.
  delete from public.group_members m
  using private.away_members a
  where a.member_id = m.id
    and a.since < now() - interval '15 seconds'
    and (m.group_id = v_group or m.user_id = v_user);

  return query select m.is_host from public.group_members m where m.id = p_member_id;
end;
$$;

-- 30 seconds is three check-ins missed in a row. Someone who has only just joined and hasn't checked in
-- yet counts from when they joined.
create function private.is_quiet(p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(s.seen_at, m.created_at) < now() - interval '30 seconds'
  from public.group_members m
  left join private.member_last_seen s on s.member_id = m.id
  where m.id = p_member_id;
$$;

create function public.get_quiet_members(p_group_id uuid)
returns table (member_id uuid, display_name text, is_host boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.display_name, m.is_host
  from public.group_members m
  where m.group_id = p_group_id
    and private.is_group_member(p_group_id)
    and m.user_id is distinct from (select auth.uid())
    and private.is_quiet(m.id)
  order by m.created_at, m.id;
$$;

-- Answers whether this call removed them. False means they are back, or had already gone.
create function public.carry_on_without(p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The trigger handle_member_removed does the rest here too.
  delete from public.group_members m
  using public.groups g
  where m.id = p_member_id
    and g.id = m.group_id
    and g.round_started
    and m.user_id is distinct from (select auth.uid())
    and private.is_group_member(m.group_id)
    and private.is_quiet(m.id);
  return found;
end;
$$;

-- Answers whether this call made the caller host.
create function public.take_over_hosting(p_group_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host uuid;
  v_me uuid;
begin
  -- Locks the host's row, so if two phones ask at once the second one finds a new host and stops.
  select m.id into v_host
  from public.group_members m
  where m.group_id = p_group_id
    and m.is_host
    and private.is_group_member(p_group_id)
    and private.is_quiet(m.id)
  for update;
  if v_host is null then
    return false;
  end if;

  -- Locked too, so the group can't be left with no host if the caller is being removed right now.
  select m.id into v_me
  from public.group_members m
  where m.group_id = p_group_id and m.user_id = (select auth.uid())
  for update;
  if v_me is null or v_me = v_host then
    return false;
  end if;

  update public.group_members m set is_host = (m.id = v_me) where m.id in (v_host, v_me);
  return true;
end;
$$;

revoke all on function private.is_quiet(uuid) from public, anon, authenticated;
revoke all on function public.member_check_in(uuid) from public, anon;
revoke all on function public.get_quiet_members(uuid) from public, anon;
revoke all on function public.carry_on_without(uuid) from public, anon;
revoke all on function public.take_over_hosting(uuid) from public, anon;
grant execute on function public.member_check_in(uuid) to authenticated;
grant execute on function public.get_quiet_members(uuid) to authenticated;
grant execute on function public.carry_on_without(uuid) to authenticated;
grant execute on function public.take_over_hosting(uuid) to authenticated;

commit;
