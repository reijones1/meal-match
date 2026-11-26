-- Undoes 20261126000001_lobby_member_locations.sql: removes the get_group_member_locations
-- function. It changes and deletes no data. The lobby map stops loading points, so run this
-- only together with switching the app back to a version that doesn't use it.

begin;

drop function if exists public.get_group_member_locations(uuid);

commit;
