-- RESTAURANT VOTE: the group picks one place together
--
-- NOT APPLIED YET. Run on the DEV project first and test it. Production only after the owner says so.
--
-- Why: a round used to end on a list of ten places, and nothing helped the group settle on one.
--
-- What it does: once a cuisine has won and the host's app has saved the list of restaurants, the best
-- three on that list go to a vote. Everyone taps one, and every phone then shows the same place.
--
-- It is ADDITIVE: no existing table, policy or function changes, so the app version that doesn't know
-- about it keeps working, and the new app version works without it (there, a round still ends on the list).
--
--   place_ballots              One row per group: the places in the vote, best first, and which one won.
--                              Members of the group can read it. Nobody can write to it directly.
--   private.place_votes        Who voted for what. In the private schema with no grants, so nobody can
--                              read it, not even with their own code: the app is only told how many have
--                              voted, and which place the person asking picked.
--   open_place_vote(group)     How the vote stands. Opens it the first time someone in the group asks, and
--                              starts it again if the list's best three are different places by then (the
--                              host changed the search area). Asking is all a phone has to do. No vote if
--                              there are fewer than two places, or nobody else in the group.
--   cast_place_vote(vote, place)   One vote each, for a place in the vote, while it is open.
--   decide_place_vote(vote)    "Decide now": closes it on the votes so far. The host can at any time.
--                              Anyone else who has voted can once it has been open for a minute, in case
--                              the host's phone has died.
--
-- The database closes the vote, not anybody's phone, as soon as everyone has voted. "Everyone" is whoever was
-- in the group when it opened and still is, so nobody waits for someone who has left. Most votes wins, and a
-- tie goes to the place higher on the list.
--
-- Both tables are emptied by themselves: the vote goes when the round's result does, which is at the
-- start of the next round, and a person's vote goes when they leave the group.
--
-- Undo: supabase/rollback/undo_place_vote.sql

begin;

create table public.place_ballots (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null unique references public.groups (id) on delete cascade,
  tally_id uuid not null unique references public.group_tallies (id) on delete cascade,
  -- Google's ids for the places, best first. Their names and the rest stay in group_restaurant_results.
  place_ids text[] not null
    check (cardinality(place_ids) between 2 and 3 and char_length(array_to_string(place_ids, '')) <= 1500),
  chosen_place_id text, -- null while the vote is open
  was_tie boolean not null default false,
  opened_at timestamptz not null default now(),
  voted_at timestamptz -- the latest vote. A change here is what tells the other phones to look again.
);

alter table public.place_ballots enable row level security;
revoke all on public.place_ballots from anon, authenticated;
grant select on public.place_ballots to authenticated;

create policy "Members can read their group's place vote" on public.place_ballots
  for select to authenticated
  using (private.is_group_member(group_id));

