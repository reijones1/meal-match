-- PURGE STALE GROUPS  (db-review finding M3)
--
-- NOT APPLIED YET. Written during the database review of 15 November 2026 and not run anywhere,
-- so run it on DEV first.
--
-- What it does: once an hour, deletes every group with NO ACTIVITY for 48 hours, together with
-- everything attached to it (members, locations, votes, tally, results, restaurant list). All
-- of those tables are defined "on delete cascade" from groups, so nothing is left behind.
-- Today a group only goes when its last member leaves, so a group whose members just closed
-- their tabs stays for ever, names and locations included.
--
-- "No activity" means the LATEST of: the group being created, its round starting, the latest
-- member joining, the latest vote, the latest result, the tally being made or decided, the
-- restaurant list being computed, and the latest location update. A group that is mid-round
-- or has only just finished is never deleted. Age alone never deletes anything.
--
-- THIS DELETES DATA ON A SCHEDULE, including session_results. Nothing is kept: no winners, no
-- statistics. Deleted rows don't come back.
--
-- Before running it, look at what it would delete: supabase/checks/stale_groups_dry_run.sql
-- (read-only). After it is applied, the same list is: select * from private.stale_groups();
--
-- Needs the pg_cron extension, which Supabase includes on every plan (it still has to be
-- switched on). The first statement tries to switch it on. If it fails, enable it in the
-- dashboard (Database > Extensions > pg_cron) and run this file again.
--
-- Run on: the dev project, then production AFTER 20261106000003_lockdown.sql.
-- Undo:   supabase/rollback/undo_purge_stale_groups.sql (stops the schedule; deleted rows
--         don't come back).
-- Switch the job off without undoing: select cron.unschedule('purge-stale-groups');

create extension if not exists pg_cron with schema pg_catalog;

-- Which groups are stale right now, with their last activity. Used by the purge, and runnable
-- by hand as a dry run. It changes nothing. Not reachable through the API.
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
      -- the tally's decided_at are written by the browser (the host can set them), so they are
      -- capped at now(): nobody can keep a group alive for ever by setting a date in the future.
      greatest(
        g.created_at,
        least(g.started_at, now()),
        (select max(m.created_at) from public.group_members m where m.group_id = g.id),
        (select max(s.created_at) from public.swipes s where s.group_id = g.id),
        (select max(r.decided_at) from public.session_results r where r.group_id = g.id),
        (select max(greatest(t.created_at, least(t.decided_at, now())))
           from public.group_tallies t where t.group_id = g.id),
        (select max(rr.computed_at) from public.group_restaurant_results rr where rr.group_id = g.id),
        (select max(l.updated_at) from public.member_locations l where l.group_id = g.id)
      ) as last_activity,
      (select count(*) from public.group_members m where m.group_id = g.id) as member_count
    from public.groups g
  ) a
  where a.last_activity < now() - interval '48 hours'
$$;

-- SECURITY DEFINER so the scheduled job can delete whatever the access rules say. Nobody can
-- call it through the API: it's in the private schema and execute is revoked from every API role.
create or replace function private.purge_stale_groups()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.groups g
  where g.id in (select s.group_id from private.stale_groups() s);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function private.stale_groups() from public, anon, authenticated;
revoke all on function private.purge_stale_groups() from public, anon, authenticated;

-- 17 minutes past every hour. Scheduling the same name again replaces the job, so running this
-- file twice leaves one job, not two.
select cron.schedule('purge-stale-groups', '17 * * * *', $$select private.purge_stale_groups()$$);
