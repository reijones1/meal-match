-- HIDE MEMBER USER IDS  (db-review finding L2)   OPTIONAL: see the decision in docs/db-review.md
--
-- NOT APPLIED YET. Written during the database review of 15 November 2026 and not run anywhere.
--
-- What it does: members can still read their group's member list, but no longer the user_id
-- column (each person's anonymous sign-in id). The app never asks for that column.
--
-- TEST ON DEV BEFORE TRUSTING IT. Two things to check by hand, because they rely on the
-- database using user_id internally while hiding it from the caller:
--   1. Leave group, Kick, and closing the tab still remove the member.
--   2. The lobby still updates live when someone joins or leaves.
-- Two dev-only tools read user_id and need a small change first, or they will report
-- "refused" for group_members:
--   * mealMatchCheck() in src/lib/devChecks.js (uses select('*') and filters on user_id)
--   * scripts/db-attack.mjs (cleans up with .eq('user_id', ...))
--
-- Run on: the dev project, then production AFTER 20261106000003_lockdown.sql.
-- Undo:   supabase/rollback/undo_hide_member_user_id.sql

begin;

revoke select on public.group_members from authenticated;
grant select (id, group_id, display_name, is_host, created_at) on public.group_members to authenticated;

commit;
