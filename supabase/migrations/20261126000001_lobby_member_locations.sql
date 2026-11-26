-- LOBBY MAP: let every member see roughly where the group is
--
-- NOT APPLIED YET. Run on the DEV project only until go-live is finished.
--
-- What it does: adds one function, get_group_member_locations(group_id). It is ADDITIVE: no
-- table, policy or existing function changes, so the app version that doesn't use it keeps working.
--   * The caller must be a member of that group. Anyone else (an outsider, a different group's
--     host, someone who has left) gets no rows.
--   * The host gets the stored points (rounded to about 100 m), as the host can already read.
--   * Everyone else gets each point rounded to 2 decimal places (a grid of about 1.1 km north to
--     south and 0.7 km east to west in London, so a point can be up to about 0.55 km out). The
--     rounding happens here, so the precise value never reaches a non-host's browser. It is the
--     same answer every time, so asking repeatedly can't average it back to the real spot.
--   * Returns only member_id, lat and lng. The app already has names from group_members.
--   * Members who haven't shared a location have no row.
--
-- The "Own location or host can read" policy on member_locations is NOT changed: reading the
-- table directly still gives a non-host only their own row.
--
-- Run on: dev. Production only after the owner says go-live is done.
-- Undo:   supabase/rollback/undo_lobby_member_locations.sql

begin;

create function public.get_group_member_locations(p_group_id uuid)
returns table (member_id uuid, lat double precision, lng double precision)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.member_id,
    case when private.is_group_host(p_group_id)
      then l.lat else round(l.lat::numeric, 2)::double precision end,
    case when private.is_group_host(p_group_id)
      then l.lng else round(l.lng::numeric, 2)::double precision end
  from public.member_locations l
  where l.group_id = p_group_id
    and private.is_group_member(p_group_id);
$$;

revoke all on function public.get_group_member_locations(uuid) from public, anon;
grant execute on function public.get_group_member_locations(uuid) to authenticated;

commit;
