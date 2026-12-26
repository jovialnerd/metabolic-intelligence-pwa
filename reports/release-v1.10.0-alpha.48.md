# Release v1.10.0-alpha.48 (staging only): Insights on the day-pairs engine

Date: 2026-12-20. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.47.

## Why

alpha.47 put Today, Day pairs and Today › Week on one pattern engine. Insights › Cards' "Seen in Your Data" kept its
own rule (30 paired days and a correlation of 0.3 or more), so it could say something different. Nova decided
(2026-12-20): switch it to the same engine.

## What changed

- **Insights › Cards** shows one "Seen in Your Data" card, drawn by the same component as the Week's "One Pattern":
  the day-pairs line, "n of 5 · lined up, not proven" and a link to Day pairs. Before 14 mornings, or when nothing
  stands out, it says so in the Week's words.
- **The footer** says the pattern is the one Day pairs show (the last 14 mornings, the best 5 against the other 9). It
  no longer says "30 paired observations and a link of 0.3".
- **Removed:** `patterns()` in `src/insights/engine.ts`, with its two possible lines, after harder training days and
  after a later bedtime than usual, and the "n paired days · r = …" note with its source link. No correlation figure
  is shown anywhere now.
- **Rule pack:** its pattern thresholds are removed and it becomes 2026.12-4. Every insight card is unchanged.
- **Loading:** Insights loads the card with Day pairs' own chunk, so the insight cards' chunk (which Today also
  loads) does not carry the pairs engine.

## What this gives up

- **Bedtime against your usual, from the watch:** the old "later bedtime" line read it. Day pairs have no such
  condition; their sleep conditions are hours slept and the Lights out tick. Adding bedtime as a day-pairs condition is
  possible, but it is not in this build.
- **Training load as a number:** the old line correlated each day's load (effort × minutes) with the next morning's HRV.
  Day pairs ask only whether yesterday held a hard session (effort 7 or more).

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 731 passed, 10 skipped. The old engine's test (`insight-cards.test.ts`, "patterns seen in your data") is
  removed with the engine.
- **End-to-end, `pairs.spec.ts`:** Insights › Cards is now checked beside Today, Day pairs, What came before and the
  Week. It shows the same line, has no `pattern-…` card and no "r =", and passes axe. Also checked with months of
  older mornings, and before 14 mornings ("9 so far", as on the Week).
- **Full Chromium run:** 300 of 300, all on the first run.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 149.4 KB of 150 (unchanged); CSS 14.5 of 15; day pairs CSS 0.4 of 2 KB. The production build
  carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0; performance 0.74 in all three runs, against the 0.85 assertion (alpha.47: 0.72–0.82 over six). Rerun before production.

## Not built, not tested

- **Not built:** bedtime against your usual as a day-pairs condition (above).
- **Carried from alpha.47, still not built:**
  - the test as a row on Plan's timeline;
  - carbohydrate as g/kg;
  - board 81's age bars;
  - board 101's stepped cards;
  - the test in Insights' weekly review list.
- **Audit findings still open:** 4 and 6 to 12.
- **Not run:**
  - **iPhone (WebKit):** not run since alpha.28. Its download (cdn.playwright.dev) is blocked here; it needs that host
    allowed, or a run on your computer.
  - **Real phone:** nothing tested on one.
  - **Text at 200%:** not tested.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.48-staging.zip`, SHA-256 `41b391413a319eb9`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.48-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `1fdd9cfe7c189bf6`.
- **Not committed.** Production waits for Nova's go.
