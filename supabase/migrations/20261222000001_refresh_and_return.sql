-- REFRESH AND COME BACK: tell a refresh apart from someone leaving
--
-- NOT APPLIED YET. Run on the DEV project first and test it. Production only after the owner says so.
--
-- Why: a browser gives the same signal when a page is refreshed and when its tab is closed. Until now
-- the app removed the person from the group on that signal, so refreshing in the middle of a round
-- lost their votes and their place, and nobody can join a round that has started.
--
-- What it does instead: the page leaves a mark, "stepped away at 19:04". If it comes back, the mark is
-- taken off and the person carries on where they were. If it doesn't, they are removed after 15
-- seconds, and everything that already happens when someone leaves still happens (host status passes
-- on, an empty group is deleted, and the others stop waiting for them).
--
-- It is ADDITIVE: no existing table, policy or function changes, so the app version that doesn't use it
-- keeps working, and the new app version works without it (there, a refresh still means leaving).
--
--   private.away_members       The marks: a member id and a time, nothing else. In the private schema
--                              with no grants, so the app can't read or write it directly.
--   member_step_away(member)   Leaves the mark. Only for the caller's own place in a group.
--   member_check_in(member)    "I'm still here", called every 10 seconds or so by each open app. Takes
--                              the caller's own mark off, removes people who stepped away more than 15
--                              seconds ago (from this group, or the caller's own places in other
--                              groups), and answers whether the caller is the host now. No answer
--                              means the caller isn't in the group any more.
--   Nobody can remove someone who hasn't stepped away themselves: the mark can only be left by the
--   person's own sign-in.
--
--   purge-away-members         Once an hour, removes anyone still marked after 10 minutes. It is for
--                              groups where everybody closed their tab, so nobody is left to check in.
--                              Without it their names and rough locations would stay until the
--                              48-hour clean-up. It DELETES those members (and so empty groups), as
--                              closing the tab does today.
--
-- Undo: supabase/rollback/undo_refresh_and_return.sql

begin;

create table private.away_members (
  member_id uuid primary key references public.group_members (id) on delete cascade,
  since timestamptz not null default now()
);

-- Two locks: no grants, and no policies. Only the functions below reach it.
alter table private.away_members enable row level security;
revoke all on private.away_members from public, anon, authenticated;

create function public.member_step_away(p_member_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.away_members (member_id)
  select m.id
  from public.group_members m
  where m.id = p_member_id and m.user_id = (select auth.uid())
  on conflict (member_id) do update set since = now();
$$;

create function public.member_check_in(p_member_id uuid)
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

revoke all on function public.member_step_away(uuid) from public, anon;
revoke all on function public.member_check_in(uuid) from public, anon;
grant execute on function public.member_step_away(uuid) to authenticated;
grant execute on function public.member_check_in(uuid) to authenticated;

create function private.purge_away_members()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.group_members m
  using private.away_members a
  where a.member_id = m.id and a.since < now() - interval '10 minutes';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function private.purge_away_members() from public, anon, authenticated;

-- 47 minutes past every hour, half an hour after purge-stale-groups. Skipped if pg_cron isn't switched
-- on (20261115000003_purge_stale_groups.sql does that); everything above works without it.
do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('purge-away-members', '47 * * * *', 'select private.purge_away_members()');
  end if;
end;
$$;

commit;
