-- PLACE DESCRIPTIONS: the daily limit on asking Gemini about a restaurant
--
-- NOT APPLIED YET. Run on the DEV project first and test it. Production only after the owner says so.
--
-- Why: during the vote, each phone asks what the restaurants are like. The answers come from Gemini, through the
-- describe-place function (supabase/functions/describe-place), and every question can cost money. This is what
-- that function asks first, signed in as whoever's phone it is.
--
-- It is ADDITIVE: no existing table, policy or function changes. It stores how many questions each person has
-- asked today, never which restaurant, and never the answer (Google doesn't allow keeping or sharing those).
--
--   private.description_counts     One row per person per day. In the private schema with no grants, so nobody
--                                  can read it. Rows from earlier days go the next time anyone asks.
--   claim_place_description(group, place)   Counts one question and answers with the restaurant's saved name,
--                                  address and location. Null if the caller isn't in the group, or the place
--                                  isn't in its vote, so the key can't be used to ask about anything else.
--
-- The limits: 30 a day each (ten votes on three places), and 150 a day for everyone together, which keeps
-- a month under Google's 5,000 free lookups if each question takes one. Days are in UTC.
--
-- Undo: supabase/rollback/undo_place_descriptions.sql

begin;

create table private.description_counts (
  day date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  asked integer not null default 0,
  primary key (day, user_id)
);

create index description_counts_user_id_idx on private.description_counts (user_id);

alter table private.description_counts enable row level security;
revoke all on private.description_counts from public, anon, authenticated;

create function public.claim_place_description(p_group_id uuid, p_place_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_each constant integer := 30;
  c_everyone constant integer := 150;
  v_user uuid := (select auth.uid());
  v_today date := (now() at time zone 'utc')::date;
  v_place jsonb;
begin
  if v_user is null or not private.is_group_member(p_group_id) then
    return null;
  end if;

  select e.place into v_place
  from public.place_ballots b
  join public.group_restaurant_results r on r.group_id = b.group_id
  cross join lateral jsonb_array_elements(r.restaurants) as e (place)
  where b.group_id = p_group_id
    and p_place_id = any (b.place_ids)
    and e.place ->> 'id' = p_place_id
  limit 1;
  if v_place is null then
    return null;
  end if;

  -- One at a time, so that two questions at the same moment can't both be the last one allowed.
  perform pg_advisory_xact_lock(hashtext('claim_place_description'));
  delete from private.description_counts c where c.day < v_today;
  if coalesce((select c.asked from private.description_counts c where c.day = v_today and c.user_id = v_user), 0) >= c_each
    or coalesce((select sum(c.asked) from private.description_counts c where c.day = v_today), 0) >= c_everyone then
    return jsonb_build_object('allowed', false);
  end if;
  insert into private.description_counts as c (day, user_id, asked)
  values (v_today, v_user, 1)
  on conflict (day, user_id) do update set asked = c.asked + 1;

  return jsonb_build_object(
    'allowed', true,
    'name', v_place ->> 'name',
    'address', v_place ->> 'address',
    'location', v_place -> 'location'
  );
end;
$$;

revoke all on function public.claim_place_description(uuid, text) from public, anon;
grant execute on function public.claim_place_description(uuid, text) to authenticated;

commit;
