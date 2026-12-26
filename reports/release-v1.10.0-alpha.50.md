# Release v1.10.0-alpha.50 (staging only): daily activity from Health Connect

Date: 2026-12-21. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.49.

## Why

Design Phase 7 (boards 117–121, 2026-12-20): Polar Flow's Day, Week and Month, rebuilt from what Polar Flow writes to
Health Connect alone, brought in with Health Connect's daily export. Phase 7 came after the audit of boards 68–116, so
it is not one of the audit's findings.

## Decided

- **Source:** Health Connect only (Nova, 2026-12-20).
- **Freshness:** Health Connect's scheduled daily export, brought in with one import (Nova, 2026-12-20: "the daily
  export with a one-tap import" was the drawn proposal; Nova's reply settled only the day-pairs question, so the
  drawn proposal was built, as the only route without the Android app).
- **Not a day-pairs condition:** steps are not one of the day pairs' conditions (Nova, 2026-12-20: "Not a day-pairs
  condition.").
- **Still open:** steps beside published values for your age, once a source meets the evidence rule.

## What changed

| Board | Now |
|---|---|
| 117 Today · Yesterday in Motion | A card above Your Cards: a 24-hour strip with sleep by stage, the workout and its heart rate with the peak marked, and "No heart rate outside workouts"; then steps beside your usual, the workout's calories in all and active, time asleep with bed and wake times, and the workout with its peak and average. Phone only: the empty tiles say "Comes with a watch" |
| 118 Today › Week | Week in Motion (steps by day against your usual, workout days dotted, today waiting for tomorrow's export, the week's totals), Sleep Night by Night and the week's workouts, above the week's plan. On a Monday, before this week has a count, last week |
| 119 Today › Month | A calendar of steps shaded against your usual's middle half, workout days dotted, today outlined; the month's totals; Week by Week. On the 1st, last month |
| 120 Your Steps | `#/today/steps`, from the steps tile: 28 days with your usual and its middle half, where the numbers come from, what Health Connect does not have, and which counter counts |
| 121 Add › Health Connect export | The import's Check step, for Health Connect's export: Found (steps, calories, sleep, workouts, scans, blood pressure) and New since your last import. The Add sheet's import tile names the daily export first |

### Steps from the export

- **One count a local day** (`src/import/sources/hc-steps.ts`), from the app the workouts come from (Polar Flow). The
  phone's own counter fills days the watch has none. Fitbit, Withings and other apps are left out, and the Check step
  says why.
- **Across midnight:** a record that crosses midnight is split between the two days by its time on each, in local
  time.
- **A day still running when the export was made** waits for the next export: today or later on the phone, or an
  app's newest day whose records stop before 23:59.
- **A day stored while it ran** is replaced by its larger count without asking. This is a new import rule (`GROWS` in
  `src/import/pipeline.ts`), written into the pipeline's rules. A smaller count is held for Keep or Skip, as any
  changed value is. Undo brings the earlier count back.
- **Every screen reads the same numbers** (`src/today/motion.ts`):
  - **The day's count:** the watch's, else the phone's.
  - **Your usual:** the middle of the counted days among the 28 ending yesterday, once 7 have a count, to the nearest
    10; its middle half is the band.
  - **Shades:** the Month's follow that band.
  - **Never** a percentage, a goal or a score.

### Also stored now

- **Workout calories:** a workout keeps its total calories beside the active ones (`kcalTotal`). Workouts stored
  before get them on the next import, with no other change.
- **When each sleep stage was:** a new table, `sleepStages` (database version 5), for the day strip. The nights'
  totals stay where they were. Undo, and a change of sleep source in the chooser, take a night's timeline out with it.
  Nights without one (Polar's file export) show as one block from bedtime to waking.

### Start-up bundle

- **Shell:** the import screen and its file adapters now load on first use. The shell went from 149.7 KB to 131.6 KB.
  The activity screens load with Week, Month or the card (`Motion` chunk; new `activity CSS` budget line, 1.5 of
  2 KB).
- **Import worker:** the steps code went into the export's reader. The worker is 29.8 of 30 KB.

## Checked against your export

The new reader was run on your computer on `local-data/Health Connect.zip` (15 December), printing counts and reasons
only. The probe is in `release/_to_delete/hc-probe-alpha50/`.

- **Steps:** 497 days, all from Polar Flow, 1 August 2025 to 14 December 2026, one row a day.
  - **Left out:** 15 December, still running when the export was made; 27 days of the phone's counter, which Polar Flow
    also counts; 14 days of Withings.
- **Workouts:** 548, every one with total and active calories.
- **Nights:** 442, each with its stage timeline, in order.
- **Left out as before:** 56 Withings workouts, 13 Withings nights, Polar's profile values (3 body readings,
  2 VO₂max), 1 Fitbit weigh-in.

