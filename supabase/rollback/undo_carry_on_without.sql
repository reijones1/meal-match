-- Undoes 20261222000002_carry_on_without.sql: puts member_check_in back as it was, and removes the three
-- new functions and the note of when each person was last heard from. No groups, members, votes or
-- results are touched. People it has already removed don't come back.
--
-- The app carries on working without them, but the "Carry on without" button no longer appears, and nobody
-- takes over from a host whose phone has gone quiet.
--
-- Run this one before undo_refresh_and_return.sql, if you ever need both.

begin;

drop function if exists public.get_quiet_members(uuid);
drop function if exists public.carry_on_without(uuid);
drop function if exists public.take_over_hosting(uuid);
drop function if exists private.is_quiet(uuid);

-- Exactly as in 20261222000001_refresh_and_return.sql.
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

drop table if exists private.member_last_seen;

commit;