create table private.place_votes (
  ballot_id uuid not null references public.place_ballots (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  place_id text not null,
  primary key (ballot_id, member_id)
);

create index place_votes_member_id_idx on private.place_votes (member_id);

-- Two locks: no grants, and no policies. Only the functions below reach it.
alter table private.place_votes enable row level security;
revoke all on private.place_votes from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- Helpers (not reachable through the API)
-- ---------------------------------------------------------------------------------------

-- The best three places on the group's list, best first (the order the host's app saved them in). The list
-- must be for the cuisine that won: after "pick a past winner", an older one can still be there.
create function private.best_places(p_group_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_agg(best.id order by best.position)
  from (
    select e.place ->> 'id' as id, e.position
    from public.group_restaurant_results r
    join public.group_tallies t on t.group_id = r.group_id and t.winning_cuisine = r.cuisine_name
    cross join lateral jsonb_array_elements(r.restaurants) with ordinality as e (place, position)
    where r.group_id = p_group_id and e.place ->> 'id' is not null
    order by e.position
    limit 3
  ) best;
$$;

-- Whether this is still the vote to have. The same places in another order are the same vote.
create function private.is_current_place_vote(p_ballot_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.place_ballots b
    cross join lateral (select private.best_places(b.group_id) as ids) best
    where b.id = p_ballot_id and b.place_ids @> best.ids and b.place_ids <@ best.ids
  );
$$;

-- The people the vote waits for, and whether each has voted. Someone who joins afterwards (which takes the
-- host going back to the lobby) isn't on the voting screen, so they don't count.
create function private.place_voters(p_ballot_id uuid)
returns table (member_id uuid, user_id uuid, place_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.user_id, v.place_id
  from public.place_ballots b
  join public.group_members m on m.group_id = b.group_id and m.created_at <= b.opened_at
  left join private.place_votes v on v.ballot_id = b.id and v.member_id = m.id
  where b.id = p_ballot_id;
$$;

create function private.can_decide_place_vote(p_ballot_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_group_host(b.group_id)
    or (
      b.opened_at < now() - interval '60 seconds'
      and exists (
        select 1 from private.place_voters(b.id) p
        where p.user_id = (select auth.uid()) and p.place_id is not null
      )
    )
  from public.place_ballots b
  where b.id = p_ballot_id;
$$;

-- Closes the vote if everyone has voted, or straight away if p_now. Does nothing if it is closed already.
create function private.settle_place_vote(p_ballot_id uuid, p_now boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_places text[];
begin
  -- Locked before counting, so that two last votes at the same moment can't each miss the other.
  select b.place_ids into v_places
  from public.place_ballots b
  where b.id = p_ballot_id and b.chosen_place_id is null
  for update;
  if v_places is null then
    return;
  end if;

  if not p_now and exists (select 1 from private.place_voters(p_ballot_id) p where p.place_id is null) then
    return;
  end if;

  with counted as (
    select c.place_id, c.position, count(p.member_id) as votes
    from unnest(v_places) with ordinality as c (place_id, position)
    left join private.place_voters(p_ballot_id) p on p.place_id = c.place_id
    group by c.place_id, c.position
  ),
  ranked as (
    select r.place_id, r.votes,
      row_number() over (order by r.votes desc, r.position) as rank,
      count(*) over (partition by r.votes) as with_as_many
    from counted r
  )
  update public.place_ballots b
  set chosen_place_id = r.place_id, was_tie = r.with_as_many > 1
  from ranked r
  where b.id = p_ballot_id and r.rank = 1;
end;
$$;

-- How the vote stands, for the person asking. Null if it is gone, or about to start again.
create function private.place_vote_for_caller(p_ballot_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id,
    'places', places.list,
    'voted', (select count(p.place_id) from private.place_voters(b.id) p),
    'total', (select count(*) from private.place_voters(b.id) p),
    'my_place_id', (select p.place_id from private.place_voters(b.id) p where p.user_id = (select auth.uid())),
    'chosen_place_id', b.chosen_place_id,
    'was_tie', b.was_tie,
    'can_decide', b.chosen_place_id is null and private.can_decide_place_vote(b.id)
  )
  from public.place_ballots b
  cross join lateral (
    select jsonb_agg(saved.place order by i.position) as list
    from unnest(b.place_ids) with ordinality as i (place_id, position)
    cross join lateral (
      select e.place
      from public.group_restaurant_results r
      cross join lateral jsonb_array_elements(r.restaurants) as e (place)
      where r.group_id = b.group_id and e.place ->> 'id' = i.place_id
      limit 1
    ) saved
  ) places
  where b.id = p_ballot_id
    and private.is_group_member(b.group_id)
    and private.is_current_place_vote(b.id);
$$;

-- ---------------------------------------------------------------------------------------
-- What the app calls
-- ---------------------------------------------------------------------------------------

create function public.open_place_vote(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tally uuid;
  v_best text[];
  v_ballot uuid;
begin
  if not private.is_group_member(p_group_id) then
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

-- Answers how the vote stands afterwards. If it closed or started again a moment before, the vote isn't
-- counted, and the answer (or null) says so.
create function public.cast_place_vote(p_ballot_id uuid, p_place_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ballot public.place_ballots%rowtype;
  v_member uuid;
begin
  select b.* into v_ballot from public.place_ballots b where b.id = p_ballot_id for update;
  select p.member_id into v_member
  from private.place_voters(p_ballot_id) p
  where p.user_id = (select auth.uid());
  if v_member is null or not private.is_current_place_vote(p_ballot_id) then
    return null;
  end if;

  if v_ballot.chosen_place_id is null then
    if p_place_id is null or p_place_id <> all (v_ballot.place_ids) then
      raise exception 'VOTE_NOT_ALLOWED' using errcode = 'P0001';
    end if;
    -- One each. A second try is the same tap again after a lost answer, so it isn't an error.
    insert into private.place_votes (ballot_id, member_id, place_id)
    values (p_ballot_id, v_member, p_place_id)
    on conflict do nothing;
    update public.place_ballots b set voted_at = now() where b.id = p_ballot_id;
    perform private.settle_place_vote(p_ballot_id, false);
  end if;

  return private.place_vote_for_caller(p_ballot_id);
end;
$$;

create function public.decide_place_vote(p_ballot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.can_decide_place_vote(p_ballot_id) and private.is_current_place_vote(p_ballot_id) then
    perform private.settle_place_vote(p_ballot_id, true);
  end if;
  return private.place_vote_for_caller(p_ballot_id);
end;
$$;

revoke all on function private.best_places(uuid) from public, anon, authenticated;
revoke all on function private.is_current_place_vote(uuid) from public, anon, authenticated;
revoke all on function private.place_voters(uuid) from public, anon, authenticated;
revoke all on function private.can_decide_place_vote(uuid) from public, anon, authenticated;
revoke all on function private.settle_place_vote(uuid, boolean) from public, anon, authenticated;
revoke all on function private.place_vote_for_caller(uuid) from public, anon, authenticated;
revoke all on function public.open_place_vote(uuid) from public, anon;
revoke all on function public.cast_place_vote(uuid, text) from public, anon;
revoke all on function public.decide_place_vote(uuid) from public, anon;
grant execute on function public.open_place_vote(uuid) to authenticated;
grant execute on function public.cast_place_vote(uuid, text) to authenticated;
grant execute on function public.decide_place_vote(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------------------

alter publication supabase_realtime add table public.place_ballots;

commit;
