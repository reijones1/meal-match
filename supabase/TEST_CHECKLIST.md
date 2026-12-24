# Testing and go-live

Do the dev steps first. Don't touch production until every test passes.

## 1. Set up the dev project

1. Check `.env.local` points at the **dev** project, then restart `npm run dev`.
2. In the dev project, turn on anonymous sign-ins: **Authentication** > **Sign In / Providers** >
   **Allow anonymous sign-ins** > **Save**.
3. In **SQL Editor**, click **New query**, paste a whole file, and click **Run**. Do this for each
   file below, in order, and check it succeeds before moving on:
   1. `migrations/20261106000001_baseline.sql`
   2. `migrations/20261106000002_add_secure_access.sql`
   3. `migrations/20261106000003_lockdown.sql`
   4. `migrations/20261115000001_data_limits.sql` (size and value limits; votes only for cards on
      the deck during a round; at most 200 results per group). Undo: `rollback/undo_data_limits.sql`.
      Applied and tested on dev only so far.
   5. `migrations/20261115000002_harden_create_and_join.sql` (6-character room codes, at most 10
      groups per person in 24 hours and 20 people per group, invisible characters removed from names).
      Undo: `rollback/undo_harden_create_and_join.sql`. Applied and tested on dev only so far.
   6. `migrations/20261115000003_purge_stale_groups.sql` (needs pg_cron: **Database** > **Extensions**).
      Deletes groups with no activity for 48 hours, with everything in them, once an hour. **Deletes
      data.** Before running, look at what it would delete with `checks/stale_groups_dry_run.sql`
      (read-only). Undo: `rollback/undo_purge_stale_groups.sql` (stops it; deleted rows stay deleted).
   7. `migrations/20261116000001_fix_stale_groups_future_dates.sql` (fixes migration 3 ignoring groups
      with a start date in the future). Run it straight after 6. Undo:
      `rollback/undo_fix_stale_groups_future_dates.sql`.
4. Use a **normal window (A)** and a **private window (B)**. Allow location in both.

**Each person needs a separate identity.** Two tabs in one window count as one person. In Chrome,
*all* private windows share one identity too, so a second private window is still person B. For a
third person (C), use a different browser such as Safari or Firefox, or a Chrome **Guest** profile
(click your profile picture at the top right of Chrome, then **Guest**).

**Don't close a window mid-test.** That removes that person from the group 15 to 25 seconds later.
Refreshing is fine once `20261222000001_refresh_and_return.sql` is applied; before that, a refresh
removes them too. If nobody is left, the group is deleted.

## 2. App tests

**Create and join**
- [ ] A: Create a group with a name. The lobby shows a room code, and A is marked "(host)".
- [ ] B: Join with a wrong code. It says no group was found.
- [ ] B: Join with the right code. Each window shows both names straight away.
- [ ] C (a different browser or Guest profile): After A starts swiping, joining is refused with
      "This group already started".
- [ ] C: After the round, the **host** clicks Play again. C can now join. If only a non-host clicks
      Play again, the group stays closed until the host does too.

**Invite link** (no database change, no Google. The automatic tests can't open a phone's share menu, which
also needs an https address, so do the phone checks on the live site.)
- [ ] A, on a phone: tap "Invite friends" in the lobby. The share menu opens with a short message and a
      link. Send it to B in a chat, then come back: A is still in the lobby, and still the host.
- [ ] B taps the link in the chat. Join opens with the code filled in. B types a name, and both see B in
      the lobby.
- [ ] A opens the share menu and closes it without sending: nothing changes.
- [ ] On a computer, "Invite friends" says "Link copied", and pasting gives the link.
- [ ] Open a link in the middle of a round: "They've already started a round." Once the host taps Play
      again, the Join group button on that same screen works.
- [ ] Open a link from more than 24 hours ago: "This invite doesn't work any more."
- [ ] A opens their own link in the same browser: A comes back as themselves, not as a second person.

