# Release v1.10.0-alpha.27 (staging only): last readings on every card, title-case card titles

Date: 2026-12-16. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.26.

## Why

Nova asked for three changes (16 Dec):

1. On the Health Score, the heading "8 capacities" should read "Core Metabolic Capacities".
2. Card titles should always be in title case.
3. Every My Focus card that reads a measurement should show its last reading, for example blood pressure, HRV, sleep
   time, muscle reserve, visceral fat and PWV. The value should read the same everywhere it appears in the app.

**Why the values were missing.** A card in My Focus with nothing new to report shows as one quiet line, with only its
headline and data source and no number. Several cards also showed only an average (blood pressure over 7 days, HRV
over 7 nights, PWV over 4 weeks), or nothing at all while waiting for enough data. The Night Signals card showed a
dash when nothing was recorded the night before.

## What changed

### 1. Health Score

- The heading above the capacity cards is now "Core Metabolic Capacities".

### 2. Card titles in title case

- **The rule:** each word starts with a capital, except articles, short conjunctions and short prepositions (a, and,
  of, to, in, for, vs…) inside a title.
- **Kept as written:** acronyms and mixed-case words (HRV, VO₂max, BioAge, hs-CRP, DEXA) and file names (stack.csv).
- **Examples:** "Values in Your BioAge Dashboard", "Daily Totals vs Upper Limit", "Heart-Rate Zones", "Night
  Signals".
- **Where it applies:**
  - every card title and card heading on every screen;
  - the insight card names ("Blood Pressure", "Muscle Reserve");
  - the domain groups in the card picker;
  - the capacity names ("Maximal Strength");
  - the My Focus card names in Edit;
  - titles that come from data, such as a goal, a day plan, a system or an import's file type
    (`src/ui/title.ts`, `titleCase`).
- The tab is now "My Focus", and every sentence that names it says "My Focus".

### 3. Last reading on every card that reads a measurement

- **The line:** "Last reading 126/81 mmHg · 15 Dec 2026".
  - It shows on the card in My Focus (quiet or full), in Insights for You and on the card's own page.
  - Where the big number is that reading, the line gives only its day.
  - Cards that wait for more data still show it, for example blood pressure before a week of readings.

| Card | Last reading |
| --- | --- |
| Blood Pressure | the last systolic with the diastolic taken with it (the big number stays the 7-day average) |
| Recovery Status | night HRV (the big number stays the 7-night average) |
| Sleep Time | last night's sleep (the big number stays the 7-night average) |
| Sleep Regularity | last bedtime and wake time |
| Orthostatic Test | standing heart rate |
| Aerobic Fitness, Jump Power | the last test (the big number) |
| Muscle Reserve | ALMI from the last DEXA scan, else grip (the big number) |
| Visceral Fat | DEXA (the big number), or the scale index beside its 30-day average |
| Glucose Control, Lipids | the last draw (the big number); Lp(a) on its clinician card |
| Inflammation | the last hs-CRP draw, beside the average of a pair |
| Arterial Stiffness | the last PWV (the big number stays the 4-week average) |

- **Not on these cards:** Feel vs Data, Training Week, Match Exposure and Match Day. They count or compare and have no
  single reading.
- **Night Signals:** when nothing was recorded last night, HRV, night heart rate and sleep show their last reading and
  its day instead of a dash.

### One format for a reading

`src/markers/reading.ts` formats a stored value for Markers, Profile, the Health Score, the Systems pages, the Today
tiles, Night Signals, Body Composition and the insight cards. The last reading is chosen by the rule Markers uses: the
latest row. A value from the old dashboard counts too, shown as "undated".

These values changed so that every screen agrees:

| Value | Before | Now, everywhere |
| --- | --- | --- |
| Visceral fat from DEXA, on its card | grams (854 g) | kg, as on the DEXA form, Profile and Markers (0.85 kg) |
| ALMI on Muscle Reserve | 1 decimal | 2 decimals, as on Profile and the Health Score |
| Grip on Muscle Reserve | whole kg | 1 decimal, as on Markers |
| hs-CRP on Inflammation | 1 decimal | 2 decimals, as on Markers |
| Sleep on the Today tiles and Night Signals | 7 h 5 min | 7 h 05 min, as on the Health Score and the cards |
| Night heart rate on Markers | 1 decimal | whole beats, as on Night Signals and the Today tiles |
| Weight, muscle on Body Composition | 1 decimal | as on Markers (weight 81.35 kg) |

- Arterial Stiffness with only an undated PWV from the old dashboard now says "No dated reading yet", not "No
  reading yet", and shows that reading.

## Tests

- **`tests/unit/last-reading.test.ts`** (new, 7 tests):
  - one format for each kind of value (rounding, units, durations, clock times);
  - Markers, the Health Score, Systems and the Today tiles format the same reading the same way;
  - blood pressure pairs the latest systolic with its diastolic;
  - each card's last reading: blood pressure while waiting and beside its average, HRV, sleep, PWV, undated values,
    muscle reserve and visceral fat in their units;
  - every pickable card that reads a measurement has one, and the four that only count or compare have none.
- **`tests/unit/title.test.ts`** (new, 23 tests): title case on the app's own titles, acronyms and file names kept,
  idempotent.
- **`tests/unit/insight-cards.test.ts`:** ALMI now 8.40.
- **`e2e/insight-cards.spec.ts`** (1 new test). A made-up Withings export and two mornings are imported, and five cards
  pinned. Then:
  - each card shows "Last reading" with the value and day Markers shows;
  - Night Signals falls back to the last reading;
  - the card's page shows the same line;
  - the Health Score shows the same HRV under "Core Metabolic Capacities";
  - Body Composition shows the weight as Markers does.
- **Other e2e specs:** headings and titles updated to title case.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 508 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), production build | 215: 214 pass; 1 flaky (alerts, "inputs due": a count read 4 for 2 under full load; it passed on its own and 16 of 16 times repeated) |
| Playwright, Chromium, staging build | 8 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment |
| Production build | no seed code in its output |
| Bundle budget | shell JS 142.6 KB gz of 150 (was 141.8); CSS 14.7 of 15 KB; science content 10.2 of 30 KB |
| Lighthouse CI, 3 runs | assertions passed: performance 0.85–0.90, accessibility 1.0 |

## Build checks

- Plain staging zip: `release/mi-pwa-v1.10.0-alpha.27-staging.zip`, SHA-256 begins 4b757ec938c1c51d.
- With the baseline: `release/mi-pwa-v1.10.0-alpha.27-staging-baseline.zip`, SHA-256 begins 0df8640d0f055436, made by
  `release/_tools/staging-seed.mjs` from the same two pages.

## Upload

`release/mi-pwa-v1.10.0-alpha.27-staging-baseline.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Settings › App version 1.10.0-alpha.27 · staging.
- [ ] Today › Health Score: the heading reads "Core Metabolic Capacities".
- [ ] Card titles across Today, Train, Stack, Markers and Settings are in title case.
- [ ] My Focus › Edit: pin Blood Pressure, Recovery Status, Sleep Time, Muscle Reserve, Visceral Fat and Arterial
      Stiffness. Each shows "Last reading" with a value and a day.
- [ ] Each value matches the same measurement on Markers, the Health Score and Night Signals.
