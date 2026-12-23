-- Undoes 20261223000002_place_vote.sql and 20261223000003_place_vote_just_look.sql: removes the restaurant
-- vote's two tables and its functions. It deletes any vote in progress and the place a group has just picked,
-- and nothing else.
--
-- The app carries on working without them: a round ends on the list of restaurants, as it did before.

begin;

alter publication supabase_realtime drop table public.place_ballots;

drop function if exists public.open_place_vote(uuid);
drop function if exists public.cast_place_vote(uuid, text);
drop function if exists public.decide_place_vote(uuid);
drop function if exists private.place_vote_for_caller(uuid);
drop function if exists private.settle_place_vote(uuid, boolean);
drop function if exists private.can_decide_place_vote(uuid);
drop function if exists private.place_voters(uuid);
drop function if exists private.is_current_place_vote(uuid);
drop function if exists private.best_places(uuid);

drop table if exists private.place_votes;
drop table if exists public.place_ballots;

commit;
