# Release v1.10.0-alpha.54 (staging only): Cardio Load Buildup and the new Cardio Load card

Date: 2026-12-21. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.53.

## Why

Nova sent a restyled "Cardio load buildup" and six Polar Flow screens of its swipeable daily Cardio Load, and asked for
an assessment and drafts. The assessment and boards 129–134 are on the design page (Phase 7, "Cardio Load · drafts").
Then Nova's choices: "1. Draft A; 2. Polar Fixed; 3. Tolerance Band - ON 4. New My Focus Card".

## What changed

| Screen | Now |
|---|---|
| Today › Cardio Load Buildup (new, boards 129–131, 134) | Each day's Cardio Load as a stem, Strain and Tolerance as lines, the band where Maintaining and Productive fall, months and weeks; the days move under a fixed line two thirds across. Under the line: the date, the word and its meaning, Cardio Load, Strain and Tolerance, and the day's workouts with Polar's five steps |
| Today › My Focus › Cardio Load (board 133) | The word as a pill, today so far, today's range as a bar with today's mark, "Today so far is in it", the last 28 days small, Strain and Tolerance, "Cardio Load Buildup ›". The card opens the Buildup (it opened Plan › Workouts) |
| Today › Week | "Cardio Load Buildup ›" at the end of the Cardio Load line |
| Plan › Workouts | "Cardio Load Buildup: your load day by day ›" under the title, once a workout has a load |

- **The chart** (`CardioPlot`, `src/screens/cardio-chart.tsx`):
  - stems for each day's load; Strain (7 days) purple and Tolerance (28 days) teal;
  - the band round Tolerance: Maintaining from 0.8 to 1.0 of it, Productive from 1.0 to 1.3, lighter and darker;
  - the first of each month as a dashed line, named under the axis with its year, as on Polar;
  - each week, Monday to Sunday, as a bar coloured by its last day's word, with a key under the chart;
  - lines and band only through days that have a word (3 workouts with a load in 28 days).
- **Polar's fixed scale:** 0 to 300 in steps of 60. If a day of the history is above 300, the top goes to the next
  hundred (`fixedTop`), so no stem is ever cut and the scale never moves while you swipe.
- **The line and the swipe** (`src/screens/CardioBuildup.tsx`):
  - the line stays two thirds across; 35 days fit across, as on Polar's screen;
  - the days sit in a native horizontal scroller with one snap point per day, so a swipe settles on a day;
  - the values under the chart follow the line while the days move; when they settle, the tick plays (Settings ›
    Your App › Vibrate on swipe, Android only) and a polite live region reads the date, the load and the word;
  - arrows step a day; the strip is a slider for the keyboard (← →, Page Up and Down for a week, Home and End), and
    quick presses add up;
  - days after today are hatched, "still to come"; two years back at most; the day under the line is kept while you
    open a workout and come back.
- **The same numbers everywhere:** `cardioDays` (`src/train/cardio.ts`) works out each day with the same sums in the
  same order as `strainTolerance`, which My Focus, Week and Workouts use. `stepFor` gives a workout's step as Workouts
  does. The tests check this day by day.
- **Waiting states:**
  - fewer than 3 workouts in 28 days: "Not enough yet", "1 so far", stems only (board 134);
  - workouts waiting for the heart-rate settings: a notice with the settings link, stems only;
  - no workout with a load: a notice with the settings link, no chart.
- **Wording:** no ratio, score, forecast or target; the band is labelled "Band: Maintaining to Productive"; no word
  is called good or bad; no claim about injury, illness or risk (checked by the tests).

## Differences from the boards

- **No cut stems:** with the fixed scale chosen, board 131's cut and labelled stem never happens.
- **Month names carry the year** ("December 2026"), as on Polar; the boards showed the month alone.
- **Lines and band only through days with a word,** so a long break or your first weeks show stems alone; board 130
  drew the lines through the break.
