# Release v1.10.0-alpha.69 (staging only): a history on every card, and Cardio Load's chart

Built on 24 December 2026 from alpha.68. Production stays on v1.8.0.

## Why

Nova, 24 December: "for a good number of cards the historical data is available, thus My Focus- cards would be very
informative, from the first time the user opens the app … add the mini data history graph, keeping the real estate
and the card size to a minimal possible size", and "fix the Cardio Load graph, it's flatenned, with no sense in it".
Boards 169–170 (Phase 12); Nova's answers: "1. B 2. The last 8 readings, as drawn 3. Cardio Load: drop the coloured
weeks and the range bar from the card, as drawn".

## What changed

- **Insight cards in My Focus** (option B): three rows.
  - The head: icon, small-capital title, the state pill (as before).
  - The big value on the left, a 150 × 56 graph on the right (`src/screens/Spark.tsx`):
    - a line with dots, the newest filled: Recovery (night HRV), Sleep Time, Orthostatic Test (standing heart
      rate), Aerobic Fitness, Jump Power, Muscle Reserve (lean mass from DEXA, else grip), Visceral Fat (DEXA, else
      the scale's index), Glucose (HbA1c, else fasting glucose), Lipids (ApoB, else LDL), Inflammation (hs-CRP),
      Arterial Stiffness, Vascular Age (its own estimates);
    - Blood Pressure: one bar per reading from diastolic to systolic, green under 120/80, amber above;
    - Sleep Regularity: two rows of dots, bedtime and wake.
  - One line: the headline and the last reading's day ("Trend falling · 21 Dec 2026").
- **Which readings** (`src/insights/history.ts`): the last 8 of the card's own measure, one a day (the last stored
  that day), from the whole history, not only the window the card's rule reads, so an imported history shows on
  the first open. Under 2 readings there is no graph and the card keeps its two text rows.
- **The big value:** what the card judges where it has one, named in small type ("9.5 index, 30-day average",
  "7.5 m/s, 4-week average", the 7-day home average for blood pressure), so the number and the state agree; else the
  last reading ("126/81 mmHg"). The day on the last line is always the last reading's; the graph's newest dot is the
  last reading. The card's page is unchanged ("Last reading 126/81 mmHg · 23 Dec 2026").
- **Cardio Load card:** the same three rows: the head with Polar's word and ⓘ; "today so far" with today's range
  under it, beside the last 28 days as bars scaled to the highest of them, today's range shaded and today's bar red;
  Strain and Tolerance on the last line; the range line reads "Range 55–90, medium for you · in it" (was "Today's
  range: 55–90, medium for you. Today so far is in it."). The whole card opens Cardio Load Buildup. Gone from the card: the coloured
  weeks, the range bar, the "Cardio Load Buildup ›" line, and its tinted glass fill (left over from before Phase 11).
  Buildup keeps its two-year fixed scale. The ⓘ note says the small chart is scaled to its own 28 days.
- **Missed in alpha.67, fixed:** the Visceral Fat page read "DEXA and scale trend"; now "Visceral fat trend".

## Checked against the boards

- **Board 169–170, option B:** built as drawn: head with state, value and graph, one line with the day.
- Differences:
  - the big value is the card's judged value where it has one (the drafts mixed both); the line under it names an
    average, so a 7-day HRV of 43 with nightly dots beside it reads as what it is;
  - a unit that does not fit beside the number wraps under it, so the cards are 152–176 px high at 412 px wide (the
    compact cards before were about 140 px): 152 for Blood Pressure, Lipids, Glucose and Jump Power; 156 for most;
    176 where the named average wraps to two lines (Sleep Regularity's "usual bedtime, wake 06:30", Aerobic
    Fitness's "mL/kg/min, estimate made at rest"). Say if the names should be shorter;
  - Cardio Load as drawn; today's range is one short line under the number ("Range 55–90, medium for you · in it").

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 897 passed, 10 skipped.
- **Full run (Chromium, four sizes):** 409 passed, 2 skipped, none failed. After it, one change: Cardio Load's range line was shortened to
  "Range 55–90, medium for you · in it" (it wrapped to three lines, 196 px; the card is now 178 px); `cardio`,
  `cardio-buildup`, `healthconnect`, `evening` were run again at phone size: 21 of 21. Updated: `insight-cards.spec.ts` (My Focus: each card's big value
  and the last reading's day; the card's page keeps "Last reading … · day"), `cardio-buildup.spec.ts` (the card's
  28-day chart is there, the range bar is not).
- **Staging end-to-end:** 18 of 18, after that change
- **Budget:** all lines pass; app shell 142.1 of 150 KB (alpha.68: 142.0), staging 142.3, CSS 14.8 of 15 KB, cardio
  load CSS 2.2 of 2.5 KB; the graph's styles load with the cards (`spark.css`).
- **Lighthouse:** accessibility 1.0. Performance 0.55–0.58 (alpha.68: 0.59–0.63), total blocking time 1.00–1.57 s,
  below the 0.85 assertion as since alpha.39.
- **Seen on screen:** the demo person's 13 insight cards in dark and light (152–176 px each), and a Cardio Load card
  with 19 workouts of varied load in 28 days, in dark and light.

## Not built, not tested

- **Not built:**
  - the graph on the Insights list and on the cards' pages (they keep their own charts);
  - a graph on the Biological Age tiles, Values, Body and the other non-insight cards (Night Signals and Your
    Numbers keep the ones they had);
  - Vascular Age as its own My Focus card (it stays a tile in Biological Age, so its graph shows only where the card
    is listed on its own);
  - everything alpha.67 and alpha.68 list as not built.
- **Not tested:** the graphs with a screen reader beyond their labels ("Blood Pressure: the last 8 readings");
  a real phone and iPad, WebKit; text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.69-staging.zip`, SHA-256 `0cdac2e209e7a5e6`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.69-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `73676f59323911f2`.
- **To reverse:** upload alpha.68's zip. Nothing stored changes.
- **Not committed.** Production waits for Nova's go.
