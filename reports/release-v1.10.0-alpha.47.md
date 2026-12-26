# Release v1.10.0-alpha.47 (staging only): day pairs and the two-week test

Date: 2026-12-20. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.46.

## Why

The audit of boards 68–116 (`reports/audit-boards-68-116.md`) found Phase 2 not built (finding 3: boards 79–81) and
no two-week test (finding 5: Phase 5's "Patterns and tests", boards 93, 97, 101). The app already promised day pairs
"after 7 mornings" and nothing started. This build adds both.

## Decided with Nova (2026-12-20)

| Question | The design said | Decided |
|---|---|---|
| The pattern rule | Phase 2: the last 14 mornings, best 5 against the other 9. Phase 5: 7 days with a condition against 7 without | **Phase 2 only.** Phase 5's 7 + 7 is not used |
| What the pairs measure | Boards 79–81: jump height every morning. Phase 6 moved the quick jump to Monday and Thursday | **A daily measure leads:** morning HRV with a watch, otherwise energy. Jump height is a switch at the top for profiles that test it |
| One pattern or several | Today (board 93), Day pairs (board 80) and the Week (board 110) each showed a pattern | **One engine** (`src/today/pairs.ts`): the same pattern on Today, Day pairs and Today › Week. The Week's old 28-day energy pattern is removed |

## What changed

| Board | Now |
|---|---|
| 79 Yesterday → Today | A My Focus card, first for personal profiles (not the coach-only list). Last night's sleep and yesterday's doses, training and ticks, beside this morning's value and its 14-morning median. Below: the pattern line, the running test, or "n of 14 so far" |
| 80 Day pairs | `#/today/pairs`: the 14 mornings, best 5 marked in gold, chips for what came before each, the pattern on top |
| 81 What came before your best days | `#/today/before`: best against the others row by row, "Lined Up, Not Proven", your value beside the values for your age, "Test It for Two Weeks" |
| 93 Today · pattern card | The Yesterday → Today card carries the pattern line or the running test |
| 97 Plan · two-week test | A card at the top of Plan › Day while a test runs or waits to be read |
| 101 / 110 Today › Week | "One Pattern" now comes from the day-pairs engine, with the running test below it |
| 69, 75, 76 promises | My Focus's day-one count and the quick test said "day pairs start after 7 mornings". They now say day pairs line up each morning from day one and the pattern line comes after 14 mornings. The blueprint's "Your day pairs" row names the lead measure |

### The rule, exactly

- **Mornings:** the last 14 with the measure, within 90 days.
- **Best:** the 5 highest. A tie at the fifth brings its equals in; if that makes more than 7, or all 14 are alike
  (energy on a 1–5 scale can do this), no line is shown and the screen says the mornings were too alike.
- **A pattern:** a condition that came before every best morning, and before fewer than half of the other mornings
  where it was recorded (at least 5 of them). The widest gap wins; ties go sleep, doses, rest, Lights out,
  carbohydrate, protein. A second condition that came before all but one of the best is added as "also".
- **Conditions:** sleep 7 h 30 or more the night before; every dose Plan showed yesterday ticked; no hard session
  (effort 7 or more) yesterday; Lights out, Carbohydrate timed and Protein at four meals ticked yesterday.
- **Recorded only when recorded:** doses count only on days with at least one dose ticked; a hard session only once
  any effort has been logged; a tick only on days the action was shown. HRV against your band is shown in the table
  but is never a pattern (it is a state, not something you did).
- **Words:** "Your 5 best HRV mornings all followed nights of 7 h 30 or more. So did 1 of the other 9.", always with
  "lined up, not proven". Never "caused".

### The two-week test

- **Started** from What came before, on the pattern's condition. One at a time. A rest day is not offered as a test.
- **While it runs:** "Your Test · Day n of 14" on Plan › Day, Today › Week and Today. "Nothing is concluded before
  day 14." It can be stopped, with a second tap to confirm.
- **After day 14:** "Kept on n of the m days it was recorded", and the measure's middle value during the 14 days and
  in the 14 mornings before it. Nothing more: no "worked", no cause, no threshold of ours. It stays until you close it.

### Under 18 (board 115)

Sleep counts from 8 hours. Doses, carbohydrate and protein are left out of the chips, the rows, the pattern and the
tests. The blueprint's day-pairs row says "training and sleep".

### Speed

The first build of the pairs worked out the briefing and Plan's doses for all 91 days. With two years of daily data
Today's longest task was about 460 ms. Now only the mornings a screen reads in full get them: each measure's last 14,
today, and a running test's days. The others carry their value only, for the medians. Measured with the same data
afterwards: about 100 ms. A test with 70 older mornings checks that every screen still reads the last 14 in full.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 732 passed, 10 skipped.
  - **New `pairs.test.ts` (11):** board 80's 14 mornings give its line exactly (sleep, 5 of 5, 1 of 9, also every
    dose 4 of 5); board 81's rows exactly (sleep 7 h 55 against 7 h 01; doses 4 of 5 against 4 of 9; HRV in band 5
    of 5 against 5 of 9; a hard session 0 of 5 against 5 of 9); ties at the fifth; too alike; under 18; the test's
    days, its end and its result.
  - **Updated:** `focus.test.ts` (the new card and its one-time move into existing lists), `setup.rules.test.ts`,
    `firstdays.test.ts`; `phase6d.test.ts` lost the old Week pattern's test.
