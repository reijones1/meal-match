-- Undoes 20261220000002_reactions_setting.sql: removes groups.reactions_enabled.
-- Run it only together with switching the app back to a version that doesn't use it.

begin;

alter table public.groups
  drop column if exists reactions_enabled;

commit;
