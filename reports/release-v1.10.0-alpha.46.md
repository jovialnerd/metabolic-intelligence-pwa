# Release v1.10.0-alpha.46 (staging only): fixes from the board audit

Date: 2026-12-20. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.45.

## Why

The audit of boards 68–116 against alpha.45 (`reports/audit-boards-68-116.md`) found two bugs in screens already in
staging. This build fixes those two and nothing else; the audit's other eleven findings stay open.

## What changed

| Finding | Before | Now |
|---|---|---|
| 1 Links that mean a tab (alpha.45 regression) | Since alpha.45 a bare `#/stack` or `#/train` opens on the profile's tab. Fifteen links still used it, so for Sport, Biomarkers and Coach profiles they opened Timing, Audit, Power, Workouts or Recovery | Each names its tab (list below). Only the bar, the Plan switch and You › Where each screen opens use the bare address, on purpose |
| 2 Hero look on a fresh start (since alpha.43) | The accent and hero card styles came with the first-days screens. Opening the Map or the check-in first, after the first week, showed the next best reading and first-node cards as plain cards and the Save buttons at normal size | The styles live in `src/screens/hero.css`, imported by each screen that shows them |

The fifteen links. Two of them (Insights' Superfoods & Supps and Item Explorer) were missing from the audit's list; a full search found them:

| Link | Now opens |
|---|---|
| Add › Your stack ("Change a dose or an item") | Stack › Builder |
| Inputs › Supplements, "Enter: Stack" | Stack › Builder |
| Inbox warning "Stack: n nutrients over their upper limit" | Stack › Builder |
| Weekly review, "Open Stack" on an upper-limit flag | Stack › Builder |
| Insights, Superfoods & Supps | Stack › Builder |
| Weekly review, "Plan next week" (two kinds of morning), "Set your week", "Change" | Training › Week |
| Today's training-day line | Training › Week |
| Insights, Training Protocol | Training › Week |
| Insight cards Aerobic Fitness, Training Week, Match Exposure | Training › Week |
| Insights, Item Explorer | Library › Ingredients |

Each now opens where it did before alpha.45; none goes anywhere new.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 721 passed, 10 skipped. New `links.test.ts` (3):
  - fails on any bare `#/stack`, `#/train` or `#/library` in the source outside the three allowed files;
  - checks the weekly review's, the insight cards' and Inputs' addresses.
  - `alerts.test.ts` and `review.test.ts` now expect the named tabs.
- **End-to-end, Chromium:** 291 of 291. `audit-probes.spec.ts` now has 7:
  - **links, by clicking, for a Biomarkers profile:** Add › Your stack, Inputs › Supplements, and the Insights links
    to Training Protocol, Superfoods & Supps and Item Explorer;
  - **links, for an athlete:** Today's training-day line;
  - **a fresh start after the first week:** the Map's next best reading has its 4 px accent border and tint, and the
    check-in's Save button is 52 px tall. On alpha.45 the card measured a 1 px border and no tint;
  - **the audit's earlier probes:** dark mode, a wide screen, offline, a goal change.
  - **Updated:** `alerts.spec.ts` (the warning's address) and `insights.spec.ts` (Training Protocol).
- **Links reached only by the guard test:** the Inbox warning and the weekly review's actions are checked in
  `links.test.ts` and the unit tests, not by clicking in a browser.
- **Data consistency across screens:** no data, calculation or screen content changed; only where links go and where
  one stylesheet loads.
- **Staging end-to-end:** 8 of 8.
- **Budget:**
  - app shell 149.1 KB of 150;
  - CSS 14.5 of 15;
  - the new hero CSS 0.6 of 2 KB.
  - The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.77–0.82 against the 0.85 assertion, the
  same range as alpha.44 and alpha.45 on this machine. Rerun before production.
- **Not run:**
  - **iPhone (WebKit):** still not run. Its download (cdn.playwright.dev) is blocked in this environment; it needs that
    host allowed, or a run on your computer.
  - **Real phone:** nothing tested on one.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.46-staging.zip`, SHA-256 `f633bcc96869a3ce`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.46-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `fc7d4d3ebad43ac4`.
- **Not committed.** Production waits for Nova's go.