- **End-to-end, Chromium:** see the last line of this section. **New `pairs.spec.ts` (8):**
  - one pattern on Today, Day pairs, What came before and the Week, with axe on each;
  - the doses chip only on a day with a tick;
  - months of older mornings (70 more) change nothing;
  - the test started from the pattern, shown on Plan, the Week and Today, then stopped;
  - a finished test: what was kept and the middle values, then closed;
  - fewer than 14 mornings, with energy leading for a profile without a watch;
  - dark mode, and under 18 (no doses or food rows, sleep from 8 h);
  - the jump switch.
  - **Updated:** `focus.spec.ts` (the new card in My Focus's list, order and reset), `onboarding.spec.ts` (the new wording, and a new
    under-18 blueprint check).
- **Data consistency across screens:** the pattern, the test and its day are read from one engine and checked on
  every screen that shows them. Doses come from the same plan Plan › Day shows; sleep, HRV and its band from the
  same rows the briefing reads.
- **Staging end-to-end:** 8 of 8.
- **Budget:**
  - app shell 149.4 KB of 150 (alpha.46: 149.1);
  - CSS 14.5 of 15;
  - day pairs CSS 0.4 of 2 KB (new budget line).
  - The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.72–0.82 over six runs against the 0.85
  assertion (alpha.46: 0.77–0.82). To see whether that was this build, alpha.46's and alpha.47's staging packages ran
  side by side, alternating, on one plain local server: 0.60–0.66 and 0.58–0.66. No difference shows beyond this
  machine's noise. Rerun before production.
- **One flaky run:** the first full Chromium run had 1 failure, in `metabolism.spec.ts` (Categories Behind It). It
  passed alone and in the next full run (299 of 299). It touches nothing this build changed.
- **End-to-end result on the final build:** 300 of 300 (the 8 day-pairs tests and the new under-18 onboarding check included).

## Not built, not tested, and differences from the design

- **Not built:**
  - the test as a tagged row on Plan's day timeline (board 97): it is a card at the top of Plan › Day;
  - carbohydrate in g/kg (board 81): the app logs no daily grams, so the row is the "Carbohydrate timed" tick;
  - board 81's age bars: the age line from the category pages is used;
  - board 101's five stepped cards: the Week keeps board 110's one-screen layout;
  - Insights' weekly review list does not mention the test; Today › Week, the design's week review, does;
  - Phase 5's 7 + 7 rule, by decision.
- **Still separate:** Insights' "Seen in your data" keeps its own rule (30 paired days and a correlation). It was not
  part of "one pattern everywhere" (Week, Today, Day pairs) and can say something different. Tell me if it should go
  or use the same engine.
- **Limits worth knowing:**
  - with jump on Monday and Thursday, 14 jump days take about seven weeks;
  - the stack mode (core or full, with or without the NSF gate) is today's for past days; dated dose changes apply
    as of each day, as when Plan shows a past day;
  - a test's "before" mornings come from the 90 days the pairs look back; a test read long after it ended can show
    fewer than 14 before it (the card says how many).
- **Audit findings still open:** 4 (Phase 3's guided first week), 6 to 12. Finding 13's "7 against 14 mornings" is
  settled: 14.
- **Not run:**
  - **iPhone (WebKit):** not run since alpha.28. Its download (cdn.playwright.dev) is blocked here; it needs that host
    allowed, or a run on your computer.
  - **Real phone:** nothing tested on one.
  - **Text at 200%:** not tested.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.47-staging.zip`, SHA-256 `610540e5bc726f14`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.47-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `7e013b06ba28216b`.
- **Not committed.** Production waits for Nova's go.
