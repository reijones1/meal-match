-- STEP 4 of 4. Read-only. Rows still present for each test group. EXPECT: A and D all 0; B and C all 1 (A had 2 members).
select g.tag,
  (select count(*) from public.groups x where x.id = g.id) as groups,
  (select count(*) from public.group_members x where x.group_id = g.id) as members,
  (select count(*) from public.swipes x where x.group_id = g.id) as swipes,
  (select count(*) from public.member_locations x where x.group_id = g.id) as locations,
  (select count(*) from public.group_tallies x where x.group_id = g.id) as tallies,
  (select count(*) from public.session_results x where x.group_id = g.id) as results,
  (select count(*) from public.group_restaurant_results x where x.group_id = g.id) as restaurants
from (values ('A (old)','5041eeea-b327-4e92-b696-eab0b05ed26d'::uuid), ('B (fresh)','2e03e07c-e7a7-47d6-8353-57b2c799bc13'::uuid), ('C (old + 1 fresh vote)','5d64b569-29ab-409f-b3b1-d2733eedad6f'::uuid), ('D (future start)','2946ab24-1fd9-47df-9b36-6a2ed150e4b1'::uuid)) as g(tag, id)
order by g.tag;

-- Also EXPECT 0 here: any row anywhere that still points at a member of A or D.
select
  (select count(*) from public.member_locations where member_id in ('4f2470d2-3a5a-402e-bc63-bf86319e7380','376e6001-4940-421d-bf2b-7f39694121b6','e39a95cc-8a6e-4cf1-8406-1841157047e4')) as locations_by_member,
  (select count(*) from public.swipes where member_id in ('4f2470d2-3a5a-402e-bc63-bf86319e7380','376e6001-4940-421d-bf2b-7f39694121b6','e39a95cc-8a6e-4cf1-8406-1841157047e4')) as swipes_by_member,
  (select count(*) from public.group_members where id in ('4f2470d2-3a5a-402e-bc63-bf86319e7380','376e6001-4940-421d-bf2b-7f39694121b6','e39a95cc-8a6e-4cf1-8406-1841157047e4')) as members_by_id;
