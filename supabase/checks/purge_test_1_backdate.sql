-- STEP 1 of 4. DEV ONLY. Makes test groups A, C and D look 72 hours old.
-- B is left fresh. C keeps ONE fresh vote, so it must survive. D has a start date in the year 2999.
begin;
alter table public.member_locations disable trigger round_member_location;  -- it would reset updated_at
update public.groups set created_at = now() - interval '72 hours',
  started_at = case when id = '2946ab24-1fd9-47df-9b36-6a2ed150e4b1' then started_at else now() - interval '72 hours' end
  where id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','5d64b569-29ab-409f-b3b1-d2733eedad6f','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
update public.group_members set created_at = now() - interval '72 hours' where group_id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','5d64b569-29ab-409f-b3b1-d2733eedad6f','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
update public.swipes set created_at = now() - interval '72 hours' where group_id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
update public.session_results set decided_at = now() - interval '72 hours' where group_id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','5d64b569-29ab-409f-b3b1-d2733eedad6f','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
update public.group_tallies set created_at = now() - interval '72 hours', decided_at = now() - interval '72 hours' where group_id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','5d64b569-29ab-409f-b3b1-d2733eedad6f','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
update public.group_restaurant_results set computed_at = now() - interval '72 hours' where group_id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','5d64b569-29ab-409f-b3b1-d2733eedad6f','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
update public.member_locations set updated_at = now() - interval '72 hours' where group_id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','5d64b569-29ab-409f-b3b1-d2733eedad6f','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
alter table public.member_locations enable trigger round_member_location;
commit;
