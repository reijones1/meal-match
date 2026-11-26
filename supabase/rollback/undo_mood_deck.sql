-- Undoes 20261126000002_mood_deck.sql: removes groups.deck_stage, groups.kept_moods and groups.nearby_filtered and their
-- constraints. They only hold the current round's step and kept moods, so no history is lost.
-- Run it only together with switching the app back to a version that doesn't use them.

begin;

alter table public.groups
  drop constraint if exists groups_deck_stage_known,
  drop constraint if exists groups_kept_moods_size;

alter table public.groups
  drop column if exists deck_stage,
  drop column if exists kept_moods,
  drop column if exists nearby_filtered;

commit;
