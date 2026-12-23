-- RESTAURANT VOTE: looking at how it stands no longer locks anything
--
-- NOT APPLIED YET. Run on the DEV project first and test it. Production only after the owner says so.
-- Needs 20261223000002_place_vote.sql, and is best run straight after it.
--
-- Why: every phone on the result asks how the vote stands every few seconds, and each time the database locked
-- the group's list, even with nothing to do. So phones queued to look, and each look counted as a change, which
-- is the slowest thing to do on a busy database.
--
-- What it does: replaces one function, open_place_vote. It only reads, unless there is a vote to open, start
-- again or close. Then it takes the same locks as before. What it answers is the same.
--
-- Undo: supabase/rollback/undo_place_vote.sql removes the whole vote, this included. To go back to just the
-- slower version, run the "create function public.open_place_vote" part of 20261223000002_place_vote.sql with
-- "create or replace" in place of "create".

create or replace function public.open_place_vote(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_answer jsonb;
  v_tally uuid;
  v_best text[];
  v_ballot uuid;
begin
  if not private.is_group_member(p_group_id) then
    return null;
  end if;

  -- Just looking, which is nearly always all there is to do. The answer is null if the list's best places have
  -- changed, and there is no row if everyone still in the group has voted but it hasn't been closed.
  select private.place_vote_for_caller(b.id) into v_answer
  from public.place_ballots b
  where b.group_id = p_group_id
    and (
      b.chosen_place_id is not null
      or exists (select 1 from private.place_voters(b.id) p where p.place_id is null)
    );
  if v_answer is not null then
    return v_answer;
  end if;

  -- Nor is there anything to do if there is no vote and there can't be one.
  if not exists (select 1 from public.place_ballots b where b.group_id = p_group_id)
    and (
      coalesce(cardinality(private.best_places(p_group_id)), 0) < 2
      or (select count(*) from public.group_members m where m.group_id = p_group_id) < 2
    ) then
    return null;
  end if;

  -- Locked, so phones asking at the same moment take turns, and the list can't change in the middle.
  select t.id into v_tally
  from public.group_restaurant_results r
  join public.group_tallies t on t.group_id = r.group_id
  where r.group_id = p_group_id
  for update of r for key share of t;

  select b.id into v_ballot
  from public.place_ballots b
  where b.group_id = p_group_id and private.is_current_place_vote(b.id);

  if v_ballot is null then
    delete from public.place_ballots b where b.group_id = p_group_id;
    v_best := private.best_places(p_group_id);
    if coalesce(cardinality(v_best), 0) < 2
      or (select count(*) from public.group_members m where m.group_id = p_group_id) < 2 then
      return null;
    end if;
    insert into public.place_ballots (group_id, tally_id, place_ids)
    values (p_group_id, v_tally, v_best)
    returning id into v_ballot;
  end if;

  -- For when the last person it was waiting for has left.
  perform private.settle_place_vote(v_ballot, false);
  return private.place_vote_for_caller(v_ballot);
end;
$$;
