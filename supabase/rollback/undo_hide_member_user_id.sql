-- Undoes 20261115000004_hide_member_user_id.sql: members can read every column of their
-- group's member rows again, as the lockdown migration set it. It changes and deletes no data.

begin;

revoke select (id, group_id, display_name, is_host, created_at) on public.group_members from authenticated;
grant select on public.group_members to authenticated;

commit;
