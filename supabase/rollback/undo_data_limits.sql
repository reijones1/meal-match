-- Undoes 20261115000001_data_limits.sql. Removes the limits only; it changes and deletes no data.

begin;

drop trigger if exists check_swipe on public.swipes;
drop function if exists private.check_swipe();
drop trigger if exists limit_session_results on public.session_results;
drop function if exists private.limit_session_results();

alter table public.groups
  drop constraint if exists groups_radius_miles_range,
  drop constraint if exists groups_travel_mode_known,
  drop constraint if exists groups_search_mode_known,
  drop constraint if exists groups_card_type_known,
  drop constraint if exists groups_deck_items_size,
  drop constraint if exists groups_search_label_length,
  drop constraint if exists groups_search_point_range;

alter table public.swipes
  drop constraint if exists swipes_cuisine_name_length;

alter table public.group_tallies
  drop constraint if exists group_tallies_candidates_size,
  drop constraint if exists group_tallies_winner_length;

alter table public.session_results
  drop constraint if exists session_results_winner_length;

alter table public.group_restaurant_results
  drop constraint if exists group_restaurant_results_cuisine_length,
  drop constraint if exists group_restaurant_results_radius_range,
  drop constraint if exists group_restaurant_results_center_size,
  drop constraint if exists group_restaurant_results_restaurants_size;

commit;
