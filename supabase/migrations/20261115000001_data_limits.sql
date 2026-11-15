-- DATA LIMITS  (db-review findings M1 and M4)
--
-- NOT APPLIED YET. Written during the database review of 15 November 2026 and not run anywhere,
-- so run it on DEV first and then run the e2e tests.
--
-- What it does: stops anyone storing oversized or nonsense values, and makes the database
-- refuse votes that aren't part of the current round. It deletes nothing.
--
-- Run on: the dev project, then production AFTER 20261106000003_lockdown.sql.
-- Undo:   supabase/rollback/undo_data_limits.sql
--
-- The constraints are NOT VALID on purpose: that means "check every new or changed row, but
-- don't scan the rows already there", so one odd old row can't make this migration fail.

begin;

-- ---------------------------------------------------------------------------------------
-- Group settings: only the values the app actually uses
-- ---------------------------------------------------------------------------------------

alter table public.groups
  add constraint groups_radius_miles_range
    check (radius_miles between 1 and 50) not valid,
  add constraint groups_travel_mode_known
    check (travel_mode in ('WALKING', 'TRANSIT', 'DRIVING', 'BICYCLING')) not valid,
  add constraint groups_search_mode_known
    check (search_mode in ('default', 'manual', 'anchor', 'visual')) not valid,
  add constraint groups_card_type_known
    check (card_type is null or card_type in ('cuisines', 'dishes')) not valid,
  -- The biggest real deck is 30 dishes. 60 items of up to 80 characters leaves room to grow.
  add constraint groups_deck_items_size
    check (
      deck_items is null
      or (cardinality(deck_items) <= 60 and char_length(array_to_string(deck_items, '')) <= 4800)
    ) not valid,
  add constraint groups_search_label_length
    check (search_label is null or char_length(search_label) <= 300) not valid,
  add constraint groups_search_point_range
    check (
      (search_lat is null or search_lat between -90 and 90)
      and (search_lng is null or search_lng between -180 and 180)
    ) not valid;

-- ---------------------------------------------------------------------------------------
-- Votes: only during a round, and only for something on the deck
-- ---------------------------------------------------------------------------------------

alter table public.swipes
  add constraint swipes_cuisine_name_length check (char_length(cuisine_name) <= 80) not valid;

-- With the one-vote-per-item rule from the lockdown, this also caps how many votes a member
-- can store: at most one per card on the deck.
-- SECURITY DEFINER so it can read the group whatever the caller's access is. It only acts for
-- the caller's own member row; anyone else falls through to the access rules, which refuse.
create function private.check_swipe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.owns_member(new.member_id, new.group_id) then
    return new;
  end if;

  if not exists (
    select 1 from public.groups g
    where g.id = new.group_id
      and g.round_started
      and new.cuisine_name = any (g.deck_items)
  ) then
    raise exception 'SWIPE_NOT_IN_ROUND' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function private.check_swipe() from public, anon, authenticated;

create trigger check_swipe
  before insert on public.swipes
  for each row execute function private.check_swipe();

-- ---------------------------------------------------------------------------------------
-- Tallies and results
-- ---------------------------------------------------------------------------------------

alter table public.group_tallies
  add constraint group_tallies_candidates_size
    check (
      cardinality(candidate_cuisines) <= 60
      and char_length(array_to_string(candidate_cuisines, '')) <= 4800
    ) not valid,
  add constraint group_tallies_winner_length
    check (winning_cuisine is null or char_length(winning_cuisine) <= 80) not valid;

alter table public.session_results
  add constraint session_results_winner_length check (char_length(winning_cuisine) <= 80) not valid;

-- The host can add results but not delete them, so without a cap this table is the easiest
-- one to fill. 200 rounds in one group is far more than a real evening.
create function private.limit_session_results()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.session_results r where r.group_id = new.group_id) >= 200 then
    raise exception 'TOO_MANY_RESULTS' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.limit_session_results() from public, anon, authenticated;

create trigger limit_session_results
  before insert on public.session_results
  for each row execute function private.limit_session_results();

-- ---------------------------------------------------------------------------------------
-- Restaurant results
-- ---------------------------------------------------------------------------------------

-- A real list is 10 to 30 restaurants, roughly 2 KB each.
alter table public.group_restaurant_results
  add constraint group_restaurant_results_cuisine_length
    check (char_length(cuisine_name) <= 80) not valid,
  add constraint group_restaurant_results_radius_range
    check (radius_miles between 1 and 50) not valid,
  add constraint group_restaurant_results_center_size
    check (octet_length(search_center::text) <= 500) not valid,
  add constraint group_restaurant_results_restaurants_size
    check (
      jsonb_typeof(restaurants) = 'array'
      and jsonb_array_length(restaurants) <= 100
      and octet_length(restaurants::text) <= 300000
    ) not valid;

commit;
