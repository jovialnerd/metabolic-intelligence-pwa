# Release v1.10.0-alpha.42 (staging only): navigation build 2, Today as one feed

Date: 2026-12-20. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.41.

## Why

Nova asked on 19 December why Phase 5's navigation blueprint and the Phase 5 and 6 boards (86 to 116) were not
implemented as designed. The audit found:

- **Phase 5:** only build 1 of four was made (alpha.30). Builds 2 to 4 were never started.
- **Phase 6:** its features were built into the old Today tiles instead of the layout the boards show.

This is Phase 5 build 2, with the changes Phase 6 made to it:

- the readiness ring became the briefing status;
- the switch holds Month.

## What changed

| Board | Before | Now |
|---|---|---|
| 93, 103 Today | A row of seven tiles (My Focus, Health Score, Briefing, Body, Bio-age, Week, Month) | One header (your picture, "Today", the bell), today's date, and a Today, Week and Month switch. Today is one feed: what needs you first, the briefing or Today So Far, Three for Today, then Your Cards |
| 93 Header | Avatar, bell and a weekly-review button | Avatar, title, bell. The review is Today › Week. Search comes in build 4 |
| 104 Why this status | A tile showing the briefing, Three for Today, Why, the body card and the daily line | A screen one level down (Today › Briefing), headed "Why Steady". Before a check-in, or in the evening, the morning briefing comes first |
| 112 Guardrail | Rest, Easy and Not Today buttons inline in Three for Today | A screen of its own (Today › Briefing › Guardrail) with a short headline, your choice, and how guardrails work with what was held back. Three for Today keeps the guardrail in brief with "Your Choice ›" |
| 97, 108 Plan | "Plan" as a plain heading | The same header as Today, on Day, Training and Stack |
| 105 Check-in | "See My Morning ›" to the Briefing tile | "See My Briefing ›" to Today |
| Health Score, Body, Bio-age | Today tiles | One level down from Today, linked from Your Cards, until build 3 moves them to Map |

- **Old links:** every old address still opens its screen, with a back link and the path shown.
- **Where things moved:** the one-time card shows once more on any phone with data, listing both builds' moves.
- **Design page:** the earlier phases' boards still draw the tile row. Its styles moved from the app into the design
  page's own stylesheet.

## Not in this build

- **Search and ask** in the header (build 4).
- **Map's four lenses** (build 3).
- **The two-week test** in Plan › Day, which waits for patterns.
- **Phase 4's leftovers:**
  - the next best reading;
  - tailored Markers and Library;
  - coach mode, See it as, and the coach evidence view;
  - You › Where each tab opens.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 679 passed, 10 skipped.
- **End-to-end, Chromium:** 262 of 262. New `nav2.spec.ts` (3):
  - one header on Today and on Plan's Day, Training and Stack, where the picture opens You and the bell opens Inbox,
    with no review button;
  - the guardrail screen with no guardrail, and Why's way back;
  - the where-things-moved card coming back once with Today's moves.
  - Axe is clean in light and dark.
- **Older tests updated to the new layout** (21 that assumed the tiles, the review button or the inline guardrail
  buttons):
  - the switch and the old addresses one level down;
  - the guardrail's Not Today and Easy Session on its own screen, and its headline;
  - Why's heading;
  - "See My Briefing ›";
  - "Your Cards";
  - the weekly review through Today › Week.
- **Staging end-to-end:** 8 of 8.
- **Budget:**
  - app shell 149.1 KB of 150 (alpha.41: 149.4; the tile row and its styles left the start-up bundle);
  - CSS 14.3 of 15.
  - The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance best 0.82 against the 0.85 assertion, as for
  alpha.40 and alpha.41 on this machine. Rerun before production.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.42-staging.zip`, SHA-256 `d9c786fc52434466`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.42-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `6e6f143b17acf3fc`.
- **Not committed.** Production waits for Nova's go.
