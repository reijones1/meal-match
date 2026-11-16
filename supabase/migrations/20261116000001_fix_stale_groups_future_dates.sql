-- FIX FOR 20261115000003_purge_stale_groups.sql: dates in the future.
--
-- NOT APPLIED YET. Run on DEV first.
--
-- The bug: started_at and a tally's decided_at are written by the browser, so a host can set
-- them to any date. Migration 3 capped such a date at now(), which counted it as activity
-- happening right now, every hour, for ever. A group with a start date of 2999 was never
-- purged. Now a date in the future is ignored (it counts as no activity at all), so the group
-- is judged by its other, server-written dates.
--
-- This only replaces one function. It deletes nothing and changes no data.
-- Run on: the dev project, then production together with migration 3.
-- Undo:   supabase/rollback/undo_fix_stale_groups_future_dates.sql

create or replace function private.stale_groups()
returns table (group_id uuid, created_at timestamptz, last_activity timestamptz, member_count bigint)
language sql
stable
set search_path = ''
as $$
  select a.id, a.created_at, a.last_activity, a.member_count
  from (
    select
      g.id,
      g.created_at,
      -- greatest() skips nulls, so a missing kind of activity is simply ignored. started_at and
      -- the tally's decided_at are written by the browser, so a value in the future is ignored
      -- (not capped): nobody can keep a group alive for ever by setting a far-future date.
      greatest(
        g.created_at,
        case when g.started_at <= now() then g.started_at end,
        (select max(m.created_at) from public.group_members m where m.group_id = g.id),
        (select max(s.created_at) from public.swipes s where s.group_id = g.id),
        (select max(r.decided_at) from public.session_results r where r.group_id = g.id),
        (select max(greatest(t.created_at, case when t.decided_at <= now() then t.decided_at end))
           from public.group_tallies t where t.group_id = g.id),
        (select max(rr.computed_at) from public.group_restaurant_results rr where rr.group_id = g.id),
        (select max(l.updated_at) from public.member_locations l where l.group_id = g.id)
      ) as last_activity,
      (select count(*) from public.group_members m where m.group_id = g.id) as member_count
    from public.groups g
  ) a
  where a.last_activity < now() - interval '48 hours'
$$;

revoke all on function private.stale_groups() from public, anon, authenticated;
