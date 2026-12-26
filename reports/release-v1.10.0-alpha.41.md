# Release v1.10.0-alpha.41 (staging only): Today So Far, and Cardio Load settings

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.40.

## Why

From the phone on 19 December, after a beach-volley match logged from Polar through Health Connect:

- At 18:25 the top of My Focus still showed the morning briefing, labelled "Game prep".
- Three for Today said 0 of 3 done.
- Cardio Load read 0, with Strain 0, Tolerance 12 and "Recovering". Polar showed 143, 43, 54 and "Maintaining".
- **The cause:** that install had no resting heart rate or weighting curve.
  - Health Connect does not carry Polar's Cardio Load, so the app works it out from the heart-rate curve and three
    settings.
  - Without the settings, every workout since the last Polar export counted as zero.
  - The older export sessions on the phone carried Polar's own number but not its physical settings: they were
    imported before alpha.35 started reading them.

## What changed

### Today So Far (board 116)

- **When it takes the top of My Focus:** once the day's main workout has ended (the longest of 30 minutes or more
  today), or from 18:00 on a day without one.
  - The card checks the time every minute, so it changes without a reload.
  - A paused morning (talk to someone) stays paused.
  - The Briefing tab keeps the morning briefing all day.
- **What the card shows:**
  - each workout that has ended, with its time and length;
  - its Cardio Load against this morning's range ("above today's range (60–100)"), or a link if it waits for the
    heart-rate settings;
  - "Rate it ›" until the workout is rated;
  - tonight's next step of the day plan and the lights-out time;
  - tomorrow's day type and the next match;
  - this morning's status, with a link to the morning briefing.
- **Labels:** after the match, "Match day · after the match". The morning briefing says "Match day" instead of
  "Game prep".

### Three for Today

- **The tick:** a workout of 20 minutes or more that has ended ticks the training action.
  - It only does this for train as planned, the key session or the match. It never ticks an easy session or rest.
  - The action says which workout ticked it.
- **Undo:** tapping Done undoes the tick, and an undone tick does not come back that day.
- **Counts:** the tick goes into the action log, so Week and Month count it.

### Cardio Load settings

- **Instead of a 0:** if any workout in the last 28 days has heart rate but no Cardio Load because a setting is
  missing, My Focus says so: "Cardio Load needs your heart-rate settings. N workouts in the last 28 days…".
  - It links to the settings instead of showing today's number, Strain, Tolerance and the status from part of the
    workouts.
  - Week says the same.
- **Links:** the workout page has "Set Heart-Rate Settings ›". `#/train/workouts/settings` opens Plan › Workouts at
  the Heart-Rate Settings card, with focus on it.
- **Label:** "Polar's status" is now "Load status · Polar's method", because the app works it out itself.
- **One range:** My Focus and Today So Far use the same function for today's range.

## How to fill in the settings on the phone

1. Plan › Workouts › Heart-Rate Settings (the last card).
2. Enter the maximum and resting heart rate shown on the watch under Settings › Physical settings.
3. Pick Curve A for Polar's male setting or Curve B for the female one, then Save.

Re-importing Polar's account export fills all three in as well.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 679 passed, 10 skipped. New `evening.test.ts` (9):
  - the morning and the evening, a short walk, the longest workout, yesterday's and removed workouts;
  - the tick rule;
  - workouts waiting for settings and the 28-day window;
  - today's range, the place in it and its wording.
- **End-to-end, Chromium:** 259 of 259. New `evening.spec.ts` (4):
  - Cardio Load asks for the settings; the workout's link opens the form; saving brings one number to My Focus and
    the workout;
  - a training day at 10:00 and at 15:30: the briefing, then Today So Far; the automatic tick and an undo that holds
    after a reload; the Briefing tab keeps the briefing;
  - a match day says "after the match", not "Game prep";
  - 17:59 against 18:30 without a workout.
  - Axe is clean in light and dark.
- **Test clock:** the e2e config now runs the browser and the test process in a fixed-offset zone that puts the time
  at about 10:00 on the UTC date, so the morning cards are on top at any hour the suite runs.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 149.4 KB of 150 (alpha.40: 148.7). CSS 14.4 of 15. The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance best 0.82 against the 0.85 assertion, the
  same as alpha.40 on this machine today. The start page measured is unchanged by this build. Rerun before
  production.

## Package

- `release/mi-pwa-v1.10.0-alpha.41-staging.zip` (plain), SHA-256 `ab265e5ca2c3a973`.
- `release/mi-pwa-v1.10.0-alpha.41-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `f95130fd394f4c02`.
- **Not committed.** Production waits for Nova's go.
