-- Undoes 20261223000005_wrong_codes_limit.sql: puts join_group back exactly as
-- 20261115000002_harden_create_and_join.sql has it, and drops the count of wrong codes. No group is touched,
-- and the app works either way.

begin;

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

revoke all on function public.join_group(text, text) from public, anon;
grant execute on function public.join_group(text, text) to authenticated;

drop table private.wrong_codes;

commit;
