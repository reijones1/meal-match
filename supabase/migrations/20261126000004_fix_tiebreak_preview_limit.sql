-- FIX: the 4-previews-per-group limit must not refuse a preview that already exists
--
-- NOT APPLIED YET. Run on the DEV project only until go-live is finished.
--
-- What was wrong (found by the e2e tests): the limit trigger from
-- 20261126000003_restaurant_tiebreak.sql counted rows before every INSERT, including an upsert
-- that was only going to replace a preview already there. With 4 previews saved, a retry of one
-- of them was refused with TOO_MANY_PREVIEWS.
--
-- What it does: replaces that one function so the limit only counts a genuinely new cuisine.
-- Nothing else changes. Run it after 20261126000003.
--
-- Run on: dev. Production only after the owner says go-live is done.
-- Undo:   supabase/rollback/undo_fix_tiebreak_preview_limit.sql

begin;

create or replace function private.limit_tiebreak_previews()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Replacing a preview that's already there (a retry) doesn't add one.
  if exists (
    select 1 from public.tiebreak_previews p
    where p.group_id = new.group_id and p.cuisine_name = new.cuisine_name
  ) then
    return new;
  end if;

  if (select count(*) from public.tiebreak_previews p where p.group_id = new.group_id) >= 4 then
    raise exception 'TOO_MANY_PREVIEWS' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

commit;
