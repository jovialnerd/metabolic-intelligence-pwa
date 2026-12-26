# Release v1.10.0-alpha.52 (staging only): Today's 24-hour dial and the week's chart

Date: 2026-12-21. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.51.

## Why

Nova found Today and the week "not quite to visibility and user experience today's standards" and sent a restyled Last
Week in Motion as a reference. Drafts were drawn on the design page (boards 122–128) and Nova chose on 21 December:

- **Today: the 24-hour dial** (board 127): "Let's keep the Today By 24-hour dial".
- **The week: the Pulse chart, revised** (boards 122, 123): "the vertical bar-heart combination looks like a pennis. Be
  careful with extra creativity:) the heart icon could be on the top of the bar outside of it." The bars are now plain,
  with the heart and its value above the bar, apart from it, and no dot.
- **Go:** "Yes it's good to go now."
- **The new look:** on these two cards only, as recommended; Nova did not say otherwise.
- **Share card (128):** not built. Nova's "Yes" came with the go for the build and the swipe question; it is the one part
  that sends anything off the phone, so it waits for a clear yes.

## What changed

| Board | Now |
|---|---|
| 127 Today · Today in Motion | A 24-hour dial, midnight at the top. Inner ring: last night by stage. Outer ring: the day's workouts, heart rate as spikes, a heart at each workout's peak, the day's highest peak by number; the rest of the day hatched; a hand at now. The day's number in the middle (kilometres, the peak in bpm, or last night's sleep before a workout). Under the dial, a pill with the difference from your usual, opening By Sport. Three tiles with a small picture each: calories (in all and active), last night (by stage), the workout (average to peak) |
| 122, 123 The week | A labelled heart-rate scale in steps of 20 bpm. Each day with a workout: a plain bar from the average to the peak of its highest-peak workout, the heart and the peak's value above the bar, your usual peak dashed. A distance lane above only in a week with distance. Each day's time moving, or "rest". The headline is the kilometres, or the workouts when none has distance; the line under it says what happened. Tiles: the longest and the highest peak, each beside your usual; active kcal by day; time by sport; sleep by night. No zero tile |

- **One rule, as before:** the numbers come from alpha.51's functions (`leadOf`, `usualOf`, `weekMotion`, `dayStrip`).
  New pure helpers in `src/today/motion.ts`: `fiveMinute` (heart rate in 5-minute steps keeping each step's highest),
  `dayPulse` (the day's highest-peak workout with its average) and `pulseScale` (the week's scale).
- **The peak's number** (`peakLabel` in `src/screens/Motion.tsx`): tried outward, above, below, then inward of its
  heart; the first place on the card that touches no spike wins.
- **The look:** the two cards have their own surface, a warm glow in light and dark glass in dark, and a glow on the
  data in dark only. The colours use `light-dark()`; the build turns it into variables, which the app's colour scheme
  already sets.
- **Removed:** the 24-hour strip and its tiles (alpha.51), the week's Sleep, Night by Night card (now a tile) and its
  zero-distance tile.

## Differences from the boards

- **127, the hand:** no "now 12:40" label beside it; the time is in the card's header ("so far · 12:40").
- **127, the difference from your usual:** in a pill under the dial, in full ("1.8 km more than your usual hike, 9.4"),
  not shortened in the middle.
- **127, the middle:** the sport only ("Hiking"), not "Hiking · peak 141": the peak is at its heart and in the workout
  tile.
- **127, last night:** the inner ring starts at midnight, so a bedtime of 23:52 shows from 00:00; the sleep tile gives
  "23:52 to 07:10".
- **127, a workout without heart rate:** its arc only, no spikes and no heart.
- **122, 123, under each day:** the time moving only, without a sport icon: the app has no icon per sport.
- **122, 123, tiles:** up to five (longest, highest peak, kcal, time, sleep); with an odd number the last spans the
  row. Board 123 drew two.
- **The week's list of workouts** stays below the card, as in alpha.51.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 756 passed, 10 skipped (alpha.51: 753).
  - **`motion.test.ts` (13):** adds 5-minute heart rate keeping the peak; the day's highest-peak workout, with and
    without an average; the scale for the reference week (100 to 180), for one match (120 to 180) and at the floor
    (40).
- **End-to-end:**
  - **`motion.spec.ts` (7, rewritten), each with axe and a width check:**
    - the dial at 12:40: the number, the pill and its link, the three tiles, the peak, the spoken description, one REM
      arc, the hand and the hatched rest of the day; light and dark;
    - one number and one usual on Today, the week, the month and By Sport; the week's lanes, tiles and no "0.0 km";
      all four screens again in dark;
    - a day without distance: the peak in the middle and its usual; the week without a distance lane when no workout
      this week has distance;
    - two workouts today: both on the ring, the kilometres in the middle, 3 h 57 and the highest peak in the tile;
    - the morning before a workout (07:42): last night in the middle, "No workout yet today";
    - no watch: an empty dial, no hand, "Comes with a watch";
    - a peak at the dial's edge (06:00): its number above the heart, on the card, touching no spike.
  - **`healthconnect.spec.ts`:** the dial after a sync (165 bpm, Beach volley, your usual not yet).
  - **Fixed along the way:**
    - the peak's number at the dial's edge ran off the card, then sat on the spikes: it now moves above the heart;
    - the week's top kilometre value touched its lane title, and the units sat on the scale: titles now carry the unit;
    - the activity styles went over 2 KB: unused rules removed, `light-dark()` used, budget raised to 2.5 KB.
- **Full Chromium run:** 315 of 315 on the final build.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 131.6 KB of 150; import worker 28.7 of 30; CSS 14.5 of 15; activity CSS 2.2 of 2.5 (raised
  from 2, as above). The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.71–0.76 over 3 runs against the 0.85
  assertion (alpha.51: 0.64–0.74). Lighthouse opens the welcome, which this build does not change. Rerun before
  production.

## Not built, not tested

- **Not built:**
  - the differences above;
  - swiping to earlier days, weeks and months: findings given to Nova on 21 December, waiting for a decision;
  - the share card (128): waiting for a clear yes;
  - Rhythm (124), and a new look for the month and By Sport;
  - the carried items: the two-week test on Plan's timeline, carbohydrate as g/kg, board 81's age bars, board 101's
    stepped cards, bedtime as a day-pairs condition.
- **Not tested:**
  - on a real phone, in the Android app: the sync is tested with the app's bridge stubbed;
  - your real data through the dial and the week;
  - iPhone (WebKit): not run since alpha.28; its download (cdn.playwright.dev) is blocked here;
  - text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.52-staging.zip`, SHA-256 `47a1591320983f54`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.52-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `8096dcb874ce44d9`. The seed is alpha.51's: no workouts or nights, so in a browser the dial shows its empty state;
  the Android app's sync fills it.
- **Not committed.** Production waits for Nova's go.
