-- Undoes 20261115000003_purge_stale_groups.sql: stops the hourly job and removes its functions.
-- Rows the job already deleted don't come back. The pg_cron extension is left switched on.

select cron.unschedule('purge-stale-groups');
drop function if exists private.purge_stale_groups();
drop function if exists private.stale_groups();
