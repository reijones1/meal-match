-- QUIET AFTER 20 SECONDS: offer "Carry on without" 10 seconds sooner
--
-- NOT APPLIED YET. Run on the DEV project first and test it. Production only after the owner says so.
-- Needs 20261222000002_carry_on_without.sql, which is already on both.
--
-- What it does: someone counts as quiet after 20 seconds of silence instead of 30. Nothing else changes,
-- and no data is touched.
--
-- The app version that goes with it checks in every 6 seconds instead of 10, so it still takes three
-- missed check-ins in a row. On production, publish that version first: with the older one, two missed
-- check-ins are enough to show the button for a phone that is fine.
--
-- Undo: supabase/rollback/undo_quiet_after_20_seconds.sql

begin;

-- The same as in 20261222000002_carry_on_without.sql, with 20 instead of 30. Who may call it stays as it was.
create or replace function private.is_quiet(p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(s.seen_at, m.created_at) < now() - interval '20 seconds'
  from public.group_members m
  left join private.member_last_seen s on s.member_id = m.id
  where m.id = p_member_id;
$$;

commit;
