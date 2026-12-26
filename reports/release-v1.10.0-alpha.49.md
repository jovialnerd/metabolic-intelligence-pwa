# Release v1.10.0-alpha.49 (staging only): the guided first week and Do Next

Date: 2026-12-21. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.48.

## Why

The audit of boards 68–116 (`reports/audit-boards-68-116.md`) found:

- **Finding 4:** Phase 3, the guided first week (boards 82–85), was not built beyond day one.
- **Finding 6:** the next best reading was only on Map. Today had no Do Next card (board 93), and Add opened on the
  check-in instead of the next best reading (board 94).

## Decided

- **Day 7 is your first week, not a first pattern.** Board 85 shows a pattern after 7 mornings, but the pattern rule
  is 14 mornings (decided with Nova on 2026-12-20). I proposed showing day 7 as progress toward 14 mornings, so day 7
  shows the mornings so far and how many are left. Nova's "Ready for the guided first week plus Do Next" was taken as
  agreement.

## What changed

| Board | Now |
|---|---|
| 82 Your First Week | From the first reading, or from day 2, My Focus's blueprint card gives way to a seven-step list. Today's step is highlighted, with its button below. The quick test card stays under it. A coach-only setup keeps the blueprint |
| 83 Day 1 · first category | `#/today/first/1`: the category page of your first reading, with "Day 1 done" on top, the next day's step under the markers, and Back to Today. Before any reading, it points to the quick test |
| 84 Day 2 · first age comparison | `#/today/first/2`: the first bars' marker beside the value at 25 and for your age, worded as the board does, with the study and the category's foods and supplements one tap away. Without a reading it says what is needed, with Add It |
| 85 Day 7 | `#/today/first/7`: the first week. It shows the last seven mornings of the day pairs' lead measure (HRV with a watch, energy without), how many are left to 14, and the baselines. Without a watch it shows what a watch adds |
| 93 Do Next | A My Focus card after Yesterday → Today, with your next best reading worked out exactly as Map › your capacity does it |
| 94 Add | The sheet opens on the same next best reading, with Start; the morning check-in follows it |

### The steps

| Day | With a watch | Without | Ticks when |
|---|---|---|---|
| 1 | First category filled | the same | a first reading (a night, or the quick test) exists |
| 2 | First age comparison | the same | day 2's screen was opened with a reading to compare |
| 3 | Third night: your 7-day HRV starts | Third check-in | 3 nights / 3 check-ins |
| 4 | Your usual diet | the same | a usual diet is stored |
| 5 | Fifth night: your usual range builds, n of 14 | The quick test's second reading | 5 nights / 2 test days since setup |
| 6 | Your stack (not under 18) | the same | a stack choice, a dated dose change or a dose ticked |
| 7 | Your first week | the same | day 7's screen was opened on day 7 or later |

- **Today's step:** the first step not done whose day has come and that has something to do. Steps that only wait for
  nights are never today's step.
- **Done steps** show their day and a tick. Due steps not done show "Open ›", or "Waits for nights" for a night's
  step. Later steps show their minutes.

### Do Next and Add

- **Source:** `src/health/use-next-best.ts` reads the same rows, science pack, capacity and rule (`nextBest`) as Map ›
  your capacity, so the three name the same reading. A test checks this before and after the reading is added.
- **The first node:** with nothing behind the capacity measured and no quick test yet, Do Next and Add both lead with
  the quick test, as the Map's first node does. In the first week Do Next stays out then, because the list's step 1 is
  the same thing.
- **No next best reading:** a coach-only or kept setup has none, so there is no Do Next and the check-in leads Add as
  before.
- **Saved card lists** get Do Next once, after Yesterday → Today. Coach-only lists do not.
- **The Add sheet** fetches the science pack when it is preloaded, a few seconds after start, so the next best reading
  is usually there when it opens. If it arrives later, it takes the focus then.

## Differences from the boards

- **Day 7 (board 85):** no first pattern after 7 mornings, by decision (above). The "after a hard session" split is
  not shown either: it would be a second pattern engine.
- **The watch's steps 3 and 5 (board 82):** the board's "band set at 5 nights" and "readiness verdict" predate Phase
  6's rule, which the briefing follows: the 7-day HRV from 3 nights in 7, and your usual range from 14 nights. Day 5
  says the range builds; the status comes at 14 nights, after the first week.
- **Day 1 (board 83):** the full category page carries the banner, so it is longer than the board's screen. The
  next-day card sits under the markers, not at the very end.
- **Day 2 (board 84):** an age the study's bands do not reach (under 25 for Voss 2015) is compared with the nearest
  band, and the line says so.
- **Do Next (board 93):** the board's "Home · 1 of 1" count is not shown. The why-line is the Map's reasons in one
  line ("Measures Athletic Drive directly · a home or field test · published values for your age") rather than the
  board's "The easiest reading that tells Athletic Drive the most", which is not true of every pick.
- **Under 18:** six steps; there is no other step in the stack's place.
- **Readiness card on boards 82 and 85:** not repeated; Today's briefing already sits on top.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 740 passed, 10 skipped.
  - **New `first-week.test.ts` (8):** the steps with and without a watch and under 18; today's step; board 84's line
    exactly ("17.3 ms above the value for 55–64, and 3.3 ms below the value at 25."); day 7's words; the first
    bars' metrics against the science pack.
  - **Updated:** `focus.test.ts` (Do Next's one-time move, never into a coach-only list) and `setup.rules.test.ts`
    (Do Next follows Yesterday → Today in every personal list).
- **End-to-end, new `first-week.spec.ts` (8):**
  - day 2 from the list to board 84's numbers, and the step ticks;
  - day 1 from the blueprint to the first reading's category page;
  - no watch to day 7;
  - day 7 with a watch in dark mode;
  - under 18;
  - coach only;
  - Do Next, Add and Map naming the same reading, before and after it is added;
  - the first node.
  - axe on each new screen.
- **Updated:** `focus.spec.ts` (the list has one more card; without a setup Do Next draws nothing) and
  `onboarding.spec.ts` (6 cards from the picks; Do Next is left out of the on-screen comparison because whether it
  draws depends on the data).
- **Full Chromium run:** 308 of 308 on the final build. An earlier full run had 1 failure in `markers.spec.ts` (a calendar age of 59 against 60) while the clock crossed midnight UTC. It passed alone and in the final run, and it touches nothing this build changed.
- **Staging end-to-end:** 8 of 8.
- **Budget:**
  - app shell 149.7 KB of 150 (alpha.48: 149.4). Only 0.3 KB is left, so the next build that adds to the shell needs
    to make room;
  - CSS 14.5 of 15;
  - first week CSS 0.7 of 2 KB (new budget line).
  - The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.72–0.81 against the 0.85 assertion,
  inside the range of earlier builds. Rerun before production.

## Not built, not tested

- **Not built:** the differences above.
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

- **Plain:** `release/mi-pwa-v1.10.0-alpha.49-staging.zip`, SHA-256 `de2b5674d8a41c17`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.49-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `8b36e47ac76e6911`.
- **Not committed.** Production waits for Nova's go.
