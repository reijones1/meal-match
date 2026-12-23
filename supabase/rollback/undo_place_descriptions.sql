-- Undoes 20261223000004_place_descriptions.sql: removes the daily limit on asking Gemini about a restaurant.
-- The only thing deleted is today's count of questions. Without it the describe-place function refuses every
-- question, so nothing can be spent, and the vote carries on as normal.

begin;

drop function if exists public.claim_place_description(uuid, text);
drop table if exists private.description_counts;

commit;
