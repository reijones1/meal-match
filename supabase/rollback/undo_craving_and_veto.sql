-- Undoes 20261220000001_craving_and_veto.sql: removes swipes.reaction and its constraint.
-- Cravings then count as ordinary yeses and "Not tonight" votes as ordinary noes (the `liked` value
-- was always stored alongside), so only the extra strength and veto are lost. Run it only together
-- with switching the app back to a version that doesn't use the column.

begin;

alter table public.swipes
  drop constraint if exists swipes_reaction_matches_vote;

alter table public.swipes
  drop column if exists reaction;

commit;
