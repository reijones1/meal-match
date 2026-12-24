-- READ-ONLY. Tells you which migrations are already applied on the project you run it in.
-- Paste into the SQL Editor of the DEV project. Every value should be true or false; nothing is changed.

select * from (values
  ('1 baseline',
     to_regclass('public.groups') is not null and to_regclass('public.food_items') is not null),
  ('2 secure_access (20261106000002)',
     to_regclass('public.member_locations') is not null
     and to_regprocedure('public.create_group(text)') is not null
     and to_regprocedure('public.join_group(text,text)') is not null),
  ('3 lockdown (20261106000003)',
     not exists (select 1 from pg_policies where schemaname = 'public' and policyname like 'Allow all access%')
     and exists (select 1 from pg_constraint where conname = 'swipes_member_id_cuisine_name_key')
     and not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'group_members' and column_name = 'lat')),
  ('4 data_limits (20261115000001)',
     exists (select 1 from pg_constraint where conname = 'groups_radius_miles_range')
     and to_regprocedure('private.check_swipe()') is not null
     and to_regprocedure('private.limit_session_results()') is not null),
  ('5 harden_create_and_join (20261115000002)',
     coalesce(pg_get_functiondef(to_regprocedure('public.create_group(text)')) like '%TOO_MANY_GROUPS%', false)
     and coalesce(pg_get_functiondef(to_regprocedure('public.join_group(text,text)')) like '%GROUP_FULL%', false)),
  ('6 purge_stale_groups, functions (20261115000003)',
     to_regprocedure('private.purge_stale_groups()') is not null
     and to_regprocedure('private.stale_groups()') is not null),
  ('7 future-dates fix (20261116000001)',
     coalesce(pg_get_functiondef(to_regprocedure('private.stale_groups()')) like '%started_at <= now()%', false)),
  ('8 hide_member_user_id (20261115000004), optional',
     not has_table_privilege('authenticated', 'public.group_members', 'select')
     and has_column_privilege('authenticated', 'public.group_members', 'id', 'select')
     and not has_column_privilege('authenticated', 'public.group_members', 'user_id', 'select')),
  ('lobby_member_locations (20261126000001)',
     to_regprocedure('public.get_group_member_locations(uuid)') is not null),
  ('mood_deck (20261126000002)',
     exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'groups' and column_name = 'deck_stage')),
  ('restaurant_tiebreak (20261126000003)',
     to_regclass('public.tiebreak_votes') is not null and to_regclass('public.tiebreak_previews') is not null),
  ('fix_tiebreak_preview_limit (20261126000004)',
     coalesce(pg_get_functiondef(to_regprocedure('private.limit_tiebreak_previews()')) like '%new.cuisine_name%', false)),
  ('craving_and_veto (20261220000001)',
     exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'swipes' and column_name = 'reaction')),
  ('reactions_setting (20261220000002)',
     exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'groups' and column_name = 'reactions_enabled')),
  ('refresh_and_return (20261222000001)',
     to_regclass('private.away_members') is not null
     and to_regprocedure('public.member_check_in(uuid)') is not null
     and to_regprocedure('public.member_step_away(uuid)') is not null),
  ('carry_on_without (20261222000002)',
     to_regclass('private.member_last_seen') is not null
     and to_regprocedure('public.get_quiet_members(uuid)') is not null
     and to_regprocedure('public.carry_on_without(uuid)') is not null
     and to_regprocedure('public.take_over_hosting(uuid)') is not null
     and coalesce(pg_get_functiondef(to_regprocedure('public.member_check_in(uuid)')) like '%member_last_seen%', false)),
  ('quiet_after_20_seconds (20261223000001)',
     coalesce(pg_get_functiondef(to_regprocedure('private.is_quiet(uuid)')) like '%20 seconds%', false)),
  ('place_vote (20261223000002)',
     to_regclass('public.place_ballots') is not null
     and to_regclass('private.place_votes') is not null
     and to_regprocedure('public.open_place_vote(uuid)') is not null
     and to_regprocedure('public.cast_place_vote(uuid,text)') is not null
     and to_regprocedure('public.decide_place_vote(uuid)') is not null),
  ('place_vote_just_look (20261223000003)',
     coalesce(pg_get_functiondef(to_regprocedure('public.open_place_vote(uuid)')) like '%Just looking%', false)),
  ('place_descriptions (20261223000004)',
     to_regclass('private.description_counts') is not null
     and to_regprocedure('public.claim_place_description(uuid,text)') is not null),
  ('wrong_codes_limit (20261223000005)',
     to_regclass('private.wrong_codes') is not null
     and coalesce(pg_get_functiondef(to_regprocedure('public.join_group(text,text)')) like '%TOO_MANY_WRONG_CODES%', false)),
  ('pg_cron switched on',
     exists (select 1 from pg_extension where extname = 'pg_cron'))
) as t(what, applied);

-- SECOND QUERY. Run it separately, and only if the last row above says pg_cron is on
-- (otherwise it errors, which is harmless). Shows whether the hourly jobs exist:
select jobname, schedule, active from cron.job where jobname in ('purge-stale-groups', 'purge-away-members');
