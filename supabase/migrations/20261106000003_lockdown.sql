-- 03 of 3: LOCKDOWN
--
-- Removes public access and deletes data from before the security work.
--
-- Run on: the dev project, then production AFTER the new code is live and tested.
--
-- THIS PERMANENTLY DELETES DATA, and the free plan has no automatic backups. Check that
-- session_results has been exported. Any browser still running the old code stops working
-- until it refreshes, so pick a quiet time.

begin;

-- Old data. These rows have no owner, so nobody could reach them under the new rules, but
-- they still hold names and exact locations. Deleting a group cascades to its other tables.
-- Groups that someone has joined with the new code are kept.
delete from public.groups g
where not exists (
  select 1 from public.group_members m
  where m.group_id = g.id and m.user_id is not null
);

-- Old-app members of a group that a new-app user also joined.
delete from public.group_members where user_id is null;

-- Precise coordinates must not stay behind in rows that were kept.
alter table public.group_members drop column lat;
alter table public.group_members drop column lng;

alter table public.group_members alter column user_id set not null;

-- One vote per member per item, so nobody can stuff the tally through the API.
delete from public.swipes a
using public.swipes b
where a.member_id = b.member_id
  and a.cuisine_name = b.cuisine_name
  and (a.created_at, a.id) > (b.created_at, b.id);

alter table public.swipes
  add constraint swipes_member_id_cuisine_name_key unique (member_id, cuisine_name);

drop policy "Allow all access to groups" on public.groups;
drop policy "Allow all access to group_members" on public.group_members;
drop policy "Allow all access to swipes" on public.swipes;
drop policy "Allow all access to session_results" on public.session_results;
drop policy "Allow all access to group_tallies" on public.group_tallies;
drop policy "Allow all access to group_restaurant_results" on public.group_restaurant_results;
drop policy "Allow all access to food_items" on public.food_items;

-- Policies decide which rows; grants decide which actions. Start from nothing, then give back
-- only what the app needs. This also removes TRUNCATE, which RLS doesn't cover.
revoke all on all tables in schema public from anon, authenticated;

grant select on public.food_items to anon, authenticated;

grant select on public.groups to authenticated;
-- Column list on purpose: room_code, created_at and the unused columns stay read-only.
grant update (
  started_at, card_type, deck_items, is_rematch, round_started,
  search_mode, search_lat, search_lng, search_label, search_anchor_member_id,
  travel_mode, radius_miles
) on public.groups to authenticated;

grant select, delete on public.group_members to authenticated;
grant select, insert, update on public.member_locations to authenticated;
grant select, insert, delete on public.swipes to authenticated;
grant select, insert, update, delete on public.group_tallies to authenticated;
grant select, insert on public.session_results to authenticated;
grant select, insert, update, delete on public.group_restaurant_results to authenticated;

commit;
