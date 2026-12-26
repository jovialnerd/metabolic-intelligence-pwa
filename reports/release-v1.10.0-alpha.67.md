# Release v1.10.0-alpha.67 (staging only): cards without borders, icon heads, no data sources on screen

Built on 24 December 2026 from alpha.66 (Option B kept). Production stays on v1.8.0.

## Why

Nova, 24 December, Phase 11 on the boards page (boards 162–168):
- "Let's revisit the cards design layout & look … no border, but having a contrast touch from the background."
- The answers: "1. A", "2. Apply to all cards on every screen", "3. Card header combining a suggestive leading
  icon with a small capital title/heading", "4. The slightly darker light-mode background"; "Icon as is".
- "Before building, on every card need to remove the data source references; it's taking card real estate."
  Then: waiting cards "do not keep the text that tells you how to get the data"; the how-it's-worked-out lines
  "yes trim"; "Detail screens: remove the data source references too".

## What changed

- **Cards (option A, every screen):**
  - one flat surface a step off the ground, with no outline; the Today frame (edge, grid, corner marks; Nova's choice
    of 22 December, alpha.55/56) is removed;
  - corners 24 px, 20 px inside; the hero cards, the briefing and Biological Age lose their coloured top line and
    wash;
  - tiles inside a card: no outline, a step of contrast; the briefing's three numbers and its plan line split by
    hairlines;
  - light mode's ground `#eeece7` (was `#f5f3ed`); dark unchanged (`#111` and `#2a2a2a`).
- **Heads:**
  - `src/ui/head-icons.tsx`: 15 family icons as on the board (sleep, heart, movement, strength, food, stack, time,
    blood work, age, evidence, insights, actions, safety, setup, sharing), plus a star and a list for the section
    heads;
  - the 106 card titles that had no icon now carry their family's; the 34 that had one keep it; You's 8 card heads
    get one too;
  - every card title in small capitals, 13 px, in the card's colour; coloured cards use their readable ink (the
    profile's ink on hero cards, teal ink on Biological Age), so the small text keeps its contrast;
  - "Your Top Three" and "More for Today" in the same form; "Layout ›" a pill.
