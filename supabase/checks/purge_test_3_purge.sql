-- STEP 3 of 4. THIS DELETES. Runs the purge by hand. It deletes every stale group on DEV, not only A and D
-- (the dry run you looked at earlier shows what those are). Returns how many groups it deleted.
select private.purge_stale_groups() as groups_deleted;
