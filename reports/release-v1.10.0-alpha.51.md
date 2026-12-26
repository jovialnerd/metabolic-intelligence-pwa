# Release v1.10.0-alpha.51 (staging only): daily activity from the app's own sync

Date: 2026-12-21. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.50.

## Why

Staging alpha.50 built design Phase 7 (boards 117–121) around steps from Health Connect's file export. Nova found
that steps are not part of the app's direct sync and asked for a design the user never has to leave the app for. The
boards were revised on 21 December and this build follows them.

alpha.50's staging showed none of the five boards: the staging seed held no steps, nights or workouts, and the
screens hide without data. This build shows them from the sync's own data, so a phone that syncs sees them at once.

## Where to see it

- **In the Android app** (1.0.3 opens `pwastaging.intelisoftconsulting.com`): it syncs on open, so boards 117–121
  fill with your own workouts and nights.
- **In a browser** on the staging site: there is no sync, and the staging seed holds no workouts or nights.
  - Today in Motion shows with empty tiles ("No workout yet today", or "Comes with a watch" without a watch).
  - Week, Month and By Sport stay hidden until there is a workout or a night, except the no-watch note.
  - Importing Health Connect's export (Markers › Inputs › Import) brings your workouts and nights to 15 December,
    so the week falls back to last week and the month shows December up to the 15th.

## Decided

- **Source: the app's own sync** (Nova, 2026-12-21: "let's drop the steps and use the distance in KM instead. Thus
  the user does not need to do things outside the app.").
