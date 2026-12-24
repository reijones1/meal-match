-- WRONG JOIN CODES: stop someone guessing their way into a group
--
-- NOT APPLIED YET. Run on the DEV project first and test it. Production only after the owner says so.
-- Needs 20261115000002_harden_create_and_join.sql, which is already on both.
--
-- Why: join_group answered as many wrong codes as anyone cared to send, about 100 a second.
--
-- What it does: after 10 wrong codes in an hour, a person can't join any group until the hour is up, not even
-- with a right code (or they could keep guessing to see which one works). The hour starts at the first wrong one.
--   private.wrong_codes   One row per person who has got a code wrong: how many, and since when. Never which
--                         code. In the private schema with no grants, so nobody can read it. Rows go after an
--                         hour, the next time anyone gets a code wrong.
--   join_group            Replaced. The only differences: it checks and counts, and a wrong code is answered
--                         with no rows instead of the error GROUP_NOT_FOUND, because an error undoes the count.
--
-- What it can't do: someone can still sign in anonymously again and get 10 more. Supabase limits how often
-- (Authentication > Rate Limits).
--
-- On production, publish the app version that goes with it first. It understands both answers. The older one
-- would say "Something went wrong" for a wrong code, instead of "No group found with that code".
--
-- Undo: supabase/rollback/undo_wrong_codes_limit.sql

begin;

create table private.wrong_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  wrong integer not null default 1,
  since timestamptz not null default now()
);

-- Two locks: no grants, and no policies. Only join_group reaches it.
alter table private.wrong_codes enable row level security;
revoke all on private.wrong_codes from public, anon, authenticated;

create or replace function public.join_group(p_room_code text, p_display_name text)
returns table (group_id uuid, room_code text, member_id uuid, is_host boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  c_max_groups_per_person constant integer := 10;
  c_max_members_per_group constant integer := 20;
  c_max_wrong_codes constant integer := 10;
  v_user uuid := auth.uid();
  v_name text;
  v_code text := upper(btrim(p_room_code));
  v_group public.groups%rowtype;
  v_member uuid;
  v_is_host boolean;
begin
  if v_user is null then
    raise exception 'NOT_SIGNED_IN' using errcode = 'P0001';
  end if;
  v_name := private.clean_display_name(p_display_name);

  -- One at a time for each person, so that many guesses at the same moment are all counted.
  perform pg_advisory_xact_lock(hashtextextended('join_group ' || v_user::text, 0));
  if exists (
    select 1 from private.wrong_codes w
    where w.user_id = v_user and w.wrong >= c_max_wrong_codes and w.since > now() - interval '1 hour'
  ) then
    raise exception 'TOO_MANY_WRONG_CODES' using errcode = 'P0001';
  end if;

  -- Wrong code and expired group give the same answer, so guessing reveals nothing. The
  -- 24-hour limit keeps the pool of guessable live codes small.
  select g.* into v_group
  from public.groups g
  where g.room_code = v_code and g.created_at > now() - interval '24 hours'
  for update;

  -- Answers with no rows instead of an error, because an error would undo the counting.
  if not found then
    delete from private.wrong_codes w
    where w.user_id in (
      select expired.user_id from private.wrong_codes expired
      where expired.since <= now() - interval '1 hour'
      for update skip locked
    );
    insert into private.wrong_codes as w (user_id) values (v_user)
    on conflict (user_id) do update set
      wrong = case when w.since <= now() - interval '1 hour' then 1 else w.wrong + 1 end,
      since = case when w.since <= now() - interval '1 hour' then now() else w.since end;
    return;
  end if;

  select m.id, m.is_host into v_member, v_is_host
  from public.group_members m
  where m.group_id = v_group.id and m.user_id = v_user;

  if v_member is null then
    if v_group.round_started then
      raise exception 'GROUP_ALREADY_STARTED' using errcode = 'P0001';
    end if;
    if (select count(*) from public.group_members m where m.group_id = v_group.id) >= c_max_members_per_group then
      raise exception 'GROUP_FULL' using errcode = 'P0001';
    end if;
    if (
       select count(*)
       from public.group_members m
       join public.groups g on g.id = m.group_id
       where m.user_id = v_user and g.created_at > now() - interval '24 hours'
     ) >= c_max_groups_per_person then
      raise exception 'TOO_MANY_GROUPS' using errcode = 'P0001';
    end if;

    insert into public.group_members (group_id, display_name, is_host, user_id)
    values (v_group.id, v_name, false, v_user)
    returning id into v_member;
    v_is_host := false;
  end if;

  group_id := v_group.id;
  room_code := v_group.room_code;
  member_id := v_member;
  is_host := v_is_host;
  return next;
end;
$$;

revoke all on function public.join_group(text, text) from public, anon;
grant execute on function public.join_group(text, text) to authenticated;

commit;
