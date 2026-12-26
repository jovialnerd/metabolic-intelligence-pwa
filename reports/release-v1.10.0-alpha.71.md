# Release v1.10.0-alpha.71 (staging only): Body Composition's six readings and the Health card

Built on 25 December 2026 from alpha.70. Production stays on v1.8.0.

## Why

Nova, 24 December: "Since there is data history, why Body Composition does not include the graph. 2. Body
Composition should include the first 6 items in the attached screen list. 3. A new card should be created called
"Health State", presenting the last 3 items in the attached list, plus the Inflamation, Lipids, Glucose Control".
Boards 171–172 (Phase 13), with the card named Health. Nova's answers: "1. Fat-free mass: as weight minus fat mass,
which is how Withings defines it 2. Visceral fat index: yes carry the Visceral Fat card's state dot."

## What changed

- **Body Composition** (`src/screens/FocusBody.tsx`), on Home (when picked), in Home › Body and in Map › Body:
  - the head with the weight's day ›, as before;
  - weight as the big number, the 30-day change under it, and a 150 × 56 graph of its last 8 readings;
  - five rows (`SRow` in `src/screens/Spark.tsx`), each its latest value (unit under it) and an 84 × 32 graph of its
    last 8 days: body fat, visceral fat index, muscle mass, fat-free mass, bone mass;
  - **fat-free mass:** the scale's own where it sends it; else weight minus fat mass on the days that have both
    (`fatFreePoints` in `src/insights/history.ts`), and the row says "weight minus fat mass";
  - **visceral fat index:** the scale's index, with the Visceral Fat card's state as a dot and a word; "No reading
    yet" without one;
  - a row's day shows when it is not the weight's day, and always in Map › Body;
  - the under-18 and weight-and-energy rules hide the card as before.
- **The Health card** (`HealthCard` in `src/screens/InsightCards.tsx`, id `healthsum`), first in Home › Health and
  pickable in Edit My Focus: five rows, Blood Pressure, Arterial Stiffness, Lipids, Glucose Control, Inflammation; each
  that card's own state (dot and word), the reading's day, the value it judges (as its own card shows it) and its last
  8 readings; a row opens its card's page, the head › opens Home › Health. No verdict or score for the five together.
- **Fixed:** the Visceral Fat card's value line read "kg visceral fat, DEXA" (a source word alpha.67 missed); now
  "kg visceral fat, at the last scan".

## Checked against the boards

- **Board 171–172:** built as drawn: the Health card's five rows with state dot and word, day, value, graph; Body
  Composition's weight with its graph and change, then five rows.
- Differences:
  - each row's unit sits under its value (on the boards beside it): beside it, the state and day wrapped to two lines
    at phone width;
  - heights at 412 px: the Health card 371 px (the boards: 363), Body Composition 415 px (419); the blood pressure
    row's "Waiting for data · 21 Dec" still wraps to two lines.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 902 passed, 10 skipped. New: `tests/unit/body-rows.test.ts` (one value a day, the last 8; fat-free mass
  from the scale or worked out, a day with weight alone has none, 77.8 − 13.87 = 63.93; the six groups, every
  group's card drawable and in one group only; new lists without labs and scans).
- **Full run (Chromium, four sizes):** 417 passed, 2 skipped, 1 failed: `wide.spec.ts`, Month's last line measured
  under the tab bar at phone width. The cause was the test: since alpha.70's tiles, Month is taller than a phone, and
  the app's own scroll to the top on a change of screen could land after the test's single scroll. The test now
  scrolls and measures in one step until it holds; `wide.spec.ts` was then run 4 times at all four sizes: 48 of 48.
  No app code changed after the full run. (The same test passed in alpha.70's second full run.)
- **Staging end-to-end:** 20 of 20. `home-groups.staging.spec.ts` now also checks, for the demo person: the Health
  card's five rows, Blood Pressure's and Lipids' numbers the same as on their own cards, states, a row's link, no
  score; Body Composition's 30-day change, body fat 17.8 %, visceral "No reading yet", fat-free mass 63.93 kg worked
  out and labelled, bone 3.3 kg, a graph on four rows, and the same values in Map › Body.
- **Budget:** all lines pass; app shell 142.6 of 150 KB, CSS 14.8 of 15 KB, groups CSS 0.6 of 1 KB; the rows' styles
  load with the cards (`spark.css`).
- **Lighthouse:** accessibility 1.0; performance 0.61–0.68, total blocking time 0.53–0.86 s, still below the 0.85
  assertion as since alpha.39.
- **Seen on screen:** the demo person's Home › Health and Home › Body in dark and light, Map › Body in dark, Home in
  light.
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.71-staging.zip`, SHA-256 `81f5bc400beb23da…`; baseline
  `95c848d88ddc471d`.

## Not built, not tested

- **Not built:**
  - a state for the other Body rows (only visceral fat has a card that judges it);
  - the Health card in any default list (it is labs and blood pressure, which stay in their group);
  - everything alpha.70 lists as not built.
- **Not tested:** the demo person has no scale visceral index or fat-free mass of the scale's own, so those two rows
  were seen only as "No reading yet" and worked out (unit tests cover the scale's own fat-free mass); a screen reader
  on the rows beyond their graphs' labels; a real phone and iPad, WebKit; text at 200%.
- **Audit findings still open:** 7 to 12.
