# Dishagree

A group food-decision app. Friends join a group, swipe on cuisines, and the group gets a winning cuisine plus nearby restaurants. Solo mode exists too. Live at www.dishagree.com (the old address, meal-match-reijones1.vercel.app, still works).

The app was called Meal Match until December 2026. The old name survives on purpose where nobody sees it: the `meal-match` design id and folder, and the `mealmatch-*` keys saved in people's browsers. Don't rename those keys: people would lose their settings and their place in a round.

Owner: Rei (not a professional developer). Explain what you changed and why in plain words, and say what you ran and what you didn't.

## Stack

React 19 + Vite 8, plain JS (no TypeScript), Supabase (Postgres, Realtime, anonymous auth), Google Maps / Places (New) / Distance Matrix, Vercel. **The only server code is one Supabase Edge Function**, `supabase/functions/describe-place`, which keeps the Gemini key private. Every other API call comes from the browser, so anything in `VITE_*` is public.

Commands: `npm run dev` (port 5173), `npm run build`, `npm run lint` (oxlint), `npm run test:unit`, `npm run test:e2e`, `npm run capture-help`.

## Hard rules

1. **Two Supabase projects: dev and production.** `.env.local` must point at **dev** while working. Never run tests, scripts or experiments against production. Don't print or commit keys; `.env*` is gitignored.
2. **One branch per change.** Build and test it on dev first. `main` is what Vercel deploys.
3. **Never merge to `main`, push, deploy, or run SQL on production without asking Rei first.** Say exactly what will happen and what the undo is.
4. **Database changes only as new files in `supabase/migrations/`**, named `YYYYMMDDHHMMSS_what.sql`, each with a matching undo in `supabase/rollback/` when it's destructive. Never edit an applied migration. Never run `supabase/legacy/` files; they're history and some reopen public access.
5. **Finish going live before adding or removing features.** The secure-access and lockdown migrations and the checklist in `supabase/TEST_CHECKLIST.md` come first. Don't start new features on top of an unfinished rollout.
6. **Don't remove or change features** unless asked. Switched-off features live in `src/lib/features.js` (`DISHES_ENABLED`, `DELIVERY_ENABLED`); leave them as they are.
7. **Run `npm run lint` and `npm run build` before saying something is done.** For anything touching the group flow, run `npm run test:e2e` too (see Testing).

## Architecture

```
src/core/        app behaviour (hooks, containers, Router, shared components).
src/designs/<id> visual designs: tokens.css, styles.css, screens/. Screens are presentational:
                 they get props and never call Supabase or Google.
src/lab/         design switcher (dev only: Shift+D, ?design=<id>).
src/lib/         Supabase and Google API wrappers (groups, swipes, places ...) and the pure rules
                 for voting, tiebreaks and decks (voteRules, tiebreak, deck, moodDeck)
src/data/        cuisines.js (37 cuisines) and moods.js (6 moods)
supabase/        migrations/, rollback/, functions/ (pasted into Supabase by hand), TEST_CHECKLIST.md
```

- **Visual-only work** (new look, fonts, colours, layout) touches `src/designs/<id>/` only. Don't change `src/core/` or `src/lib/`, and don't change Supabase. If a design needs data it doesn't get, say so instead of reaching into logic.
- Design tokens are CSS custom properties in each design's `tokens.css`. Use tokens, not hard-coded colours.
- `src/designs/README.md` explains how to add a design.
- Default design is `delivery-painted`, shown as Dishagree v3 (`DEFAULT_DESIGN_ID`). The e2e tests still use `meal-match` (v1.1) wording and pass it explicitly. `capture-help` takes the How it works pictures from `delivery-painted`, with a pretend Google (`scripts/pretend-google.mjs`), so it costs nothing.

## Group flow (what the tests protect)

Home → Start a group / Join → **Lobby** (room code, host starts) → **Swipe** in two steps (six moods, then a deck of cuisines from the moods the group liked, 10 by default; everyone gets the same cards, shuffled per person) → **Results**:

- Strict most-liked cuisine wins: "X it is." If the host switches on Craving and Not tonight (off by default), a Craving counts as 1½ yeses and a Not tonight rules the cuisine out, unless that would leave nothing.
- Nobody liked anything: "Nothing got a yes."
- Tie: **"It's a draw."** → everyone votes between the tied cuisines (up to 4, shown with nearby restaurants), or the host taps **Skip and decide now**.
- Still tied after the vote, or skipped: **"It's a tie."** → host picks one, or **Just pick for us** (random among the tied).
- Then restaurants near the host (their app runs the search). The best three go to a vote: only a count is shown, never who voted for what, and every phone ends on the same place ("Basil & Lime it is."). A tie goes to the one higher on the list, and the host can **Decide now**. The host can switch the three between **Best** (rating and travel time) and **Cheapest**, which reorders the saved list and starts the vote again, with no new Google search. **See all places** is the whole list: the ten best, plus the three cheapest if they aren't among them. Under each of the three are three lines from Gemini: every phone asks for its own, and they're never shared or saved (Google's terms).
- Only the host can change the search area, which starts that vote again; in v3 the distance choice is inside **Adjust search area**.

**Solo** is the same round for one person, with nothing sent to the database: moods, then cuisines. Liked several: **"You liked 3."** → pick one, or **Just pick for me**. Then the first three places (Best, Cheapest or Closest), pick one, directions or **Send to a friend**. No Craving or Not tonight, and no lines from Gemini, which the database only allows for a group's vote.

Rules the code relies on: joining after swiping starts is refused; each person's latest swipe is held on their phone until the next one so it can be undone (the last card is saved at once), and the database never changes a saved vote; the host's actions broadcast to everyone through Supabase Realtime (`group_tallies`, `groups`); the restaurant vote is run by the database (`place_vote` migration), not the host's phone; each browser context is a separate anonymous identity (two tabs in one browser are one person).

## Testing

`tests/e2e/` has Playwright tests that play real rounds with two or three simulated people (separate browser contexts, fixed London location). They use the real Supabase project in `.env.local`, so they create real rows.

```
# 1. .env.local points at DEV. Anonymous sign-ins on, migrations applied (see TEST_CHECKLIST.md).
npm run dev                          # terminal 1
E2E_DEV_DB=yes npm run test:e2e      # terminal 2
```

- `E2E_DEV_DB=yes` is a deliberate confirmation that you're on dev; the tests refuse to run without it.
- Optional: `E2E_BASE_URL` (default `http://localhost:5173`), `E2E_DESIGN` (default `meal-match`). Selectors use the `meal-match` design's wording; another design with different labels needs its own run.
- `solo.test.mjs` plays solo mode in the live design with a pretend Google, so it costs nothing and creates no rows.
- Not covered yet: kicking someone, changing the distance, anchoring to a member, the restaurant list itself (the tests block Google, which costs money per session). `supabase/TEST_CHECKLIST.md` is the manual list for those.
- If a test fails, don't loosen the assertion to make it pass; work out whether the app or the test is wrong, and tell Rei which.

## Costs and privacy

Google Places and Distance Matrix are billed per call and are called from the browser, so avoid loops or extra calls. Gemini is billed too; the database allows 30 questions a day each and 150 in all. `AUDIT.md` (local, gitignored) records the findings on exposed data, retention and cost; check it before changing what gets stored or sent. Don't add analytics, tracking, ads or affiliate parameters without asking.

## Style

British English in user-facing text. Short, plain, friendly copy. Keep changes small.
