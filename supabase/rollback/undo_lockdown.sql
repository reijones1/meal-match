-- EMERGENCY ONLY: undoes 20261106000003_lockdown.sql.
--
-- This puts the database back to being PUBLIC, so use it only to get the app working while you
-- fix a problem, then lock it down again. It does not restore deleted data.
--
-- The new code works after this. If you've also rolled the live site back to the OLD code in
-- Vercel, that works too, because the lat and lng columns are re-added here.

begin;

alter table public.group_members add column if not exists lat double precision;
alter table public.group_members add column if not exists lng double precision;
alter table public.group_members alter column user_id drop not null;

alter table public.swipes drop constraint if exists swipes_member_id_cuisine_name_key;

create policy "Allow all access to groups" on public.groups
  for all to public using (true) with check (true);
create policy "Allow all access to group_members" on public.group_members
  for all to public using (true) with check (true);
create policy "Allow all access to swipes" on public.swipes
  for all to public using (true) with check (true);
create policy "Allow all access to session_results" on public.session_results
  for all to public using (true) with check (true);
create policy "Allow all access to group_tallies" on public.group_tallies
  for all to public using (true) with check (true);
create policy "Allow all access to group_restaurant_results" on public.group_restaurant_results
  for all to public using (true) with check (true);
create policy "Allow all access to food_items" on public.food_items
  for all to public using (true) with check (true);

grant all on all tables in schema public to anon, authenticated;
revoke all on public.member_locations from anon;
grant select, insert, update on public.member_locations to authenticated;

commit;
