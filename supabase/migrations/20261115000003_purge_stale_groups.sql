-- PURGE STALE GROUPS  (db-review finding M3)
--
-- NOT APPLIED YET. Written during the database review of 15 November 2026 and not run anywhere,
-- so run it on DEV first.
--
-- What it does: once an hour, deletes every group created more than 48 hours ago, together
-- with its members, locations, votes, tally, results and restaurant list (they cascade).
-- Today a group only goes when its last member leaves, so a group whose members just closed
-- their tabs stays for ever, names and locations included.
--
-- THIS DELETES DATA ON A SCHEDULE, including session_results. If you want to keep winners for
-- statistics, export or copy them first (see the decision in docs/db-review.md).
--
-- Needs the pg_cron extension, which Supabase includes on every plan. If the first statement
-- fails, enable it in the dashboard (Database > Extensions > pg_cron) and run the rest again.
--
-- Run on: the dev project, then production AFTER 20261106000003_lockdown.sql.
-- Undo:   supabase/rollback/undo_purge_stale_groups.sql (stops the schedule; deleted rows
--         don't come back).

create extension if not exists pg_cron with schema pg_catalog;

-- SECURITY DEFINER so the scheduled job can delete whatever the access rules say. Nobody can
-- call it through the API: it's in the private schema and execute is revoked from every API role.
create function private.purge_stale_groups()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  -- Joining already stops 24 hours after a group is created. 48 hours leaves a wide margin
  -- for a group that's still mid-round.
  delete from public.groups g where g.created_at < now() - interval '48 hours';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function private.purge_stale_groups() from public, anon, authenticated;

-- 17 minutes past every hour.
select cron.schedule('purge-stale-groups', '17 * * * *', $$select private.purge_stale_groups()$$);
