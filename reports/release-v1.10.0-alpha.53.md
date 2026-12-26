# Release v1.10.0-alpha.53 (staging only): swiping between days, weeks and months, and the week to share

Date: 2026-12-21. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.52.

## Why

Nova asked whether Today, Week and Month could swipe to the previous day, week or month, and for the findings first.
The findings (21 December): feasible in the app without a chart library; scroll snap for paging, `scrollsnapchange` in
Chrome with `scrollend` as the fallback (Safari has it from 26.2); vibration only in Chrome on Android, never on
iPhone; arrows and a spoken announcement as the non-swipe way (WCAG 2.2); the Android back gesture from the screen's
left edge as a constraint. Then Nova's go:

- "1. Build the Swiping to earlier days, weeks and months."
- "2. Keep the share card." Read as yes: the share card (board 128) is built. Nothing leaves the phone unless you tap
  Share and pick where it goes.

## What changed

| Screen | Now |
|---|---|
| Today › Today in Motion | A swipe to the right brings yesterday, then the days before; to the left, back towards today. Arrows under the title do the same. A past day is drawn whole, titled "Yesterday in Motion" or by its weekday ("Saturday in Motion"), with "No workout that day" and "asleep the night before" where they apply; your usual is as of that day. Two or more days back, "Back to today ›" |
| Today › Week | The same for weeks: "Last Week in Motion", then the weeks before, each with its own numbers, chart and tiles. "Share this week as a picture" under the card |
| Today › Month | The same for months |
| Today › Week › Share (board 128) | The week in view as a 1080-pixel square picture. Share opens the phone's share sheet with one PNG; with no share sheet, the picture is saved to downloads |
| Settings › Your App | "Vibrate on swipe", on by default |

- **How the swipe works** (`Pager` in `src/screens/Motion.tsx`):
  - each card is a row of three pages (before, this one, after) in a native horizontal scroller with scroll snap, one
    page per swipe;
  - where a swipe settles exactly on a page, it becomes the one in view, and the row re-centres on it with nothing
    moving;
  - `scrollend` tells when a swipe has settled where the browser has it, a pause in scrolling elsewhere;
  - the row stays on its page when the width changes (turning the phone);
  - only the page in view can be reached by keyboard and screen reader (`inert`); its height sets the row's.
- **How far back:** to the first stored workout or night (`firstDay`, `backTo`). The sync reaches 30 days back; older
  days come from imports.
- **Where it opens:** Today on today; the week and month still on last week or last month while this one has no
  workout yet (`startWeek`, `startMonth`), as in alpha.51–52.
- **The tick:** a short vibration when a swipe or an arrow lands on another page, in Chrome on Android and so in the
  Android app; iPhone browsers cannot vibrate (`src/today/haptics.ts`).
- **The share card** (`src/screens/share-card.ts`, `shareCardOf` in `src/today/motion.ts`): the week's numbers and dates
  only: span, kilometres or workouts, time moving, the highest peak, active kcal, each day's peak and average, its
  kilometres, rest days. No name, no health record, no link back. Drawn on a canvas on the phone.

## Differences from the findings and the boards

- **Dragging along the week's bars to scrub through its days:** not built. It would compete with the swipe on the
  same chart; tapping a day is not built either.
- **The arrows** sit on their own row under each card's title, with the period between them; board 127 had the time
  beside the title.
- **The share card** draws the bars of heart rate as board 128 did; a day with distance and no heart rate shows its
  kilometres as text.
- **The tick** also plays when an arrow lands on another page, not only after a swipe.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 760 passed, 10 skipped (alpha.52: 756).
  - **`motion.test.ts` (17):** how far back (by day, week, month; across a year); weeks and months by offset, with the
    same numbers as before for this week and this month; where they open; the share card's contents, and that it holds
    no source names or ids.
- **End-to-end:**
  - **`motion.spec.ts` (13), each with axe where it ends on a screen:**
    - swiping on Today with touch events: yesterday, its whole day and wording, the tick (once), only the page in view
      reachable; the arrows; back to today; no swipe past today;
    - the tick switched off in Settings › Your App: no vibration;
    - weeks and months: last week, back to the first stored workout and no further, last month;
    - nothing stored: nothing to swipe to;
    - sharing with no share sheet: a PNG, 1080 × 1080, saved; with a share sheet: one PNG handed over, nothing else;
    - the alpha.52 tests of the dial and the week, unchanged.
  - **Fixed along the way:**
    - a swipe's landing page came from the scroll offset, which a width change could throw: it now takes the page
      resting exactly at the row's edge, and the row stays on its page through a resize;
    - the period beside the title squeezed "Yesterday in Motion" onto two lines: the arrows moved to their own row;
    - the source line's test id appeared on every page: now on the page in view only.
- **Full Chromium run:** 321 of 321 on the final build.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 131.6 KB of 150; import worker 28.7 of 30; CSS 14.5 of 15; activity CSS 2.5 of a budget raised
  from 2.5 to 3 KB for the pager and the share screen. The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.59–0.76 over 6 runs against the 0.85
  assertion (alpha.52: 0.71–0.76); total blocking time went from 338 to 988 ms between runs with the machine's load.
  Lighthouse opens the welcome, which this build does not change. Rerun before production.

## Not built, not tested

- **Not built:**
  - the differences above;
  - Rhythm (124), and a new look for the month and By Sport;
  - the carried items: the two-week test on Plan's timeline, carbohydrate as g/kg, board 81's age bars, board 101's
    stepped cards, bedtime as a day-pairs condition.
- **Not tested:**
  - on a real phone: the swipe with a real finger, the tick, the share sheet, and the Android back gesture at the
    screen's edge. The tests use touch events from Chrome's own input and a stand-in for the share sheet and the
    vibration;
  - your real data through the swipe;
  - iPhone (WebKit): not run since alpha.28; its download (cdn.playwright.dev) is blocked here;
  - text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.53-staging.zip`, SHA-256 `cb4f27fd90dd80ea`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.53-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `c6338a87dd8938ec`. The seed is alpha.51's: no workouts or nights, so in a browser the dial shows its empty state
  and there is nothing to swipe to; the Android app's sync fills them.
- **Not committed.** Production waits for Nova's go.
