-- Undoes 20261126000003_restaurant_tiebreak.sql: removes the head-to-head tables and the helper
-- functions. It deletes any previews and votes of a draw in progress, and nothing else. Run it only
-- together with switching the app back to a version that doesn't use them.

begin;

alter publication supabase_realtime drop table public.tiebreak_previews, public.tiebreak_votes;

drop table if exists public.tiebreak_votes;
drop table if exists public.tiebreak_previews;

drop function if exists private.check_tiebreak_vote();
drop function if exists private.limit_tiebreak_previews();

commit;
