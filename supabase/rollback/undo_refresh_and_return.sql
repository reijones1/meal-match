-- Undoes 20261222000001_refresh_and_return.sql: stops its hourly job and removes its two functions and
-- the table of "stepped away" marks. No votes, groups or results are touched. Members it has already
-- removed don't come back.
--
-- The app carries on working: it notices the functions have gone the next time a page loads, and a
-- refresh goes back to meaning "left the group". Anyone marked as away at the moment this runs stays
-- in their group until they leave, or until the 48-hour clean-up.

begin;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge-away-members';
  end if;
end;
$$;

drop function if exists public.member_check_in(uuid);
drop function if exists public.member_step_away(uuid);
drop function if exists private.purge_away_members();
drop table if exists private.away_members;

commit;
