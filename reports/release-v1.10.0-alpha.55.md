# Release v1.10.0-alpha.55 (staging only): the frame on Today, and the dial and Cardio Load without legends

Date: 2026-12-22. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.54.

## Why

Nova sent mock-ups of Today in Motion and Cardio Load Buildup in one "instrument" look, and asked for no legend on
Cardio Load. The assessment and boards 135–138 are on the design page (Phase 7, "The instrument look · drafts"). Then
Nova's choices of 22 December:

- "The frame: on every Today card."
- "The dial's legend: removed and moved behind the ⓘ."
- "The My Focus Cardio Load card: same the legend is removed and moved behind the ⓘ and also gets the frame."

Cardio Load Buildup is one of Today's screens, so it has the frame, and boards 137 and 138 (no key, the ⓘ) are built.

## What changed

| Screen | Now |
|---|---|
| Every card on Today, Week, Month and Today's own screens | The frame: a coral-to-slate edge, a faint grid, four corner marks; light and dark |
| Today › Today in Motion (boards 135, 136) | No legend; an ⓘ beside the title opens "What the dial shows". A bezel with a tick each hour. Workouts with square ends and thin five-minute spikes. A bar in the third tile with two or more workouts. Rounded-square arrows; a soft glow in dark |
| Today › Week, Month | The frame and the rounded-square arrows; their legends unchanged |
| Today › Cardio Load Buildup (boards 137, 138) | No key and no swipe hint; the chart's title row has an ⓘ and the arrows; dots on the stems' heads; the line's dots glow; one line per value |
| Today › My Focus › Cardio Load | The frame; the range's reason and the word's meaning in its ⓘ; Strain and Tolerance beside their colours |

- **The frame** (`src/styles.css`): `.screen--today .card::before` draws the edge (a gradient masked to a 1.5-pixel
  ring), `::after` the grid and the corner marks behind the card's content. No card's markup changes; neither takes
  taps. The grid is faint enough to keep text contrast (axe checks every Today screen in both themes).
- **The ⓘ sheets** (`src/ui/InfoSheet.tsx`, `src/ui/info-sheet.css`): the browser's own modal dialog. Focus stays in it;
  Escape, the Android back gesture, a tap outside and Close shut it and give focus back to the ⓘ.
  - Today in Motion: the 24 hours, the outer ring (workouts, spikes, the peak's heart), the inner ring with the four
    stage colours, the middle, your usual, and where it comes from.
  - Cardio Load Buildup: each day's load and the five dots, Strain, Tolerance, the band ("Not a target."), the five
    words with their colours and meanings, and the method.
  - My Focus · Cardio Load: today so far; today's range and how it is set, with "Today:" and today's reason; then the
    same marks and words as the Buildup's.
- **The dial:**
  - a bezel round the rings with 24 ticks, the four at 00, 06, 12 and 18 longer;
  - workout arcs end square, and spikes are 1.6 pixels with square ends, one for every five minutes, as before. A
    10-minute workout was a round blob 15 pixels long; it is now a notch with two spikes;
  - with two or more workouts, the third tile's bar has a segment for each, in the outer ring's colour.
- **The My Focus card** is a section with one link stretched over it ("Cardio Load Buildup ›"), so the ⓘ is a button of
  its own and not inside a link. A tap anywhere else on the card still opens the Buildup.
- **Fixed: a swipe row moved by itself** (`src/ui/hands.ts`, in alpha.53 and alpha.54). Today, Week and Month in
  Motion, and the Buildup's strip, took any settled scroll as a choice. A scroll the browser made by itself (found here
  with a full-page capture, which resets inner scrollers) landed Today in Motion on yesterday. A landing now counts only
  within 1.5 seconds of a touch, a pointer press, a wheel turn or a key on the row, or its own arrows; otherwise the row
  goes back where it was.

## Differences from the boards

- **The frame is on every Today card,** by Nova's choice, not only the two instrument screens of boards 135 and 137.
- **Week's and Month's legends stay;** only the dial's and Cardio Load's were asked to go.
- **Each card has its own frame;** board 137 framed the whole Buildup as one panel.
- **The Buildup's ⓘ sits in the chart's title row,** not in the crumb bar as on board 137.
- **The My Focus card keeps one sentence for today's range** ("Today's range: 45–75, medium for you. Today so far is in
  it."); the reason moved into the ⓘ.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 764 passed, 10 skipped (unchanged).
- **End-to-end:**
  - **`frame.spec.ts` (2), new:** every visible card on Today, Week, Month and Cardio Load Buildup has the edge and the
    grid with its corner marks, in light and dark; none on Plan; nothing wider than the phone.
  - **`motion.spec.ts` (+2):** the dial without a legend: 24 ticks (4 long), square ends, the third tile's bar with two
    workouts, the ⓘ with every entry, axe with it open, Escape closes it and focus returns, one ⓘ (the page in view);
    a scroll the person did not make (and a full-page capture) keeps Today in view, and the arrow still moves it.
  - **`cardio-buildup.spec.ts` (+2):** no key and no hint on the screen; a dot on each of the 20 stems; one-line values;
    the sheet with every mark and word, axe with it open, closed by Close, Escape and a tap outside, focus back; no
    risk words. The scroll guard on the strip, and the person's own key still moves it.
  - **`cardio.spec.ts`:** the card's range sentence, word, Strain and Tolerance; its ⓘ holds today's reason and the
    word's meaning; Escape closes it and focus returns.
  - The alpha.53 swipe tests (touch, arrows, the tick) pass with the guard.
- **Full Chromium run:** 329 of 329, then `frame.spec.ts` 2 of 2 (added after the run began): 331 in all.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 132.2 KB of 150; CSS 14.8 of 15 (alpha.54: 14.5); activity CSS 2.7 of 3; cardio load CSS 2.2
  of 2.5; the new `info sheet CSS` line 0.7 of 1 KB. The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.74–0.79 over 3 runs against the 0.85
  assertion (alpha.54: 0.62–0.71); total blocking time 228–362 ms. Lighthouse opens the welcome, which this build does
  not change. Rerun before production.

## Not built, not tested

- **Not built:**
  - the differences above;
  - Rhythm (124), and a new look for the month and By Sport;
  - the carried items: the two-week test on Plan's timeline, carbohydrate as g/kg, board 81's age bars, board 101's
    stepped cards, bedtime as a day-pairs condition.
- **Not tested:**
  - on a real phone: the frame on an older screen, the sheet with the Android back gesture, a swipe with a real finger
    after the guard (the tests use Chrome's own touch events), and TalkBack's scroll actions on the swipe rows (the
    arrows remain for them);
  - your real data;
  - iPhone (WebKit): not run since alpha.28; its download (cdn.playwright.dev) is blocked here. Safari's `<dialog>` and
    `mask-composite` are supported from 15.4, but unchecked here;
  - text at 200%.
- **Main CSS is 14.8 of its 15 KB budget:** the next change to shared styles will need room found or the budget raised.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.55-staging.zip`, SHA-256 `b3669bd0c0b79984`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.55-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `11c080ed4908334d`.
- **Not committed.** Production waits for Nova's go.
