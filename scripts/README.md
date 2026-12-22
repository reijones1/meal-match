# Scripts

## `riso.py`: risograph food images

Turns a food photo on a plain background into a transparent cut-out and a two-ink
risograph-style print, used by the Delivery Riso design (`src/designs/delivery-riso/cuisines/<id>-riso.png`).

**One-time setup** (Python 3):

```bash
pip install pillow numpy scipy
```

**Make an image:**

```bash
python3 scripts/riso.py <source.png> public/cuisines <id> <dark_ink_hex> <light_ink_hex>
```

- `<source.png>`: the food photo. Works best on a flat, plain, light grey background.
- `<id>`: the cuisine's id, lowercase, as the app uses it (e.g. `japanese`, `mexican`).
- `<dark_ink_hex>` / `<light_ink_hex>`: the two ink colours, without `#`. Pick a dark
  ink that sits well on the cuisine's background colour and a light one for highlights.
- Optional sixth argument: a number such as `0.1` to brighten the light ink.

Example:

```bash
python3 scripts/riso.py raw/japanese.png src/designs/delivery-riso/cuisines japanese 3A1A06 FFF1DC
```

It writes two files: `<id>-cutout.png` (the plain cut-out) and `<id>-riso.png` (the one the
app shows). Keep raw source photos out of `public/` so they aren't published with the site.

## `capture-help-screenshots.mjs`

Re-takes the How it works screenshots. See the comment at the top of the file.

## `db-attack.mjs`: database rules check

Plays the attacker against the **dev** Supabase project using only the public anon key and
anonymous sign-ins, and prints what the database sent back for each attempt. It refuses to run
if `.env.local` points at the live site's project, and it deletes the groups it creates.
Findings are written up in `docs/db-review.md`.

```bash
DB_REVIEW_DEV=yes node scripts/db-attack.mjs
```
