# Release v1.10.0-alpha.43 (staging only): navigation build 3, Map with four lenses

Date: 2026-12-20. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.42.

## Why

Phase 5 build 3 of the design page: "Map: Four lenses, lists with breadcrumbs, the overview graph, provenance and
freshness on every value." Health Score, Body, Bio-age, Markers, Systems, Metabolism and Network showed the same
capacities, systems and categories in five places. They are now one Map tab (boards 88, 95 and 96).

## What changed

| Board | Before | Now |
|---|---|---|
| 95 Map · your capacity | Map was the Markers list, with Markers, Systems, Bio-age and Metabolism tabs | Capacities, Categories, Bio-age and Body lenses. Map opens on your capacity: "Map › Athletic Drive", the overview graph, then its categories, measured first, then the easiest to measure, each with how fresh it is and what else it feeds. Below: your measurement beside the values at 25 and at your age, where it came from, and the systems behind it |
| 95 Overview graph | "How It Connects" on a capacity's page; Network in Insights | The 8 capacities, the chosen one's cell systems and its categories, measured ones filled. Every node is a link: capacity, system page, category page |
| 88 Categories | Markers › Metabolism: 31 categories by panel | Your Categories (the ones behind your capacity) or All 32 in seven families, with the status counts, each row's headline and how easy it is to measure |
| 96 A category | Headline, readings, what to measure, what moves it | Where You Stand (bars, then source, who was studied and urgency), Markers (measured first, with Add), Where It Came From (source, readings, last, due), What the Evidence Says (best grade, number graded, grade A), then what moves it, the limits, what it reflects and the cell systems |
| Health Score | One level down from Today | Map › Capacities: "Map" in the breadcrumb shows all 8 |
| Body, Bio-age | One level down from Today | Map lenses |
| Markers list | The Map tab's front page | Map › Your Values, one level down, each value with its source, date and "due now" or "overdue" |
| Systems | A Markers tab | One level down from a capacity ("All 20 ›") |
| Today | "Also on Today: Health Score · Body · Bio-age" under Your Cards | Gone; the cards open their places in Map |

- **Old links:** every old address leads to its new place:
  - `#/today/health` and `#/today/health/<n>`;
  - `#/today/body` and `#/today/bioage`;
  - `#/markers/metabolism` and `#/markers/metabolism/<id>`.
- **Freshness:** a value is due by its source's "due after" days on the Inputs hub (watch 2, scale 10, labs 122,
  DEXA 365, diet 14). Field tests and check-in answers only show their age.
- **Where things moved:** the one-time card shows once more on any phone with data, with this build's moves.
- **As built, beside the boards:**
  - Health Score's references, your measurement and the systems behind it stay on the capacity's list, below the
    board's two cards.
  - The category page keeps what moves it, the limits, what it reflects and the cell systems below the board's four
    cards.
  - "Reviewed by no one: these are wellness readings" is said once under Where It Came From, not on every row.
  - Network stays in Insights as well: the graph covers its job in Map.

## Not in this build

- **Build 4:**
  - search and ask in the header;
  - Calm mode;
  - Inbox quiet hours;
  - the wide-screen rail.
- **Phase 4's leftovers:**
  - the next best reading;
  - tailored Markers and Library;
  - coach mode, See it as, and the coach evidence view;
  - You › Where each tab opens.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 689 passed, 10 skipped. New `map.test.ts` (9):
  - the seven families hold every category of the pack once;
  - the easiest tier;
  - the capacity ↔ category links both ways, the old capacity numbers, "Also feeds";
  - source words, "today / yesterday / N days ago", due, overdue, estimate, undated, field tests;
  - reading counts with replaced rows.
  - `nav.test.ts` adds the old addresses.
- **End-to-end, Chromium:** 269 of 269. New `map.spec.ts` (3):
  - the lenses, the breadcrumb, and the graph's capacity and category links with the way back;
  - Systems, Body, Bio-age and Your Values;
  - provenance and freshness: an overdue lab on the list, the category page and Your Values;
  - a low vitamin D as "Talk to your staff or doctor" on its category;
  - the old addresses.
  - Axe is clean in light and dark, with the graph's node names matching their labels.
- **Older tests updated to Map** (16):
  - the Metabolism list as Map › Categories;
  - the capacity pages at their new addresses;
  - onboarding's first node on the graph, and Your Categories after onboarding;
  - the values list at Map › Your Values;
  - the accessibility routes.
- **Data consistency across screens:**
  - capacity bars: the same on Map's capacities, a capacity's page, My Focus and Train;
  - category headlines: the same on the list and the page;
  - a value's source and freshness: the same on its category and on Your Values;
  - the Stack's limits: the same on the category page and on Stack.
- **Staging end-to-end:** 8 of 8.
- **Budget:**
  - app shell 148.1 KB of 150 (alpha.42: 149.1; the values list left the start-up bundle);
  - CSS 14.3 of 15;
  - Map's own styles 1.5 KB.
  - The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.75–0.78 on the production build, against
  the 0.85 assertion. A side-by-side on this machine scored alpha.42 0.78–0.82 and alpha.43 0.77–0.81, so the gap is
  the machine, as for alpha.40 to 42. Rerun before production.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.43-staging.zip`, SHA-256 `946fcbd53a09ab7e`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.43-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `1f75a3a1641b22da`.
- **Not committed.** Production waits for Nova's go.
