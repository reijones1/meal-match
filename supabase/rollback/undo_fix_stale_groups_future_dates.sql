-- Undoes 20261116000001_fix_stale_groups_future_dates.sql by putting back the version of
-- private.stale_groups() from migration 3, which caps future dates at now() (so a group with a
-- far-future start date is never purged). Deletes and changes no data.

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

revoke all on function private.stale_groups() from public, anon, authenticated;
