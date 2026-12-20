-- "CRAVING" AND "NOT TONIGHT" SWIPES
--
-- NOT APPLIED YET. Run on the DEV project only until go-live is finished.
--
-- What it does: adds one optional column to swipes, `reaction`, so a vote can be more than yes or no.
--   * null      an ordinary yes (liked = true) or no (liked = false). Every existing row stays this.
--   * 'craving' a strong yes. Always liked = true. The app counts it as 1.5 yeses (one per person per round).
--   * 'not_tonight' a veto. Always liked = false. The app takes the cuisine out of the running.
-- `liked` keeps its old meaning, so an app version that doesn't know about `reaction` still reads a
-- craving as a yes and a veto as a no.
-- ADDITIVE: nothing existing changes. No new access rules are needed: swipes already allow a member
-- to add their own votes during a round (check_swipe), and the insert grant covers new columns.
--
-- Run on: dev. Production only after the owner says go-live is done.
-- Undo:   supabase/rollback/undo_craving_and_veto.sql

begin;

alter table public.swipes
  add column reaction text;

alter table public.swipes
  add constraint swipes_reaction_matches_vote
    check (
      reaction is null
      or (reaction = 'craving' and liked)
      or (reaction = 'not_tonight' and not liked)
    );

commit;
