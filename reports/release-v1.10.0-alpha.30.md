# Release v1.10.0-alpha.30 (staging only): navigation build 1, the bar, Add, You and Inbox

Date: 2026-12-18. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.29.

## Why

Nova asked (17 Dec) for the first of the four navigation builds from the design's Phase 5 (boards 93–102,
"Navigation blueprint"): the new bar, the Add sheet, You and Inbox, and a one-time card saying where things moved.
The research behind it (four reviews: 15 health apps, platform and ergonomics guidance, data-to-insight studies,
trends) is on the design page.

## What changed

### The bar

- **Four places, the same for every profile:** Today, Plan, Map, Library, in a floating bar, and a round **Add**
  button beside it (a button that opens a dialog, not a tab).
- **Each place lights for its own screens:** Plan for Train and Stack, Today for You, Inbox and (on a phone)
  Insights. On wide screens Insights keeps its own item.
- Targets are 56 px (bar) and 66 px (Add).

### Plan

- **Day:** the day plan, which was Today › Plan.
- **Training and Stack:** the Train and Stack screens, at their old addresses, with one Plan switch on all three.
  Their own sections (Week, Workouts, Power, Match day, Recovery; Builder, Timing, Audit) are unchanged.

### Map

- The Markers screen, under the bar's Map; its heading reads Map. Its sections are unchanged until build 3.

### Add

- One sheet with every way a reading goes in. The morning check-in comes first, then:
  - a quick test;
  - sessions;
  - your stack;
  - lab results;
  - body and scans;
  - import a file;
  - what is due.
- Each tile says where its reading lands.
- **Closing:** Back, Escape, the scrim and Close all shut it.
- **Tiles:** a tile replaces the sheet's history entry, so Back from that screen returns to where Add was opened.
- **Loading:** the sheet and its styles load on first use, or four seconds after start.

### You and Inbox

- **You:** the avatar opens your data, setup, this device and install. That was the Settings tab.
- **Inbox:** the bell opens the warnings and notifications, and nothing else.
- **Persistence:** the phone's storage persistence is now asked once at start, not by Today. The bell, Inbox and You
  therefore agree whichever screen opens first.

### Today

- **Six tabs:** Plan and Settings left.
- **Header:** the avatar, the bell and the weekly review stay; the + went to Add.
- **One-time card:** "The App Has a New Layout" lists where things moved.
  - It shows only on a phone that already holds data.
  - Got it hides it for good (setting `nav.movedSeen`).

### Old addresses

- `#/today/settings` opens You and `#/today/plan` opens Plan.
- The old entry is replaced, so Back skips it.
- Links inside the app now point at the new places. Texts that said "Settings" now say You or Inbox.

### Tidy

- 28 CSS rules for features that no longer exist were removed: the greeting, the date pill, the update banner, the
  old KPI tiles and the old plan lines.

## Not in this release

These are builds 2–4:
- Today as one ranked feed and Week;
- Plan as one timeline;
- Map's lenses, breadcrumbs, provenance and freshness;
- search;
- Calm mode;
- the wide-screen rail.

Phase 4's ideas (accents, Athletic Drive, the five sport kinds) are not in this release either.

## Tests and gates

- **Unit:** `tests/unit/nav.test.ts` (new, 3): the bar's order, one place per screen, moved addresses.
  - Vitest: 559 passed, 10 skipped.
- **End-to-end:** `e2e/nav.spec.ts` (new, 6) covers:
  - the bar and its lit place;
  - Plan's switch;
  - old addresses and Back;
  - the Add sheet's ways to close, and its tiles;
  - the one-time card;
  - axe in both looks.

  Fourteen specs moved to the new addresses (`#/you`, `#/inbox`, `#/plan`). `alerts` now compares Inbox with the
  bell on Today.
  - Chromium: 235 of 235 passed.
  - Staging: 8 of 8 passed.
- **Typecheck:** clean.
- **Production build:** carries no seed.
- **Budget:**
  - shell JS 144.4 KB gz of 150;
  - CSS 14.7 KB of 15;
  - Add sheet CSS 0.8 KB of 5 (new entry).
- **Lighthouse:** performance 0.88–0.90, accessibility 1.0, best practices 1.0.

## Package

- `release/mi-pwa-v1.10.0-alpha.30-staging.zip` (plain), SHA-256 `e379aa7d5e364e4b`.
- `release/mi-pwa-v1.10.0-alpha.30-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `f787778189788500`.
  - The seed's content is identical to alpha.29's: 2 imports, 55 values. Only its date and import order differ.
- **Not committed.** Production waits for Nova's go.
