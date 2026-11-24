-- STEP 2 of 4. Read-only. EXPECT: only group A and group D listed. B and C must NOT appear.
select group_id, created_at, last_activity, now() - last_activity as inactive_for, member_count
from private.stale_groups()
where group_id in ('5041eeea-b327-4e92-b696-eab0b05ed26d','2e03e07c-e7a7-47d6-8353-57b2c799bc13','5d64b569-29ab-409f-b3b1-d2733eedad6f','2946ab24-1fd9-47df-9b36-6a2ed150e4b1');