- **Measure: distance, or the peak heart rate where a workout has none** (Nova, 2026-12-21: "Please use the
  distance, since they are quite used. When not available it could be or be replaced with HR Max.").
- **Today in Motion, not Yesterday** (Nova, 2026-12-21: "the whole context … is about Today and yet the card reads:
  Yesterday in Motion"). The card shows today as far as synced.
- **Your usual, by sport, and kilometres add up** (Nova, 2026-12-21: "go with the choices on the board"):
  - **Your usual:** the middle of that sport's 8 workouts before the day, once there are 3.
  - **A day with two workouts with distance:** their kilometres added up. A day with none takes its highest peak.
- **Not a day-pairs condition** (Nova, 2026-12-20), as in alpha.50.

## What changed

| Board | Now |
|---|---|
| 117 Today · Today in Motion | A card under the morning briefing. A strip of last night by stage, today's workouts with heart rate, peak and kilometres, a "now" line and the hours still to come hatched. Tiles: kilometres or peak beside your usual (opens By Sport), the workout's calories in all and active, last night's sleep with bed and wake times, the workout's time with peak and average. "No workout yet today" before one; "Comes with a watch" with no watch and no data. The source line gives the last sync's time |
| 118 Today › Week | Week in Motion: kilometres by day, a heart on days with only a peak, the totals, sleep night by night and the week's workouts, above the week's plan. With no workout yet this week, last week |
| 119 Today › Month | A calendar: kilometres, or the peak on days without distance, today outlined; the totals; week by week. On the 1st, last month |
| 120 Your Usual, by Sport | `#/today/sport`, from the lead tile: your latest workout with a measure against the 8 before it with the usual as a dashed line; the month by sport with each usual; where the numbers come from and what is not used |
| 121 Health Connect (Android app) | On Markers › Inputs inside the Android app: What Came In Today (each workout with its distance or peak and calories, and the night with its stages) and "Nothing to do outside the app", with the 30-day note |

### Steps taken out

- **The export's steps reader** (`src/import/sources/hc-steps.ts`) is deleted, with its pipeline rule (`GROWS`, a day
  replaced by its larger count). The pipeline is back to its alpha.49 rules.
- **The export's Check step** no longer lists steps; "Not read: steps, routes (GPS), speed, and calories or distance
  outside workouts."
- **The sync** says why it skips step records: "steps are not used: each workout's distance or peak heart rate is".
- **Kept:** the `steps` metric in the registry, so steps stored by staging alpha.50 still show where they were.

### One rule for every screen (`src/today/motion.ts`)

- **A workout's measure:** its kilometres when it has a distance, else its peak heart rate.
- **A day's lead:** its kilometres added up; with none, its highest peak; with neither, nothing.
- **Your usual:** by sport (the workout's own sport), the middle of its 8 workouts before the day, once there are 3.
  Kilometres to 0.1, peaks to the beat. The Today tile, the week, the month and By Sport all take it from there.
- **Wording:** "1.8 km more than your usual hike, 9.4", "3 above your usual peak, 149". Never a percentage, a goal or
  a score.

### Kept from alpha.50

- **Workout calories:** total beside active (`kcalTotal`).
- **Sleep stages in time order:** `sleepStages` (database version 5), now drawn on Today in Motion's strip.
- **Health Connect's file export:** still imports, without steps, for days older than the sync's 30.
- **Start-up bundle:** the import flow loads on first use.

## Checked against your export

From the reader's run on your computer on `local-data/Health Connect.zip` (15 December), counts only, for the
revised design:

- **Distance:** 237 of 548 workouts. Hiking 183, Other outdoor 35, Cycling 18, Jogging 1.
- **No distance:** Strength training 114, Beach volley 100, HIIT 82, Table tennis 14, Other indoor 1. These show
  their peak.
- **Days with a distance:** 8 of the last 28, 29 of the last 90, 117 of the last 365. Most days Today in Motion will
  lead with a peak.
- **Calories:** all 548 workouts have total and active.
- **Nights:** 442, each with its stage timeline.

## Differences from the boards

- **117, placement:** the card sits under the morning briefing, above Three for Today. The board draws it first
  under the tab switch. It is not a My Focus card, so Edit cannot move or remove it.
- **117, the now label:** when a workout ends just before now, the label "now · 12:15" drops below the peak bubble
  so the two do not overlap. The board shows it only at the top.
- **118, 119, headline:** the line "in 5 workouts with distance · 7 workouts in all" sits under the kilometres,
  not beside them, on a phone's width.
- **120, the chart:** it is drawn for your latest workout with a distance or a peak, whichever sport it was. The
  board shows hikes.
- **121, What Came In Today:** it lists today's syncs. A workout synced yesterday evening showed there yesterday,
  not today. The board does not say.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 753 passed, 10 skipped (alpha.50: 759; the steps tests went with the steps).
  - **`motion.test.ts` (10, rewritten):** the measure; kilometres adding up and the highest peak; your usual by
    sport (9.4 km and 149 from the boards' values, nothing before 3, 9.6 with 3); the wording; the strip (last
    night from midnight, today's hike 10:05 to 12:10, 11.2 km, its curve and peak); stored local times; the week
    and last week; the month week by week (1–6 Dec 20.8 km in 3, 7–13 Dec 18.8 in 5, 14–20 Dec 20.6 in 5, 60.2 in
    all, checked by hand); By Sport with the same usual as the tiles.
  - **`hc-export.test.ts` (14):** steps left out whatever the export holds; stages stored once and undone; total
    calories joining stored workouts; the rest as in alpha.50, without steps.
  - **`healthconnect.test.ts` (21):** the skip reason for steps.
- **End-to-end:**
  - **`motion.spec.ts` (6, rewritten):**
    - board 117's tiles and strip;
    - one number and one usual on Today, Week, Month and By Sport, then all four in dark mode;
    - a day without distance (the peak and your usual peak);
    - before a workout today;
    - no watch;
    - a workout that ended just before the app opened: the now label, peak, kilometres and "later today" do not
      overlap (fixed clock at 12:15).
    - On every screen: axe, and a check that nothing is wider than the phone.
  - **`healthconnect.spec.ts`:** after a sync, What Came In Today and "Nothing to do outside the app"; Today in
    Motion from the synced workout (peak 165, beach volley) and night (6 h 30); What Came In Today gone after Undo.
  - **`hc-export.spec.ts`:** the Check step without steps (45 new values), and By Sport after the import.
  - **Fixed along the way:**
    - the month's red peak numbers failed contrast on a light day (axe); red text in the strip, the chart and the
      calendar now uses a darker red, and the dark theme a lighter one;
    - with a workout ending near now, the now label sat on the peak bubble and the line crossed the kilometres;
    - the week and month headline left a word alone on a second line.
- **Full Chromium run:** 313 of 314 on the final build.
  - **The one failure** was `science.spec.ts`'s chair-rise power test (code this build does not touch): the save
    read the form before the chair height reached it. It passed 4 of 4 when run again, and in the full run before.
    A timing race in that test, not fixed here.
  - **The full run before** (before the board's "workouts in all" wording) failed 3 onboarding tests: they list My
    Focus's cards, and Today in Motion now shows from day one. The test now leaves it out of My Focus's list and
    checks it shows.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 131.6 KB of 150; import worker 28.7 of 30 (alpha.50: 29.8, the steps code went); CSS 14.5
  of 15; activity CSS 1.5 of 2. The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.64–0.74 over 6 runs against the 0.85
  assertion (alpha.50: 0.72–0.79), with the same shell size; Lighthouse opens the welcome, which this build does not
  change. Rerun before production.

## Not built, not tested

- **Not built:**
  - the differences above;
  - steps of any kind: the app's sync does not read them;
  - distance or calories for the whole day, active time, activity levels, sitting time, heart rate outside
    workouts, Polar's daily goal: Health Connect has none of these from Polar Flow. By Sport lists them under "Not
    used".
- **Not tested:**
  - on a real phone, in the Android app: the sync was tested with the app's bridge stubbed, as before;
  - your real data through the screens: the counts above come from the reader on your computer, not from a phone;
  - a workout that runs past now (a phone clock behind the watch's): the strip draws it but its labels may crowd.
- **Android app:** unchanged at 1.0.3. No new permission is needed: the sync already brings distance, peak and
  average heart rate, calories and sleep stages.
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

- **Plain:** `release/mi-pwa-v1.10.0-alpha.51-staging.zip`, SHA-256 `5c67f7a231c2bb0c`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.51-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `7c7f356ae3328533`. The seed is the same as alpha.50's: 2 import batches, 55 values, no workouts or
  nights.
- **On the computer:** `src/import/sources/hc-steps.ts` moved to `release/_to_delete/` (deletion is not allowed in
  the folder).
- **Not committed.** Production waits for Nova's go.