- **Two years back at most,** to keep the strip light on an older phone.
- **Sport icons by the workout's name** (hiking, ball games, running, cycling, strength, intervals, swimming), a
  pulse otherwise. Polar's own sport numbers without a name show the pulse.
- **The hint** reads "Swipe: the days move under the line" (the boards' longer hint wrapped onto two lines).
- **The My Focus card** keeps today's range sentence (now ending "Today so far is in it", "above it" or "below it")
  and shows Strain and Tolerance as one line. Its 28 days sit on the same fixed scale, so the stems are short; the
  boards drew them taller on a scale fitted to the lines.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 764 passed, 10 skipped (alpha.53: 760).
  - **`cardio.test.ts` (+4):** every day of 300 made-up days (busy weeks, a break, big days, a removed row, a workout
    without a load) equal to `strainTolerance` that day: load, Strain, Tolerance, word and session count, with all
    five words seen; removed rows and load-less workouts left out; the fixed scale (300, then the next hundred); each
    workout's step as Workouts gives it.
- **End-to-end:**
  - **`cardio-buildup.spec.ts` (4), new:**
    - the card's numbers (64, Productive, Strain 35, Tolerance 30, the range bar) and the Buildup's for today: the same;
      the three workouts in order with their steps and five dots; the axis 0 to 300; the line between 64% and 68%
      across; nothing scrolls the page sideways; no risk words; a workout opens its page and coming back keeps the day;
    - the arrows, the keys (Home, End, Page Up, four quick → presses) and a touch swipe: the date, word, values,
      aria value and announcement follow; yesterday reads Maintaining with Strain 26 and Tolerance 30; the first day
      reads "Not enough yet, 1 so far"; the tick plays;
    - axe in light and dark on the whole screen; Week's and Workouts' links lead here;
    - with no workouts: the notice and the settings link, no chart.
  - **`cardio.spec.ts`:** the card's range sentence and word pill; the card opens the Buildup with the same numbers;
    Week's line agrees; Workouts unchanged.
  - **`evening.spec.ts`:** after the settings are saved, the card shows today's number and "Needs 3 workouts in 28
    days" for the word (one workout).
  - Run 3 times in a row: 15 of 15.
- **Full Chromium run:** 325 of 325.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 132.2 KB of 150; import worker 28.7 of 30; CSS 14.5 of 15; activity CSS 2.5 of 3; the new
  `cardio load CSS` line 1.9 of 2.5 KB. The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.62–0.71 over 3 runs against the 0.85
  assertion (alpha.53: 0.59–0.76). Lighthouse opens the welcome, which this build does not change. Rerun before
  production.

## Not built, not tested

- **Not built:**
  - the differences above;
  - Rhythm (124), and a new look for the month and By Sport;
  - the carried items: the two-week test on Plan's timeline, carbohydrate as g/kg, board 81's age bars, board 101's
    stepped cards, bedtime as a day-pairs condition.
- **Not tested:**
  - on a real phone: the swipe with a real finger, a fling across many days, the tick, and the Android back gesture at
    the screen's left edge beside the strip. The tests use touch events from Chrome's own input and a stand-in for the
    vibration;
  - your real data on the Buildup;
  - more than a few months of history: the strip holds up to 730 days, each a snap point; the tests use 39;
  - iPhone (WebKit): not run since alpha.28; its download (cdn.playwright.dev) is blocked here;
  - text at 200%.
- **Audit findings still open:** 7 to 12.

## On staging

- The staging seed (alpha.51's) has no workouts, so in a desktop browser the Buildup shows its notice and the card
  its setup state.
- In the Android app, workouts come through Health Connect with their heart rate. Polar does not send its own Cardio
  Load there, so the app works it out from heart rate; that needs resting and maximum heart rate and the weighting
  curve, taken from Polar's account export if you import it, otherwise typed on Plan › Workouts.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.54-staging.zip`, SHA-256 `fd272a6b670083da`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.54-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `ec7d821654a9ae69`.
- **Not committed.** Production waits for Nova's go.
