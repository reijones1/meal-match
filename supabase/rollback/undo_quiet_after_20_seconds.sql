-- Undoes 20261223000001_quiet_after_20_seconds.sql: someone counts as quiet after 30 seconds again.
-- No data is touched, and every app version works with either.
--
-- Run this one before undo_carry_on_without.sql, if you ever need both.

begin;

-- Exactly as in 20261222000002_carry_on_without.sql.
create or replace function private.is_quiet(p_member_id uuid)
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

commit;
