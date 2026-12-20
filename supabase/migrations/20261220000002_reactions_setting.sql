-- HOST SETTING: "Craving and Not tonight" on or off
--
-- NOT APPLIED YET. Run on the DEV project only until go-live is finished.
-- Run it after 20261220000001_craving_and_veto.sql.
--
-- What it does: adds one column to groups, `reactions_enabled`, so the host can switch the
-- Craving and Not tonight buttons off for the whole group. Default true (on), so every existing
-- group and an app version that doesn't know about it behave as before.
-- The host sets it the same way it already sets deck_items (column-level grant; the existing
-- "Host can update the group" policy decides who).
--
-- Run on: dev. Production only after the owner says go-live is done.
-- Undo:   supabase/rollback/undo_reactions_setting.sql

begin;

alter table public.groups
  add column reactions_enabled boolean not null default true;

grant update (reactions_enabled) on public.groups to authenticated;

commit;