- **No data sources on screen:**
  - insight cards: the bottom source-and-date line is gone (the date stays in "Last reading … · 24 Dec"); the
    detail's "Data: Polar export · 24 Dec" and the source after "Next check" go too;
  - waiting cards: no text on how to get the data (for example "HRV comes with a Polar export", "Do the Polar jump
    test …", "The Withings scale measures …", "from your lab panels", "Measure morning and evening"); next checks
    say "after more nights" and "after new nights" in place of "after your next Polar export";
  - Biological Age tiles: "blood draw, 11 Dec 2026" reads "11 Dec 2026"; "scale," and "check," go from the vascular
    and skin tiles; the methods line drops "blood draw", "scan" and "the dashboard's" ("heuristic" stays, as a
    validity tag); the section "From Your Home Devices" is now "Beside Your Biological Age";
  - the morning card: "Last night" (was "Last night, from your watch");
  - Values, a category's readings and Health Score: no source words ("Lab results, LifeLabs", "Typed by you"…), the
    count, the last date and how fresh stay; a category's "Where It Came From" is now "When It Was Measured";
  - Today in Motion: "Synced today 12:40" (was "Health Connect · Polar Flow · synced today 12:40"), nothing before a
    sync; By Sport's "Where These Come From" card is removed; "No workouts with distance or heart rate yet" replaces
    the watch how-to;
  - Cardio Load and Buildup, Today so far, Body: their empty states say what is missing, not where to get it;
  - workouts: "from your workouts" (was "from Polar Flow") for the heart-rate settings and zones, "Rated with the
    workout" for Polar Flow's rating, and no "as Polar sent them", "Polar, from power" or "· Polar Flow";
  - how-it's-worked-out lines trimmed: "Median of the last 12 nights" (Plan › Day), "Measured, the last 14 nights"
    (Stack timing), "Your stress and your sleep" (Playbook);
  - visceral fat: "index 10" (was "scale index 10"); fitness: "estimate made at rest"; vascular detail: "4-week
    average"; the clinician line: "bring your readings".
- **Kept on purpose:**
  - the screens about the sources themselves: Inputs, Import, Data and backup, the Health Connect card and settings,
    onboarding and the welcome;
  - method names with their maker, which say how a number is made rather than where a reading came from: Polar's
    Cardio Load words and zones, Banister's formula, Withings' own vascular estimate and its note;
  - the first week's steps ("or a night with your watch") and Do Next ("your watch or strap can measure it"), whose
    purpose is to say what to measure next. Say if these should go too;
  - the shared week picture still carries its source line; the workout's own name ("Polar Sport") stays;
  - the stored data: every row keeps its source, and the backup, the import log and Undo use it as before.

## Checked against the boards

- **Boards 163 and 166–168:** built as drawn: borderless cards, icon heads in small capitals, section heads with an
  icon and a pill, the darker light ground.
- Differences:
  - the drafts showed a dot where a card had no icon; every card now has its family's icon;
  - coloured titles use the readable ink of their colour (hero cards, Biological Age), not the brighter colour of
    the draft, to pass contrast for 13 px text;
  - the four titles over about 28 characters are not shortened (they wrap to two lines in small capitals): "Age 25 ·
    You · Your Age", "{n} Longevity Marker Categories", "Your Stack Against the Limits", "Against the Values for Your
    Age". Say which to shorten.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 897 passed, 10 skipped. Updated: `insight-cards.test.ts` (each waiting card says what it waits for in its headline,
  and no card's headline, detail, next check or value note names a source or how to get the data),
  `last-reading.test.ts` ("index 10"), `map.test.ts` (the provenance line without its source).
- **Full run (Chromium, four sizes):** 409 passed, 2 skipped, none failed. `e2e/frame.spec.ts` now checks the opposite of what it did: no
  card on Today, Week, Month, Cardio Load, Plan, Map, Library or You has a border, a frame or a corner other than
  24 px, in light and dark, and every card and section head there has an icon and small capitals. Updated for the
  new words: `a11y`, `audit-probes`, `cardio`, `cardio-buildup`, `focus`, `healthconnect`, `insight-cards`, `map`,
  `markers`, `metabolism`, `motion`, `phase6`, `vascular`.
- **Staging end-to-end:** 18 of 18 (alpha.66: 17). `baseline2.staging.spec.ts` compares the Biological Age tiles with the frozen
  Baseline 2 reference after dropping its source words ("blood draw, ", "scan, ", "scale, ", "check, "); every value and
  date still matches. `skin.staging.spec.ts` checks the tile's date alone. New: `e2e/sources.staging.spec.ts`: with the demo person restored, 18
  screens (Today, Week, Month, the insights list and three insight details, Cardio Load, By Sport, Plan, Map, Values, Bio-age, Vascular, a
  category, Library, Workouts, You) name no device, app, export or lab.
- **Budget:** all lines pass; app shell 142.0 of 150 KB (alpha.66: 141.3), staging 142.2, CSS 14.8 of 15 KB
  (alpha.66: 14.9; the Today frame's rules made room), lifestyle pack 62.6 of 80 KB.
- **Lighthouse:** accessibility 1.0. Performance 0.58–0.60 (alpha.66: 0.52–0.55), total blocking time 1.10–1.19 s,
  below the 0.85 assertion as since alpha.39.
- **Found and fixed during the build:** Cardio Load's whole-card link relied on the Today frame's `position:
  relative`; with the frame gone a tap landed on Today. Today's cards keep `position: relative`.

## Not built, not tested

- **Not built:**
  - the four long titles above are not shortened;
  - card heads written as plain headings inside a card (for example Science's "Simply", "What to Do") keep their
    small capitals without an icon; only card titles, You's card heads and Today's section heads have icons;
  - the share picture's source line;
  - the "N things for you" line keeps its tinted fill (drawn flat on board 163);
  - eyebrow heads inside cards such as Plan's "Rest Day Plan" have no icon;
  - the eyebrows inside the onboarding and welcome screens;
  - anything alpha.66 lists as not built.
- **Not tested:**
  - a real phone and iPad, and WebKit;
  - text at 200%;
  - Calm mode's screens for the new heads (they run in the full run, without a check of the heads).
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.67-staging.zip`, SHA-256 `657efe0d7c17bf54`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.67-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `36fa0dc1cd71feae`.
- **To reverse:** upload alpha.66's zip. Nothing stored changes in this build.
- **Not committed.** Production waits for Nova's go.
