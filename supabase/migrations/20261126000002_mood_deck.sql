-- TWO-STAGE DECK: moods first, then cuisines
--
-- NOT APPLIED YET. Run on the DEV project only until go-live is finished.
--
-- What it does: adds two columns to groups, so the host can say which step of a round the group
-- is on and which moods the group kept. ADDITIVE: nothing existing changes, so the app version
-- that doesn't know about them keeps working (it just leaves both empty).
--   * deck_stage: null (an old-style round), 'moods' (step 1: everyone swipes the six moods) or
--     'cuisines' (step 2: the cuisines from the kept moods).
--   * kept_moods: the mood ids the host kept after step 1, so every member's screen can say
--     "You're all in the mood for: ..." and so the host can be replaced mid-round.
--   * nearby_filtered: true when step 2 only holds cuisines the host's app found enough open
--     restaurants for nearby, so everyone's screen can say so honestly. Only a yes/no is stored,
--     never any Google data.
--
-- Mood votes use the existing swipes table: the mood titles go into groups.deck_items, which is
-- all the existing check_swipe rule needs, and card_type stays 'cuisines'. The host's app deletes
-- the mood votes in the same step that starts step 2, so only step 2 votes are ever counted.
--
-- The host can set the new columns the same way it already sets deck_items (column-level grant;
-- the existing "Host can update the group" policy decides who).
--
-- Run on: dev. Production only after the owner says go-live is done.
-- Undo:   supabase/rollback/undo_mood_deck.sql

begin;

alter table public.groups
  add column deck_stage text,
  add column kept_moods text[],
  add column nearby_filtered boolean;

alter table public.groups
  add constraint groups_deck_stage_known
    check (deck_stage is null or deck_stage in ('moods', 'cuisines')),
  add constraint groups_kept_moods_size
    check (
      kept_moods is null
      or (cardinality(kept_moods) <= 6 and char_length(array_to_string(kept_moods, '')) <= 200)
    );

grant update (deck_stage, kept_moods, nearby_filtered) on public.groups to authenticated;

commit;
