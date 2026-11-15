-- HARDEN CREATE AND JOIN  (db-review findings M1, M2 and L4)
--
-- NOT APPLIED YET. Written during the database review of 15 November 2026 and not run anywhere,
-- so run it on DEV first and then run the e2e tests.
--
-- What it does, by replacing three functions (nothing is deleted, existing groups keep their
-- 5-character codes and keep working):
--   * New room codes are 6 characters instead of 5: 887 million possible codes instead of 29
--     million, so guessing takes 31 times longer. The join box already accepts 6 characters.
--   * One person can be in at most 10 groups at once, and a group can hold at most 20 people.
--     "At once" means groups made in the last 24 hours, the same window join_group allows. An
--     old group someone never left (closed tab, phone killed the page) doesn't count, because
--     nobody can see or leave it, so it would lock them out for good.
--   * Names lose invisible and control characters, and runs of spaces become one space.
--
-- Run on: the dev project, then production AFTER 20261106000003_lockdown.sql.
-- Undo:   supabase/rollback/undo_harden_create_and_join.sql
--
-- The two new errors (TOO_MANY_GROUPS, GROUP_FULL) have friendly wording in FRIENDLY_ERRORS in
-- src/lib/groups.js.

begin;

create or replace function private.clean_display_name(p_display_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_name text;
begin
  -- Tabs and line breaks become ordinary spaces first, so "a<tab>b" stays two words.
  v_name := regexp_replace(coalesce(p_display_name, ''), '\s+', ' ', 'g');
  -- Then remove control characters, the soft hyphen, zero-width characters and text-direction
  -- overrides: none of them show on screen, and they let one name pass itself off as another.
  -- Written as \u escapes (not pasted characters) so a copy and paste can't lose them.
  --   0001-001F, 007F-009F  control characters
  --   00AD                  soft hyphen
  --   200B-200F             zero-width spaces and joiners, left-to-right and right-to-left marks
  --   202A-202E             text-direction embeddings and overrides
  --   2060-2069             word joiner and direction isolates
  --   FEFF                  zero-width no-break space
  v_name := regexp_replace(
    v_name,
    '[\u0001-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]',
    '',
    'g'
  );
  v_name := btrim(regexp_replace(v_name, '\s+', ' ', 'g'));

  if v_name = '' or char_length(v_name) > 40 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;
  return v_name;
end;
$$;

create or replace function public.create_group(p_display_name text)
returns table (group_id uuid, room_code text, member_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  -- Leaves out 0/O and 1/I/L so codes are easy to read aloud.
  c_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c_code_length constant integer := 6;
  c_max_groups_per_person constant integer := 10;
  v_user uuid := auth.uid();
  v_name text;
  v_bytes bytea;
  v_code text;
  v_group uuid;
  v_member uuid;
begin
  if v_user is null then
    raise exception 'NOT_SIGNED_IN' using errcode = 'P0001';
  end if;
  v_name := private.clean_display_name(p_display_name);

  if (
       select count(*)
       from public.group_members m
       join public.groups g on g.id = m.group_id
       where m.user_id = v_user and g.created_at > now() - interval '24 hours'
     ) >= c_max_groups_per_person then
    raise exception 'TOO_MANY_GROUPS' using errcode = 'P0001';
  end if;

  for attempt in 1..5 loop
    v_bytes := extensions.gen_random_bytes(c_code_length);
    v_code := '';
    for i in 0..(c_code_length - 1) loop
      v_code := v_code || substr(c_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
    end loop;

    begin
      insert into public.groups (room_code) values (v_code) returning id into v_group;
      exit;
    exception when unique_violation then
      v_group := null; -- Code already taken, so try another.
    end;
  end loop;

  if v_group is null then
    raise exception 'NO_ROOM_CODE' using errcode = 'P0001';
  end if;

  insert into public.group_members (group_id, display_name, is_host, user_id)
  values (v_group, v_name, true, v_user)
  returning id into v_member;

  group_id := v_group;
  room_code := v_code;
  member_id := v_member;
  return next;
end;
$$;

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

  -- Wrong code and expired group give the same error, so guessing reveals nothing. The
  -- 24-hour limit keeps the pool of guessable live codes small.
  select g.* into v_group
  from public.groups g
  where g.room_code = v_code and g.created_at > now() - interval '24 hours'
  for update;

  if not found then
    raise exception 'GROUP_NOT_FOUND' using errcode = 'P0001';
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

-- CREATE OR REPLACE keeps the existing permissions. Repeated here so this file is safe even
-- if they were changed by hand.
revoke all on function private.clean_display_name(text) from public, anon, authenticated;
revoke all on function public.create_group(text) from public, anon;
revoke all on function public.join_group(text, text) from public, anon;
grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text, text) to authenticated;

commit;
