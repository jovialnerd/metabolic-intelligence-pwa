# Release v1.10.0-alpha.44 (staging only): navigation build 4, Search, Calm mode, Inbox, the rail

Date: 2026-12-20. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.43.

## Why

Phase 5 build 4 of the design page: "Search over the data pack; Calm mode; a side rail on wide screens. Measure
against today's build: time to a first check-in, taps to log a lab, how many open the Map each week, day-7 and day-30
return." Boards 98 (Search and ask), 99 (You, with Calm mode), 100 (Inbox) and 101 (four-week consistency). With it,
all four navigation builds of Phase 5 are in staging.

## What changed

| Board | Before | Now |
|---|---|---|
| 98 Search and ask | Only Library's ingredient filter | A search button in the header of Today, Plan, Map and Library (and on the rail). It searches your data, the Map's categories, the Library and the evidence ledger's studies on this phone, with All, Yours, Library and Studies chips. When the words name an ingredient, an answer card from the data pack: verdict, qualifying studies out of those screened, best grade and its categories with the reason, upper limit, timing, what to check it with, and links to the Library and the Map |
| 99 You › Your App | No Calm mode | Calm mode: hides the daily scores (the briefing's numbers, Readiness, Night Signals, Cardio Load) and shows Your Four Weeks instead, with no "weeks in a row". Quiet hours, on from 22:00 to 07:00, with the times to change |
| 100 Inbox | One list; the bell counted every row | Grouped by time scale: Warnings, Today, This Week, Long Term. Warnings always light the bell; reminders at most two a day and not in quiet hours; the rest wait in Inbox. The header says how many are new |
| 101 Four weeks | "N weeks in a row" on Week | Your Four Weeks on Today › Week: days on plan, check-ins and workouts in each of the last four weeks |
| Wide screens | A bottom bar of five | A side rail: Add on top, then Today, Plan, Map, Library, Insights and Search |
| Measure | Briefing use only | Data › Your Use of the App: first opened, time to a first check-in, opened on day 7 and day 30, Map opens this week and last, taps to log a lab panel. Counted on this phone only |

- **As built, beside the boards:**
  - Calm mode leaves the briefing's status word, guardrails, values to watch and staff cards on screen.
  - Calm mode and quiet hours are kept on this device, like Light or Dark.
  - Taps to log a lab are counted from opening the lab panel's form to saving it.
  - Data & backup now loads on first visit.
- **Not in this build:**
  - questions in your own words (the Android app first);
  - the glanceables of board 102;
  - Phase 4's leftovers:
    - the next best reading;
    - tailored Markers and Library;
    - coach mode, See it as, and the coach evidence view;
    - You › Where each tab opens.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 705 passed, 10 skipped.
  - New `search.test.ts` (9):
    - words without case, accents or punctuation, and the ranking;
    - the magnesium answer card checked line by line against the data pack;
    - markers with and without a reading, the stack, categories, systems, foods, studies, and study titles.
  - New `build4.test.ts` (7):
    - quiet hours past midnight;
    - the bell's two reminders a day, kept through the day, dark for reminders in quiet hours;
    - the four weeks;
    - what the build measures.
- **End-to-end, Chromium:** 279 of 279. New `build4.spec.ts` (6):
  - search from every header, the chips, the answer card's links, Add on a marker with no reading, your own value, nothing
    found;
  - Calm mode on and off, kept after a reload;
  - Inbox's groups, and the bell at 10:00, at 23:30, with quiet hours off and from 21:00;
  - the rail on a 1280 px screen, and the bottom bar on a phone;
  - Map opens and lab taps in Data.
  - Axe is clean on Search, You and Inbox.
- **Older tests updated** (3 files):
  - the bell's label says "new";
  - the bell matches the rows that light it, not every row;
  - the accessibility routes include Search.
- **Data consistency across screens:**
  - Search shows a value as Your Values does;
  - the answer card's figures match the data pack, which the Library's ingredient page also reads (unit test);
  - Calm mode changes no stored data.
- **Staging end-to-end:** 8 of 8.
- **Budget:**
  - app shell 148.2 KB of 150 (Data & backup left the start-up bundle);
  - CSS 14.5 of 15.
  - The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.74–0.79 on the production build, against
  the 0.85 assertion. Side by side on this machine, alpha.43 scored 0.73–0.81 and alpha.44 0.74–0.80. Rerun before
  production.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.44-staging.zip`, SHA-256 `be2c1e92f8c1a0ce`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.44-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `653b4650d36e4eb8`.
- **Not committed.** Production waits for Nova's go.
