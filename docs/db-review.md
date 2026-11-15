# Meal Match: database rules review

Review date: 15 November 2026. Branch `review/db-rules` (from `design-lab`, commit `757d991`).

**Short version.** I attacked the dev database the way a stranger with the public key would.
**Nothing critical was found**: nobody outside a group could read its data or anyone's location,
change it, vote in it, or make themselves host. 75 attacks were refused. 17 things worked; the
ones that matter are that **anyone can fill the database with junk**, **room codes can be guessed
quickly**, **abandoned groups are never deleted**, and **a member can vote outside the rules**.
Four fix migrations are drafted. **None has been applied anywhere.**

## How this was done

- Read all three migrations, the rollback, `TEST_CHECKLIST.md`, `AUDIT.md` and the files in
  `src/lib/` and `src/core/hooks/` that talk to Supabase.
- Wrote [`scripts/db-attack.mjs`](../scripts/db-attack.mjs). It uses only the public URL and anon
  key from `.env.local` plus anonymous sign-ins: one not-signed-in visitor, a host, a member, and
  an outsider with a group of their own. Every "what came back" below is copied from its output.
- **Dev only.** The script refuses to run if `.env.local` points at the same project as the live
  site (it compares against the address in the live site's public JavaScript). Dev is `jrum…`,
  live is `xxae…`. I sent nothing to production.
- It cleans up after itself: its groups were deleted when their members left (confirmed, 0 rows
  left).

Run it again with:

```bash
DB_REVIEW_DEV=yes node scripts/db-attack.mjs
```

**What I ran:** the attack script (twice), `npm run lint` (3 warnings, all in files I didn't
touch), `npm run build` (succeeds), `E2E_DEV_DB=yes npm run test:e2e` (9 of 9 pass).
**What I did not run:** any of the new migrations. There is no Postgres on this machine to try
them on, so they are unrun SQL until you approve one and it goes onto dev. No push, no merge, no
change to an applied migration, no change to app code.

---

## Findings, ranked

### Critical

None.

### Medium

#### M1. Anyone can fill the database with junk

**What's wrong.** Signing in anonymously is all it takes to create a group, and inside your own
group almost nothing limits how much you store. The free plan's database is 500 MB; when it
fills, Supabase makes it read-only and the app stops for everyone.

**What the script got back:**

| Who | Attack | Result |
|---|---|---|
| Member | 300 made-up votes in one request | `ALLOWED: 300 rows stored` |
| Member | One vote with a 200,000-character name | `ALLOWED: stored` |
| Host | 200 `session_results` rows in one request | `ALLOWED: 200 rows stored` (and the host can't delete them) |
| Host | A 1 MB `restaurants` blob | `ALLOWED: stored` |
| Host | Radius -5, travel mode `TELEPORT`, 5,000 deck items, 100,000-character label | `ALLOWED` |
| One person | Create 5 more groups | `5 of 5 created; this person is now in 6 groups at once` |

Read from the code, not tested: `join_group` has no limit on how many people can be in one group.

**Reproduce:** section 5 ("junk"), 8 and 9 of the script.

**Fix:** [`20261115000001_data_limits.sql`](../supabase/migrations/20261115000001_data_limits.sql)
(size and value limits on every table, a cap of 200 results per group, and votes only for cards
on the deck, which caps votes at one per card per member) and
[`20261115000002_harden_create_and_join.sql`](../supabase/migrations/20261115000002_harden_create_and_join.sql)
(10 groups per person, 20 people per group).
Rollbacks: [`undo_data_limits.sql`](../supabase/rollback/undo_data_limits.sql),
[`undo_harden_create_and_join.sql`](../supabase/rollback/undo_harden_create_and_join.sql).

**What the migrations can't fix.** Someone can still make many anonymous identities, each with
its own 10 groups. Only dashboard settings slow that down: see "Needs your decision" 5.

#### M2. Room codes can be guessed quickly

**What's wrong.** A code is 5 characters from 31, so 28.6 million possibilities, and
`join_group` answers as fast as it's asked with no limit on wrong guesses.

**What the script got back:** 200 guesses, `200 answered "GROUP_NOT_FOUND", 0 blocked or rate
limited, in 0.9 s (about 231 guesses a second from one connection)`. At that speed, with 100
open groups, a guesser lands in *some* group in about 21 minutes. (The 200 guesses used
characters real codes never contain, so they could not hit a real group.)

**What a successful guess gives.** The guesser joins a lobby that hasn't started. They appear in
the member list, see names and later votes and the search centre, and can vote. They do **not**
see anyone's location unless the host leaves and they are next in line for host.

**Reproduce:** section 9 of the script.

**Fix:** `20261115000002_harden_create_and_join.sql` makes new codes 6 characters (887 million
possibilities, 31 times slower to guess: about 11 hours for the case above). The meal-match
design's join box already accepts 6 characters (`JoinGroupScreen.jsx:44`); I did not check the
other designs' join boxes.

**Needs your decision:** this slows guessing but doesn't stop it. See decision 2.

#### M3. Abandoned groups are never deleted

**What's wrong.** A group is deleted only when its last member leaves. If people just close the
tab and the leave request doesn't arrive, the group stays for ever with names, rounded
locations and votes. `AUDIT.md` raised this (Part 5, item 3) and the migrations don't address it.

**Evidence.** Indirect: an outsider who could see 0 rows of `swipes` was told by the database's
planner that the table holds about 515, and about 57 `member_locations` and 36 members (see L3).
Those are estimates, not counts, but dev has had only test rounds, so they are leftovers.

**Fix:** [`20261115000003_purge_stale_groups.sql`](../supabase/migrations/20261115000003_purge_stale_groups.sql):
an hourly job deletes groups older than 48 hours. Rollback:
[`undo_purge_stale_groups.sql`](../supabase/rollback/undo_purge_stale_groups.sql).
**This one deletes data on a schedule**, including `session_results`. See decision 3.

#### M4. A member can vote outside the rules

**What's wrong.** The database checks *who* is voting but not *what* or *when*.

| Attack | Result |
|---|---|
| Vote before the host starts the round | `ALLOWED: vote stored while the group is still in the lobby` |
| Vote for something not on the deck | `ALLOWED: stored a yes-vote for "Not On The Deck"` |

The host's browser counts whatever rows are there (`computeMajorityResult`). So a member can add
any text as a candidate, and if nobody else liked anything, that text wins outright ("the only
one liked" rule) and the host's browser searches Google for it.

Voting as someone else, voting twice on the same card, and changing a vote were all **refused**.

**Reproduce:** sections 3 and 5 of the script.

**Fix:** the `check_swipe` trigger in `20261115000001_data_limits.sql`: a vote is accepted only
while `round_started` is true and only for a name in that group's `deck_items`.

#### M5. A member can work out another member's location

**What's wrong.** Only the host can read `member_locations`, and that held. But the shared
search centre every member can read is the midpoint of everyone's location. In a two-person
group, a member who knows their own location can reverse the sum.

**What the script got back:** `guessed 51.508, -0.129; host's stored location is 51.508, -0.128;
69 m apart`. Separately, "Anchor to a person" makes one member's location the search centre for
everyone, by design.

Everything is rounded to about 100 m, so this is "which street", not "which door".

**Reproduce:** section 7 of the script (it does the same midpoint sum the host's browser does).

**Fix:** none drafted, because every fix changes how the feature behaves. See decision 1.

### Low

#### L1. Realtime tells outsiders that something happened (never what)

- **Not signed in:** received a notice for every insert, update and delete in the victim group,
  with the table name and time but **no row contents**:
  `{"table":"swipes","type":"INSERT","new":{},"old":{},"errors":["Error 401: Unauthorized"]}`.
- **Signed in, not in the group:** received no inserts or updates, but did receive deletes with
  the deleted row's id only: `{"old":{"id":"ae9c0a2e-…"}}`.

So a stranger can watch how busy the app is, live. The ids are random and unlock nothing. The
app's own delete listeners compare ids before acting, so a stranger's deletes can't disturb
another group (the bug in `AUDIT.md` Part 4 item 3 is fixed in `design-lab`).

**Fix:** no migration. This is how Supabase Realtime treats deletes and listeners without read
access; the rules can't change it. Recommended: accept. The alternative is moving the app to
private Broadcast channels, which is an app rewrite, not a database fix.

#### L2. Members can read each other's sign-in id

`group_members` returned `id, group_id, display_name, created_at, is_host, user_id` to a member,
including the other member's `user_id`. The app deliberately doesn't ask for it
(`groups.js:9`), but the API hands it over. It isn't a password and I found nothing it unlocks.

**Fix (optional):** [`20261115000004_hide_member_user_id.sql`](../supabase/migrations/20261115000004_hide_member_user_id.sql),
rollback [`undo_hide_member_user_id.sql`](../supabase/rollback/undo_hide_member_user_id.sql).
It needs hand-testing on dev and a small change to `mealMatchCheck()` and the attack script
first; the file says exactly what. See decision 6.

#### L3. Anyone signed in can estimate how many rows each table holds

Asking the API for a "planned" count returns the database's estimate for the whole table, not
the rows you may see: `rows this person can see: 0; planner estimate returned: 515` for
`swipes`. It reveals rough usage numbers, nothing else.

**Fix:** none available in SQL; it's a feature of Supabase's API layer. Recommended: accept.

#### L4. Names can contain invisible characters, and can copy another member's name

`create_group` accepted `Host` followed by a right-to-left override and a zero-width space. It
displays as plain "Host". Two members can also both be called "Host". Empty and 41-character
names were refused.

**Fix:** `20261115000002_harden_create_and_join.sql` strips invisible and control characters.
Duplicate names are left alone (two real people called Sam is normal).

#### L5. A started group's code can be told apart from a wrong code

`real code -> "GROUP_ALREADY_STARTED", wrong code -> "GROUP_NOT_FOUND"`. A guesser learns the
code is real, but can't join it. The comment in migration 02 says guessing reveals nothing,
which isn't quite true.

**Fix:** none drafted. Hiding it would remove the "This group already started" message that the
app shows and the e2e test checks. Recommended: accept.

#### L6. Email sign-in is switched on in dev

The public settings endpoint reports `sign-in methods switched on: anonymous_users, email; new
sign-ups disabled: false`. The app only uses anonymous sign-in. With email on, anyone can make
your project send confirmation emails to addresses of their choosing.

**Fix:** dashboard, not SQL: **Authentication > Sign In / Providers > Email > off**. I could not
see whether production has the same setting.

#### L7. Rounding covers the named coordinate fields only

Precise coordinates sent to `member_locations`, `groups.search_lat/lng` and the top level of
`search_center` were all rounded to 3 decimals. A host can still put a precise point in another
key of `search_center` or inside `restaurants` (`kept as sent: exact={"lat":51.5081234,…}`).
Only the host can write that row, and the only precise location a host has is their own, so
nothing leaks. No fix needed; noted so it isn't a surprise.

---

## Who can do what

R = read, I = insert, U = update, D = delete. "Tested" cells come from the script.

| Table | Not signed in | Signed in, not in group | Member | Host |
|---|---|---|---|---|
| `groups` | nothing (tested) | nothing (tested) | R own group | R, U settings columns only. Not `room_code`, `created_at`; no direct D (tested) |
| `group_members` | nothing (tested) | nothing; can't add self (tested) | R whole group incl. `user_id` (L2); D own row | R; D anyone in group (kick) |
| `member_locations` | nothing (tested) | nothing (tested) | R, I, U **own row only** (tested); no D | R all in group; I, U own row |
| `swipes` | nothing (tested) | nothing (tested) | R group; I as self only, once per name (tested); no U, no D | same, plus D any in group |
| `group_tallies` | nothing (tested) | nothing (tested) | R only (tested) | R, I, U, D for own group only (tested) |
| `session_results` | nothing (tested) | nothing (tested) | R only (tested) | R, I; no U, no D (tested) |
| `group_restaurant_results` | nothing (tested) | nothing (tested) | R only (tested) | R, I, U, D |
| `food_items` | R (public by design); no I, U, D (tested) | R | R | R |

| Function | Not signed in | Signed in | Notes |
|---|---|---|---|
| `public.create_group` | refused (tested) | allowed | Security definer, empty `search_path`, checks sign-in, makes caller host of a new group only |
| `public.join_group` | refused (tested) | allowed with a valid code | Security definer, empty `search_path`, never grants host |
| `private.is_group_member`, `is_group_host`, `owns_member` | not reachable (tested: `Invalid schema: private`) | not reachable through the API; used inside the rules | Security definer, empty `search_path`, only ever answer about the caller |
| `private.handle_member_removed` | not callable (trigger) | not callable | Security definer, empty `search_path`. Host handover tested: works |
| `private.round_*`, `clean_display_name` | not callable | not callable | Not security definer; empty `search_path` |

---

## Needs your decision

1. **Location inference (M5).** Options: (a) accept it, since it's about 100 m and only within a
   group you chose to join; (b) store the shared search centre more coarsely (2 decimals, about
   1 km), which shifts the restaurant search slightly; (c) hide the search centre from non-hosts,
   which removes their map centre and runner-up previews. I'd pick (a) and say so in the privacy
   notice.
2. **Room-code guessing (M2).** 6-character codes are in the drafted migration. A real stop
   (lock someone out after, say, 10 wrong codes) needs `join_group` to *return* "not found"
   instead of raising an error, because a raised error undoes the database's record of the wrong
   guess. That means a small change in `src/lib/groups.js`. Want it?
3. **Purge period (M3).** 48 hours, hourly. It also deletes `session_results`, which you were
   planning to export for statistics. Keep them (copy winners into a small anonymous table
   first) or let them go?
4. **Host powers.** The host can declare any winner (`ALLOWED: tally now says "Sushi"` with no
   such vote) and delete just one member's votes (`ALLOWED: 5 of the member's votes deleted`).
   The app already lets the host quick-pick any cuisine, so I've treated this as by design.
   Stopping it means the database counting the votes itself: a bigger change.
5. **Dashboard settings** (both projects): turn off Email sign-in (L6); check the anonymous
   sign-in rate limit under Authentication > Rate Limits; consider CAPTCHA on anonymous
   sign-ins. These are the only brake on someone creating thousands of identities.
6. **Hide `user_id` (L2).** Low value, some testing cost. Apply or skip?
7. **Limits chosen in the drafts:** 10 groups per person, 20 people per group, 200 results per
   group, radius 1 to 50 miles, 60 deck items. Say if any is wrong for how you use the app.
8. **Kicked members can rejoin** with the same code before the round starts. The checklist
   treats that as intended; confirm it is.
9. **Old anonymous users are never removed** from Supabase's user list. A one-line scheduled
   delete of anonymous users older than 30 days would do it; not drafted, say if you want it.

If you apply any of these, `TEST_CHECKLIST.md` section 1 step 3 needs the new files added.

---

## Checked and found safe

All tested against dev unless marked.

- **Not signed in:** every table refused except `food_items` (read only); both functions refused.
- **Reading another group:** an outsider got no rows from any table by group id, by listing, or
  through an embedded join.
- **Any member's location:** outsider none; member only their own; host only their own group's;
  a former host nothing after leaving.
- **Changing a group you're not in:** settings, votes, tally, results, restaurants, locations,
  member deletion, and adding yourself directly were all refused. A host of one group could not
  write to or re-point rows at another group.
- **Becoming host:** updating `is_host` and renaming directly are refused (`permission denied`).
  Handover on the host leaving goes to the longest-standing member, as designed.
- **Voting as someone else, twice, or changing a vote:** refused.
- **Members forging tally, results or restaurants:** refused.
- **Rounding:** 6-decimal input stored as 3 decimals in all three places, including an update of
  one column only. Impossible latitudes refused.
- **Deleting others' rows:** a member can't kick, clear swipes, or delete anything but their own
  membership. Nobody can delete or edit `session_results`.
- **Listing room codes:** an outsider sees only their own group. The host can't change the code
  or `created_at`.
- **Security-definer functions:** all six set an empty `search_path`, use fully qualified names,
  and check `auth.uid()`. The `private` and `auth` schemas are not reachable through the API.
  The API description (which would list tables and functions) is refused with 401.
- **Realtime row contents:** an outsider and a not-signed-in listener received no row contents.
  `member_locations` and `session_results` are not broadcast. (Notices: see L1.)
- **Room-code randomness** (read, not tested): uses `gen_random_bytes`. `byte % 31` makes the
  first 8 letters very slightly more likely; not exploitable in practice.
- **Rendering host-written data** (read, not tested): restaurant links are built from the place
  id and name by `mapsUrl.js`, not taken from the stored row, so a host can't plant a link.

## Could not check from here

- **Production, entirely.** Whether migrations 02 and 03 have been run there, whether anonymous
  sign-in is on, which sign-in methods are enabled, and whether its rules match these files. Per
  the checklist, until 03 runs production is still public.
- **Whether dev's rules are exactly the migration files.** The anon key can't list policies or
  grants. Everything I tried behaved as the files say, but something added by hand in the
  dashboard that I didn't think to probe would not show up. To be sure, run `AUDIT.md` Part 3's
  queries 1 to 3 in the dev SQL editor.
- **Dashboard settings:** auth rate limits, CAPTCHA, token lifetime, which schemas the API
  exposes (dev refused `private` and `auth`), maximum rows per request, scheduled jobs, backups.
- **The four new migrations.** Unrun. `20261115000004` in particular relies on the access rules
  still being able to use a column the caller can't read; I believe that works but haven't seen it.
- **Realtime "replica identity".** If a table were set to send full old rows, delete events
  might carry more than an id. Dev sent ids only.
- **Many identities at scale.** I used three sign-ins. I did not test how many anonymous
  identities one address can create, or flooding a lobby with them.
- **`undo_lockdown.sql`** was read, not run. Note it gives the signed-in role every permission
  on every table again, as it says.
- **Google key restrictions and costs:** out of scope here; see `AUDIT.md` Part 5.
