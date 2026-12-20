-- RESTAURANT HEAD-TO-HEAD: how a draw is settled
--
-- NOT APPLIED YET. Run on the DEV project only until go-live is finished.
--
-- What it does: adds two new tables. ADDITIVE: no existing table, policy or function changes,
-- so the app version that doesn't know about them keeps working.
--
--   tiebreak_previews  When a round ends in a draw, the host's app searches for restaurants for
--                      each tied cuisine (at most 4) and saves a small preview here: the search
--                      centre, a few summary numbers and the top 3 restaurants with travel times.
--                      Everyone in the group reads it, so only one browser pays for the search.
--                      Kept apart from group_restaurant_results, which allows one row per group
--                      and belongs to the winner's full list.
--   tiebreak_votes     Each member's one vote for the cuisine they'd rather go to.
--
-- Access follows the existing pattern:
--   * Members of the group can read previews and votes. Only the host can write or delete
--     previews. A member can add their own vote only, once, and only while the draw is open
--     and only for a cuisine that has a preview. Nobody changes a vote; the host's app clears
--     both tables at the start of each round, with swipes and the tally.
--   * Size limits on every column that holds free-form data, and at most 4 previews per group.
--   * The search centre is rounded to 3 decimal places (about 100 m) by the same trigger that
--     does it for group_restaurant_results.
--   * Both tables are added to the Realtime publication, so previews and the count of votes
--     reach everyone live.
--
-- Run on: dev. Production only after the owner says go-live is done.
-- Undo:   supabase/rollback/undo_restaurant_tiebreak.sql  (drops both tables and their data)

begin;

-- ---------------------------------------------------------------------------------------
-- Previews
-- ---------------------------------------------------------------------------------------

create table public.tiebreak_previews (
  group_id uuid not null references public.groups (id) on delete cascade,
  cuisine_name text not null check (char_length(cuisine_name) <= 80),
  -- 'error' when the search failed: the cuisine can still be voted for, it just has no places.
  status text not null default 'ok' check (status in ('ok', 'error')),
  -- How many cuisines tied before the host's app chose at most 4 to show.
  tied_count smallint not null default 0 check (tied_count between 0 and 60),
  search_center jsonb check (search_center is null or octet_length(search_center::text) <= 500),
  radius_miles integer check (radius_miles is null or radius_miles between 1 and 50),
  travel_mode text check (travel_mode is null or travel_mode in ('WALKING', 'TRANSIT', 'DRIVING', 'BICYCLING')),
  summary jsonb not null default '{}'::jsonb check (octet_length(summary::text) <= 1000),
  restaurants jsonb not null default '[]'::jsonb
    check (
      jsonb_typeof(restaurants) = 'array'
      and jsonb_array_length(restaurants) <= 5
      and octet_length(restaurants::text) <= 40000
    ),
  created_at timestamptz not null default now(),
  primary key (group_id, cuisine_name)
);

alter table public.tiebreak_previews enable row level security;
revoke all on public.tiebreak_previews from anon;
grant select, insert, update, delete on public.tiebreak_previews to authenticated;

create policy "Members can read their group's previews" on public.tiebreak_previews
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "Host can add previews" on public.tiebreak_previews
  for insert to authenticated
  with check (private.is_group_host(group_id));

create policy "Host can update previews" on public.tiebreak_previews
  for update to authenticated
  using (private.is_group_host(group_id))
  with check (private.is_group_host(group_id));

create policy "Host can clear previews" on public.tiebreak_previews
  for delete to authenticated
  using (private.is_group_host(group_id));

create trigger round_search_center
  before insert or update of search_center on public.tiebreak_previews
  for each row execute function private.round_search_center();

-- At most 4 previews per group (the screen shows at most 4 cuisines).
create function private.limit_tiebreak_previews()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.tiebreak_previews p where p.group_id = new.group_id) >= 4 then
    raise exception 'TOO_MANY_PREVIEWS' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.limit_tiebreak_previews() from public, anon, authenticated;

create trigger limit_tiebreak_previews
  before insert on public.tiebreak_previews
  for each row execute function private.limit_tiebreak_previews();

-- ---------------------------------------------------------------------------------------
-- Votes
-- ---------------------------------------------------------------------------------------

create table public.tiebreak_votes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  cuisine_name text not null check (char_length(cuisine_name) <= 80),
  created_at timestamptz not null default now(),
  -- One vote per person per draw (the tables are cleared when a new round starts).
  constraint tiebreak_votes_one_per_member unique (member_id)
);

create index tiebreak_votes_group_id_idx on public.tiebreak_votes (group_id);

alter table public.tiebreak_votes enable row level security;
revoke all on public.tiebreak_votes from anon;
grant select, insert, delete on public.tiebreak_votes to authenticated;

create policy "Members can read their group's votes" on public.tiebreak_votes
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "Members can add their own vote" on public.tiebreak_votes
  for insert to authenticated
  with check (private.owns_member(member_id, group_id));

create policy "Host can clear votes" on public.tiebreak_votes
  for delete to authenticated
  using (private.is_group_host(group_id));

-- A vote must be for a cuisine that has a preview, while the draw is still open: there is a
-- tally with no winner yet, and the host hasn't moved on to picking by hand. Like check_swipe,
-- this only acts for the caller's own member row; anyone else falls through to the policies.
create function private.check_tiebreak_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.owns_member(new.member_id, new.group_id) then
    return new;
  end if;

  if not exists (
    select 1
    from public.tiebreak_previews p
    join public.group_tallies t on t.group_id = p.group_id
    where p.group_id = new.group_id
      and p.cuisine_name = new.cuisine_name
      and t.winning_cuisine is null
      and not t.skip_rematch
  ) then
    raise exception 'VOTE_NOT_ALLOWED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function private.check_tiebreak_vote() from public, anon, authenticated;

create trigger check_tiebreak_vote
  before insert on public.tiebreak_votes
  for each row execute function private.check_tiebreak_vote();

-- ---------------------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------------------

alter publication supabase_realtime add table public.tiebreak_previews, public.tiebreak_votes;

commit;
