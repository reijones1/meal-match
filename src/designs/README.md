# Design lab

This branch (`design-lab`) is for trying designs side by side on the local dev server. It is
never merged into `main` or deployed. Run `npm run dev`; the switcher is the button in the
bottom-left corner (it shows the current design's number). **Shift+D** cycles designs, and
`?design=<number or id>` in the address bar opens one directly.

**Phone preview** (in the switcher, on windows at least 900px wide) docks a phone-sized copy
of the app on the right: small 375×667, standard 390×844 or large 430×932, scaled to fit. It
follows the main window's design, and light/dark syncs both ways. It's a second copy with its
own screens, not a mirror, and the browser counts it as the same person as the main window
(like a second tab). So use it for looking; for a real group test, use a second browser.

## How it fits together

```
src/
  core/                    shared by every design — behaviour lives here only
    hooks/                 all logic: state, Supabase, realtime, voting, timers, API calls
    containers.jsx         runs a hook and renders the selected design's screen of the same name
    Router.jsx             which screen is showing; renders the design's version of it
    components/            shared behaviour with design-supplied looks:
                           SwipeCard (drag physics, haptics), Modal (focus trap),
                           RestaurantMap and RestaurantMapModal (Google Maps)
  designs/
    index.js               the registry: the live design, plus the older ones in development
    older.js               the older designs. Never part of the live build
    <id>/
      meta.js              number, id, name, description, whether it has a light/dark toggle
      tokens.css           colours, fonts, type scale, spacing, radii, borders, shadows
      styles.css           the design's component styles (optional for token-only variants)
      fonts.js             Google Fonts URLs, loaded only while the design is selected
      map.js               map colours, pin look, search-point icon, "expand map" label
      screens/             its own screens; index.js lists them by the names Router expects
      help/                screenshots for its How it works page (if it has its own)
      index.js             puts the above together for the registry
  lab/                     the switcher and the code that loads a design's CSS and fonts
```

Screens are presentational: they receive data and callbacks as props and never talk to
Supabase or Google directly. Switching designs keeps the app's state (the group you're in, a
half-swiped deck), because the hooks live in the containers, not in the screens.

## Designs

| # | id | What it is |
|---|----|------------|
| 1 | `original` | The app before the redesign (main's look, with the security work underneath) |
| 2 | `meal-match` | The service-flow redesign: Izakaya light / Supper Club dark |
| 3 | `delivery-riso` | Delivery-app style: floating risograph food on a colour per cuisine, map + bottom sheet results. Cuisine colours and images: `delivery-riso/cuisineThemes.js`; images in `delivery-riso/cuisines/` (make new ones with `scripts/riso.py`) |

### Lobby map (shared, not lab-only)

`useLobbyMap` (`core/hooks/`) shares each person's location from the lobby and loads everyone's
points through the database function `get_group_member_locations`: the host gets ~100 m points,
everyone else about 1 km, outsiders nothing. A design shows it by providing a `LobbyMap` screen
(rendered through `LobbyMapContainer`) and `decorateMemberPin` in its
`map.js`. Designs 2 (`meal-match`) and 4 do; the others don't render it, so they never run it.

### Invite friends (shared, not lab-only)

`useInvite` (`core/hooks/`) makes the link, then opens the phone's share menu or copies it. A design shows
the button by providing an `InviteFriends` screen (rendered through `InviteContainer`). Its `Join` screen
gets `inviteCode` when someone arrived through a link. Designs 2 and 5 do both; the others fill in the
code, but have no button.

### Carry on without someone (shared, not lab-only)

`useQuietPeople` (`core/hooks/`) notices when someone the group is waiting for hasn't been heard from for
20 seconds. The group swipe screen gets the answer as `quiet`, and so does the head-to-head. A design shows
it by passing `quiet` to its own `QuietPeople`, which names the person and has the "Carry on without"
button. Designs 2 and 5 do both; the others have no button. In every design, someone else becomes host
automatically if the group is waiting for a host whose phone has gone quiet.

### The vote on a restaurant (shared, not lab-only)

Once a cuisine has won, `usePlaceVote` (`core/hooks/`) shows how the group's vote on the best three places
stands, and passes on taps. The database runs the vote (`20261223000002_place_vote.sql`): it chooses the
places from the saved list, counts, settles ties and closes it, so no phone has to stay awake. A design gets
it by listing a `PlaceVote` screen and showing that instead of the list while `vote` is set (see
`GroupRestaurantResults` and `ResultScreen` in designs 2 and 5, which share one `PlaceVote`). In the other
designs, and with a database that doesn't have that migration, a round ends on the list.

The vote also hands `PlaceVote` what Gemini says each place is like (`usePlaceDescriptions`), fetched as
soon as the vote is on screen. Google's terms: show the text word for word, its Google Maps links straight after it, and never save it.

### Solo (shared, not lab-only)

`useSoloSession` runs the same two steps as a group: `step` is 1 for moods and 2 for cuisines, and
`choosingStep2` is true for a moment in between. Every design gets that. Picking one of the first three places
(`shortlist`, `handlePick`, `pickedPlace`) needs the design to hand `pickedPlace` and `setPickedPlace` from its
`Result` screen to `SoloRestaurantsContainer`. Only design 5 does; the others show the whole list.

### Lab-only logic (design 4)

These exist only on this branch, in `core/hooks/lab/` and `lib/travelPreference.js`, and only
design 4 renders them:

- `useAreaName`: the area name on Home. Needs the **Geocoding API** enabled for the Google key;
  until then it shows "Near you".
- `useTravelPreference`: Home's travel chips. A round the host starts (and solo play) begins on
  the chosen mode. Once chosen, it also applies to rounds started from other designs.
- `useVoteSummary`, `useGroupTravelMode`: "3 of 4 said yes · Thai came second", and the travel
  chips on the Swipe screen (host can change).

Placeholders for things that don't exist yet: the location row's chevron (no location picker),
the Delivery chip "(soon)", "Waiting for more" and the open progress segment (the app doesn't
know how many are coming), and "Your group" (groups have no names).

Numbers are permanent. Never renumber or reuse one, so "bring back 2" always means the same
design.

## Adding a design

**Token-only variant** (same screens, different colours, fonts, radii, borders, shadows):

1. Copy `designs/meal-match/meta.js`, `fonts.js` and `index.js` into `designs/<new-id>/`.
2. Give it the next unused `number`, its own `id`, `name` and `description`.
3. Write `tokens.css` overriding only what changes (`:root` for light,
   `:root[data-theme='dark']` for dark). Border width and shadows are tokens too:
   `--border-width`, `--shadow-card`, `--shadow-control`.
4. In its `index.js`, reuse meal-match and add the new tokens last so they win:
   `export default { ...mealMatch, ...meta, fonts, css: [...mealMatch.css, tokens] }`
   (with `import mealMatch from '../meal-match'` and `import tokens from './tokens.css?inline'`).
   If the variant has no dark version, set every token in both `:root` and
   `:root[data-theme='dark']` to the same values.
5. List it in `designs/older.js`. It then shows on the dev server only. The live site carries just
   the design imported at the top of `designs/index.js`; swap that one (and `DEFAULT_DESIGN_ID`) to
   put another design live.

**A completely different design:** copy a whole design folder, then change anything in
`screens/`, `styles.css` and `tokens.css`. Keep the screen names in `screens/index.js` and use
the props each screen receives. Reuse another design's screen by importing it.