## Differences from the boards

- **117, placement:** the card sits above Your Cards, under the briefing and the day's own cards. The board draws it
  first under the switch. It is not a My Focus card, so Edit cannot move or remove it. It shows when the last week has
  steps.
- **117, an export that lags:** the card names its newest day ("Friday in Motion") and links to the import. The board
  shows only yesterday.
- **119, shades:**
  - **Under your usual:** below the middle half.
  - **Near it:** in the middle half.
  - **Over:** above it, by up to the band's width.
  - **Well over:** beyond that.
  - The board's ±1,500 and +4,000 were example values. Week by Week labels each week by its days in the month
    ("1–6 Dec").
- **120:** the phone's days show lighter in the chart and dotted in the month, as the board's text says; the board
  draws no phone day.
- **121:** it is the import's Check step, not a screen of its own.
  - **Where and when:** the app sees only the file, so it shows the file's name and its days of steps, not "Google
    Drive · exported today at 03:00".
  - **The button:** it keeps the import's own words ("Add 51 values and 3 workouts"), not "Bring In 1 Day".
  - **The day count:** "New since your last import" counts days of steps, nights and workouts, and their dates.
- **Strip:** the heart-rate line is drawn a minute at a time. The peak bubble shows the workout's stored maximum, at
  the curve's highest minute.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 759 passed, 10 skipped (alpha.49: 740).
  - **New `motion.test.ts` (13):**
    - steps a day, with the watch winning;
    - your usual over board 120's 28 days (6,440; middle half 5,370 to 10,860, checked by hand);
    - 7 days before a usual;
    - levels;
    - the strip by local time, with both nights, the workout's curve and peak;
    - the week, last week on a Monday, the month, last month on the 1st.
  - **`hc-export.test.ts` (+6), on a synthetic export** with Polar day records, a running day, the phone's records
    (one across midnight) and Withings:
    - one count a day;
    - today left for the next export;
    - the phone alone without a watch app;
    - a day that grew, a smaller count held, and Undo;
    - nights' timelines stored once and undone;
    - total calories joining stored workouts.
  - **Updated:** `healthconnect.test.ts` (total calories; the sync says why it skips step records), `skin.test.ts`
    (database version 5).
- **End-to-end:**
  - **New `motion.spec.ts` (5):**
    - board 117's numbers and strip;
    - one count and one usual on Today, Week, Month and Your Steps, then all four again in dark mode;
    - an export that lags;
    - phone only;
    - no steps.
    - On every screen: axe, and a check that nothing is wider than the phone.
  - **Updated `hc-export.spec.ts`:** 51 new values (45 + 6 days of steps), board 121's Found and New, nothing new on
    a second import, and Your Steps after the import.
  - **Fixed along the way:** board 121's long Found rows did not wrap. On a phone that would have zoomed the page
    out; the test caught it.
- **Full Chromium run:** 313 of 313 on the final build. An earlier full run, before the phone-only wording and the Add sheet's line, passed 312 of 312.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 131.6 KB of 150; import worker 29.8 of 30; CSS 14.5 of 15; activity CSS 1.5 of 2. The
  production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.72–0.79 against the 0.85 assertion, in the
  range of earlier builds (alpha.49: 0.72–0.81), although the shell is 18 KB smaller. Rerun before production.

## Not built, not tested

- **Not built:**
  - the differences above;
  - steps beside published values for your age (open, above);
  - steps from Polar's own account export (its daily activity files are still not read; steps come only through
    Health Connect).
- **Data limits, as designed:** no daily calorie or distance total, no active time or activity levels, no sitting
  time or inactivity alerts, no heart rate outside workouts, no daily goal. The screens say so once, on Your Steps.
- **Not tested:**
  - importing your real export through the app's screens: the reader was run on it on your computer (above), but the
    file was not imported into a phone;
  - a change of workout source with steps stored: steps stay with the app that counted them, and the day's count
    still prefers the watch's;
  - the Android app's sync: it sends no steps; its records are unchanged.
- **Carried, still not built:**
  - the two-week test as a row on Plan's timeline;
  - carbohydrate as g/kg;
  - board 81's age bars;
  - board 101's stepped cards;
  - bedtime as a day-pairs condition.
- **Audit findings still open:** 7 to 12.
- **Not run:**
  - **iPhone (WebKit):** not run since alpha.28. Its download (cdn.playwright.dev) is blocked here; it needs that host
    allowed, or a run on your computer.
  - **Real phone:** nothing tested on one.
  - **Text at 200%:** not tested.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.50-staging.zip`, SHA-256 `a52b3ae03cd21191`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.50-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `23350f89ae7fde9d`.
- **Not committed.** Production waits for Nova's go.
