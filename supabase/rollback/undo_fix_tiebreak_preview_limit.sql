-- Undoes 20261126000004_fix_tiebreak_preview_limit.sql: puts back the original limit function, which
-- also refuses a retry of a preview that already exists once 4 are saved. Changes no data.

begin;

create or replace function private.limit_tiebreak_previews()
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

commit;
