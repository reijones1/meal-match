-- Undoes 20261115000002_harden_create_and_join.sql by putting back the three functions exactly
-- as 20261106000002_add_secure_access.sql defined them. Groups made in the meantime keep their
-- 6-character codes and keep working. It changes and deletes no data.

begin;

create or replace function private.clean_display_name(p_display_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_name text := btrim(p_display_name);
begin
  if v_name is null or v_name = '' or char_length(v_name) > 40 then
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

  for attempt in 1..5 loop
    v_bytes := extensions.gen_random_bytes(5);
    v_code := '';
    for i in 0..4 loop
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

revoke all on function private.clean_display_name(text) from public, anon, authenticated;
revoke all on function public.create_group(text) from public, anon;
revoke all on function public.join_group(text, text) from public, anon;
grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text, text) to authenticated;

commit;
