-- DRY RUN for 20261115000003_purge_stale_groups.sql. READ-ONLY: it only selects, it deletes nothing.
-- Paste into the SQL Editor of the DEV project and run it BEFORE applying the migration.
-- Each row is a group the purge would delete if it ran right now (no activity for 48 hours).
-- The same rule as private.stale_groups() in the migration. Newest activity first.

select
  a.id as group_id,
  a.room_code,
  a.created_at,
  a.last_activity,
  now() - a.last_activity as inactive_for,
  a.member_count
from (
  select
    g.id,
    g.room_code,
    g.created_at,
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
order by a.last_activity desc;

-- Second query (run it separately): how many groups exist in total, and how many are safe.
-- select count(*) as groups_total,
--        count(*) filter (where created_at < now() - interval '48 hours') as older_than_48h_by_creation
-- from public.groups;

-- Third query (run it separately): confirms every table that points at groups deletes with it.
-- Every row should say CASCADE.
 select conrelid::regclass as table_name, conname,
       case confdeltype when 'c' then 'CASCADE' else 'NOT CASCADE (' || confdeltype::text || ')' end as on_group_delete
 from pg_constraint
 where contype = 'f' and confrelid = 'public.groups'::regclass
 order by conrelid::regclass::text;