**Lobby map** (needs `20261126000001_lobby_member_locations.sql` applied on dev; allow location in both windows)
- [ ] A and B both see a map in the lobby with a pin for each person. B sees
      A's pin too, not just their own.
- [ ] Both see "Everyone in this group can see roughly where you are."
- [ ] Pins are approximate for B (a kilometre or so out is expected) and closer for A (the host).
      In DevTools > Network, the `get_group_member_locations` reply for B has 2 decimals at most;
      A's has 3.
- [ ] C joins with location blocked (site settings, or "Don't allow"). Within about 15 seconds
      everyone's list shows "Location off" next to C, and nobody else gets that label.
- [ ] Network tab, filter `maps/api/js`: one request per window for the lobby visit, no more.
      No Places or Distance Matrix requests while in the lobby.
- [ ] Block the Google Maps script (or turn off Wi-Fi's access to it): the lobby shows "The map
      couldn't load" and still works.
- [ ] A starts swiping and finishes: the lobby map doesn't reappear mid-round.

**Two steps: moods, then cuisines** (needs `20261126000002_mood_deck.sql` applied on dev)
- [ ] A: Start swiping. A and B both see "Step 1 of 2" and six mood cards (Light & fresh, Warm &
      comforting, Spicy & bold, Noodles & rice, Grill & smoke, Something different), in different orders.
- [ ] Both finish. Both see "Choosing what's on the menu…", then "Step 2 of 2" and the line
      "You're all in the mood for: ..." naming the moods most of you said yes to (at most 3).
- [ ] Step 2's cards are all cuisines from those moods, and no more than the deck size in settings
      (the gear, with "Cuisine cards in step 2"). The default is 10.
- [ ] Everyone says no to every mood: step 2 says "Nobody picked a mood" and has a bit of everything.
- [ ] Only one person likes moods (a 3-person group): you still get a step 2.
- [ ] Moods liked in step 1 don't count towards the result: pass every cuisine in step 2 and the
      result is "Nothing got a yes."
- [ ] A closes the app between steps (after everyone finishes step 1): within about 25 seconds B becomes
      host and step 2 starts.
- [ ] A is the host and refreshes during step 1: A comes back to the same card, is still the host, and
      step 2 still starts for everyone.

**Restaurant head-to-head after a draw** (needs `20261126000003_restaurant_tiebreak.sql` applied on dev; uses Google)
- [ ] A and B like different cuisines in step 2: both see "It's a draw." with one card per tied cuisine and
      "0 of 2 have voted". There is no "Start a rematch round".
- [ ] Each card has a summary line like "6 open nearby · £–££ · closest 8 min walk", a small map with
      where the host is, and 3 restaurants with name, rating, price (£), travel time and whether it's open.
- [ ] Maps load as each card scrolls into view (Network tab: `maps/api/js` once per window, not per card).
- [ ] Tap a card's map: the full map and list open, and close again.
- [ ] A votes: A sees "You voted for X. 1 of 2 have voted." and B sees "1 of 2 have voted". Nobody sees totals
      or who voted for what. A's other buttons are disabled.
- [ ] Only the host has "Skip and decide now".
- [ ] A and B vote for the same cuisine: both see "{cuisine} it is." and its restaurants.
      In the Network tab there is no second Places search for the winner (it reuses the preview's search).
- [ ] A and B vote for different cuisines: "It's a tie." with the host's pick and "Just pick for us".
- [ ] Three people, two vote the same: it wins without waiting for a tie screen.
- [ ] A voter closes their window before voting: the others' vote still finishes, within about 25 seconds.
- [ ] Five or more cuisines tied (everyone likes the same five cards): 4 cards, with "5 cuisines tied.
      Showing 4, picked at random." on every window, and the same 4 for everyone.
- [ ] Google blocked (DevTools > block `places.googleapis.com`): cards say "Couldn't load restaurants for this one.
      You can still vote." and voting still works.
- [ ] Cloud Console > Billing: the draw made at most 1 Places search per tied cuisine, and Distance
      Matrix elements = 3 restaurants x people per cuisine.

**Craving and Not tonight, and deck settings** (needs `20261220000001_craving_and_veto.sql` applied on dev; no Google needed)
- [ ] Start a round without touching the settings: nobody sees "Craving" or "Not tonight", and step 2's
      footer just says "Most yeses wins."
- [ ] Settings (gear, host only) has "Craving and Not tonight" On/Off, and it starts on Off (needs
      `20261220000002_reactions_setting.sql`). **Switch it On for the next checks.** It goes back to Off for each new round.
- [ ] Step 1 (moods) has only the tick and cross. Step 2 (cuisines) also has "Craving" and "Not tonight" under them.
- [ ] A taps Craving on Thai, B says Yes to Japanese: Thai wins ("Thai it is.") instead of a draw.
- [ ] After one Craving, the Craving button says "Craving used" and is greyed out (one per person per round). A Craving is worth 1½ yeses: it beats one yes, loses to two.
- [ ] The cuisine with the most yeses wins even if it isn't more than half the group; only an exact tie is a draw.
- [ ] The winner's screen lists the other cuisines that got yeses under "Also in the running", best first.
- [ ] A and B say Yes to Thai, C taps Not tonight on Thai, B says Yes to Japanese: Japanese wins.
- [ ] Every cuisine anyone liked got a Not tonight: a winner is still picked (the one with the fewest vetoes, then most yeses).
- [ ] A Craving also counts as "said yes" in the "N others said yes" tease on that card for the others.
- [ ] Settings (gear, host only) shows Moods and Cuisines. Switch off "Spicy & bold" and start: step 1 has five moods.
- [ ] You can't switch off so many that fewer than 3 moods (or 5 cuisines) remain: the last ones are greyed out.
- [ ] Switch off three cuisines (open "Choose cuisines"), then play a full round a couple of times: none of them ever appears in step 2.
- [ ] Switch everything back on ("Switch all cuisines on"): the round is the same as before.
- [ ] Solo mode's settings have Moods and Cuisines too, but no Craving and Not tonight.

**Only cuisines with places nearby** (uses Google; needs the Places API (New) quota available)
- [ ] Both windows allow location. In DevTools > Network, filter `searchText`: the host's window sends about 32
      requests shortly after the lobby opens (nobody else sends any). Each asks only for `places.id`.
- [ ] Cloud Console > Billing > Reports, group by SKU: those requests count as Text Search Essentials (IDs Only), not Pro.
- [ ] Step 2 shows "Only cuisines with good options near you." and every cuisine on it has at least 3
      restaurants open now within 5 miles of the host (spot-check two in Google Maps).
- [ ] A host in a place with few restaurants (move the test location, or pick a quiet spot) hides moods
      with fewer than 2 cuisines nearby but always keeps at least 3.
- [ ] Block `places.googleapis.com` in DevTools: the round still works, with no filter and no
      "good options near you" line.
- [ ] Solo mode: it asks for your location on the first screen, and the deck leaves out cuisines with few places nearby.
- [ ] Georgian, Nepalese, Nigerian, Sichuan and Poke only appear in a deck when real places of that kind are open nearby.

**Swiping and results**
- [ ] A: Start swiping. B moves to the deck too.
- [ ] Both finish swiping. Both move to results and see the same winner and restaurants.
- [ ] Tap **See all 10 places** in both windows for the next checks (once the restaurant vote is on the
      database, the list is behind that).
- [ ] A sees the radius, travel mode, Show more and Adjust search area controls.
- [ ] B sees none of those controls, and sees the radius and travel mode as text.
- [ ] A: Change the radius, then the travel mode. B's list updates, and neither window goes back to
      the swipe screen.
- [ ] A likes exactly one item and B likes nothing: that item wins straight away, with no draw.
- [ ] A and B each like a different item: it's a draw, and both windows show the head-to-head (see below).
- [ ] Click Yes and No as fast as you can. Each click moves on at most one card, and the card never
      gets stuck.
- [ ] After the host picks, B taps a runner-up under "also in the running" and sees restaurants with a single travel time.
- [ ] Both click Play again. A clicks Start swiping, and B moves to the deck. B must not move to the
      deck before that.

**The vote on a restaurant** (needs `20261223000002_place_vote.sql` and then
`20261223000003_place_vote_just_look.sql` applied on dev. Undo of both: `rollback/undo_place_vote.sql`. The automatic tests use made-up places, so these are for real ones. Uses Google.)
- [ ] `DB_REVIEW_DEV=yes node scripts/db-attack.mjs`: section 9e has no line that says `FOUND`.
- [ ] After "Thai it is." both windows show the same three places, with pins 1 to 3 on a small map. They are
      the first three on the whole list (**See all 10 places**).
- [ ] A votes. A sees "You voted for X. 1 of 2 have voted.", and B sees only "1 of 2 have voted". B votes for
      the same place: both see "X it is." with its photo, address and directions.
- [ ] A and B vote for different places: both get the one higher on the list, and "It was a tie".
- [ ] A (the host) taps **Decide now** before B has voted: both get A's place.
- [ ] After an answer, A changes the search area: both get new places to vote on, starting from 0.
- [ ] On a phone, **Send to the chat** opens the share menu. What arrives is the name and a link, and the link
      opens that place in Google Maps.
- [ ] A votes and locks their phone. B votes. A unlocks it: A is on the answer within a few seconds.
- [ ] Cloud Console > Billing: a round costs the same as before the vote (one Places search and its travel
      times, and one map per person).

**Best / Cheapest** (no database change. The automatic tests use made-up prices, so this is for real ones.)
- [ ] During the vote the host taps **Cheapest**: both phones show three places with the lowest prices, and "Here are some new places". The other phone says "The cheapest nearby."
- [ ] **Best** brings back the first three. The browser's network tab shows no new Google search for either tap.

**Wrong join codes** (needs `20261223000005_wrong_codes_limit.sql` on dev. Undo: `rollback/undo_wrong_codes_limit.sql`)

- [ ] In B, type a wrong code 10 times. Each time: "No group found with that code."
- [ ] An 11th time, and then with A's real code: "That's a lot of wrong codes. Wait an hour, then try again."
- [ ] C, who hasn't got any wrong, can still join A's group.
- [ ] To let B in again straight away, run on **dev**: `delete from private.wrong_codes;`

**What each place is like** (needs `20261223000004_place_descriptions.sql`, the `describe-place` function and the secret `GEMINI_API_KEY` on dev. Undo: `rollback/undo_place_descriptions.sql`, and delete the function. Uses Gemini.)
- [ ] When the vote opens, three short lines (what it is, popular dishes, the mood) appear under each place without a tap, then "From Google Maps", which opens to show links to the right restaurant, and the right branch of a chain. The vote buttons don't move when they arrive.
- [ ] Going to **See all 10 places** and back doesn't fetch them again.
- [ ] After 30 in one day for one person, the vote shows without descriptions.


**Use another member's location**
- [ ] A: Open **Adjust search area** > **Anchor to a person**. B is listed.
- [ ] A: Click **Use** next to B. The panel closes. Reopen it: B's button says **In use**.
- [ ] Both windows show "Searching from B's location", and restaurants update around B's position.
- [ ] B leaves the group. A's label disappears, and the search area goes back to the default on the
      next search.

**Leaving and removing**
- [ ] B: Leave the lobby. B disappears from A's list.
- [ ] B rejoins. A clicks Kick. B sees "You've been removed from this group".
- [ ] B rejoins. A (host) clicks Leave group. B sees "you're now the host", the "(host)" label, and
      the Start swiping button.
- [ ] B leaves too. In **Table Editor**, the group is gone, along with its members and swipes.
- [ ] Mid-round, close one window. The other window waits at most about 25 seconds, then finishes the
      round. (Now and then the closing window can't say it's going. Then it takes about 25 seconds, and the
      other window gets a "Carry on without" button instead.)
- [ ] A: During a round, open a second tab, join with the same code, then close that tab. The first
      tab carries on as if nothing happened.

**Refreshing, bad signal and locked phones** (needs `20261222000001_refresh_and_return.sql` applied on
dev. Undo: `rollback/undo_refresh_and_return.sql`. Do these on real phones: the automatic tests can't
lock a phone.)
- [ ] `DB_REVIEW_DEV=yes node scripts/db-attack.mjs`: section 9c has no line that says `FOUND`.
- [ ] B refreshes in the lobby, in the middle of swiping, while waiting for the others, and on the
      results. Each time B comes straight back to the same place (while swiping, to the same card), and
      A never sees B leave.
- [ ] B closes their tab in the middle of swiping: A stops waiting for B within about 25 seconds.
- [ ] B locks their phone in the lobby, A starts swiping, B unlocks it: B's cards appear within a few seconds.
- [ ] B finishes swiping and locks their phone. A finishes. B unlocks it: B is on the next step or the results.
- [ ] B turns on flight mode in the middle of swiping and finishes the cards. B sees "Your last votes
      are still saving". B turns it off: the votes save by themselves and everyone moves on.
- [ ] B turns on flight mode, finishes the cards, then refreshes (the page can't load). B turns flight mode
      off and refreshes again: B is back in the round, at the first card whose vote hadn't been saved.
- [ ] B finishes step 2 first, then turns on flight mode. A finishes, sees the winner, clicks Play again,
      then Start swiping. B turns it off: B is on step 1 of the new round within about 15 seconds.
- [ ] A (the host) turns on flight mode just before the last person finishes step 1. A sees "Couldn't pick
      the cuisines" and Try again. A turns it off: step 2 starts, by itself or with Try again.
- [ ] Leave the group with the button, then refresh: you stay on the home page.

**A phone that goes quiet** (needs `20261222000002_carry_on_without.sql` and
`20261223000001_quiet_after_20_seconds.sql` applied on dev. Undo: `rollback/undo_quiet_after_20_seconds.sql`,
then `rollback/undo_carry_on_without.sql`. Do these on real phones, with A as the host. On a computer, a tab
that isn't in front, or a window completely covered by another, counts as a locked phone.)
- [ ] `DB_REVIEW_DEV=yes node scripts/db-attack.mjs`: section 9d has no line that says `FOUND`.
- [ ] B turns their phone off (or on to flight mode, then closes the browser) in the middle of swiping. A
      finishes. About 20 seconds after B went, A sees "B's phone has gone quiet." and "Carry on without B".
      Not before. A taps it, and the round goes on.
- [ ] B locks their phone in the middle of swiping until A sees that button. A does nothing. B unlocks it:
      the button goes within a few seconds, and B carries on from the same card.
- [ ] The same, but A taps the button while B's phone is locked. B unlocks it: "You're no longer in this
      group." After the round, A clicks Play again, and B can join with the same code.
- [ ] A finishes step 1 and locks their phone. B finishes. "Choosing what's on the menu…" lasts up to about
      a minute, then B sees "You're now the host." and step 2 starts. A unlocks their phone: "Your phone
      went quiet, so someone else is the host now.", and A is on step 2 with B. (Some Android phones keep the app
      going for a while when locked. Then A's phone starts step 2 itself and stays host, which is fine.)
- [ ] The same, but A unlocks their phone as soon as B has finished. Step 2 starts, and A is still the host.

**Solo**
- [ ] Play solo: six moods, then 10 cuisines from the moods you liked. No group rows are created.
- [ ] Like several cuisines: "You liked 3." and Just pick for me. Like one: straight to its restaurants.
- [ ] The best three places come first. Cheapest and Closest change which three. See all places shows the whole list.
- [ ] Pick a place: "(Its name) it is.", directions, and Send to a friend. Pick somewhere else goes back.
- [ ] On a phone, open Directions, come back, and refresh the page: you're still on your cuisine, not the home page.
- [ ] Block `maps.googleapis.com` in DevTools before the restaurants load: a message and Try again. Unblock it: Try again works.

## 3. Coordinates are rounded

In the dev **SQL Editor**, after a round:

```sql
select lat, lng from public.member_locations;
select search_center from public.group_restaurant_results;
select search_lat, search_lng from public.groups where search_lat is not null;
```

- [ ] No value has more than 3 decimal places.
- [ ] The lobby map's function can't be tried in the SQL Editor (it isn't signed in as a member),
      so its rounding is checked in section 4 and in the Network tab instead.

## 4. Outsider check

This uses a check built into the app, so you don't paste any keys or code. It only exists while
running `npm run dev`, never on the live site.

In each window below, open DevTools (**Cmd + Option + I**), click **Console**, type this and press
**Enter**:

```js
await mealMatchCheck()
```

It prints two tables: what this window can **read**, and what it can **change**.

- [ ] **Not signed in** (a fresh browser or Guest profile that hasn't created or joined anything):
      every table says `refused`, except `food_items`, which shows rows. **Lobby locations** says
      `ok` (refused or 0 points).
- [ ] **Outsider, signed in** (in that same window, create a separate group, then run it again):
      `groups` lists only that window's own room code. A and B's room code doesn't appear.
      **Lobby locations** shows only that window's own group, and `ok` for the group it isn't in.
      Also run `DB_REVIEW_DEV=yes node scripts/db-attack.mjs`: every lobby-map line says `ok`.
- [ ] **Host** (run it in A): **Lobby locations** shows 3 decimals at most, `ok`.
- [ ] **Member, not host** (run it in B during a round):
      - `member_locations` shows 1 row, "1 of them mine", so A's exact location isn't readable.
      - **Lobby locations** says `ok` for B's group (2 decimals at most), and `ok` for
        "a group I am not in" (0 points).
      - `group_members` says "location columns: none".
      - **Make myself host** says `refused`.
      - **Change settings** says `refused` for the group.

Anything marked **(bad)** is a failure, so tell me straight away.

## 5. Go live on production

1. **Export `session_results`:** in the production **Table Editor**, open the table and export to
   CSV. Do this **before** step 3.
2. Turn on anonymous sign-ins on production (same steps as dev).
3. Run `20261106000002_add_secure_access.sql` on production. **Don't run the baseline.** The live app
   keeps working.
4. Merge this work to `main` so Vercel deploys it. Test create, join and results on the live site.
5. At a quiet time, run `20261106000003_lockdown.sql` on production. **This permanently deletes old
   data.**
6. Repeat section 2 on the live site. `mealMatchCheck()` doesn't exist there, so for section 4 ask
   Claude to run the signed-out outsider check against production instead.

**If something breaks after step 5:** run `rollback/undo_lockdown.sql` on production to get the app
working, then fix the problem and lock down again. It makes the database public again and doesn't
bring back deleted data.

## Checking and switching off the hourly clean-up

Run these in the **SQL Editor** of the project (dev or production).

- **Is it scheduled?** `select jobname, schedule, active from cron.job where jobname = 'purge-stale-groups';`
  should show one row, `active` true, schedule `17 * * * *`.
- **Is it running?** `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;`
  Each hourly run should say `succeeded`.
- **What would it delete right now?** `select * from private.stale_groups();` (read-only).
- **Switch it off** (keeps the job, stops it running): `update cron.job set active = false where jobname = 'purge-stale-groups';`
  Switch back on with `active = true`. To remove it completely, run `rollback/undo_purge_stale_groups.sql`.

