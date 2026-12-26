# Release v1.10.0-alpha.70 (staging only): Home and its six groups

Built on 25 December 2026 from alpha.69. Production stays on v1.8.0.

## Why

Nova, 24 December: too many cards on Today. After the reference sent (a row of section tiles above My Focus): "The
set of top menu items incorporate the logical cards groups aka: Readiness, Health, Body, Nutrition ( replaces Stack),
Capabilities, Playbook 2. Below is the "My Focus" configurable cards. 3. The bottom menu is Activity (Replaces today)
… Plan, Map, Library and Add stay as is." Boards 171–172 (Phase 13). Decided with Nova: the tab is Home; Playbook is a
tile; Biological Age in Health; Training Week, Match Exposure and Match Day in Train; shorter tiles with the name
right under the icon; My Focus with Edit under the switch; Health Score renamed Capabilities; tiles show an icon and a
name only; new people's lists drop the labs and scans. The two summary cards (Body Composition with six readings, the
Health card) come in alpha.71.

## What changed

- **Home** (`src/screens/Today.tsx`, `src/screens/Groups.tsx`, `src/today/groups.ts`, `src/screens/groups.css`):
  - the header title is Home; the bar's first place is Home (same icon, same address `#/today`);
  - six tiles under the header, one row that scrolls sideways, 112 × 94 px, icon and name; the Playbook tile only in
    builds with the lifestyle layer (staging), so production shows five; a coach-only setup shows none;
  - Today · Week · Month under the tiles, as before; the tiles stay over Week and Month;
  - "My Focus" with an Edit button under the switch, over the feed; Edit opens Edit My Focus (was Edit Today).
    Layout › beside Your Top Three and the Your Cards card at the bottom stay;
  - the tiles and the head load with their own small chunk and styles (the start-up stylesheet is full); their space
    is held while they load (`lazyPart`'s new `hold`), so nothing below them moves.
- **A group's page** (`#/today/group/<id>`): ‹ back to Home, "Home › Health", a line on what it holds, its cards in
  full (the same component as My Focus draws), then its own screens: Nutrition → Your Stack, Usual Diet; Playbook →
  Your Playbook. An insight card that does not apply to the person draws nothing there (and on Home), instead of an
  empty box.
- **Where the cards are** (table on the boards page): Readiness, Health (with Biological Age), Body, Nutrition,
  Capabilities, Playbook; Training Week, Match Exposure and Match Day under Plan › Training › Week ("Your Training
  Cards"), those that apply.
- **Plan** is Day and Training. The Stack (`#/stack`) and the Playbook (`#/plan/playbook`) keep their addresses; each
  opens with a header one level down ("Home › Nutrition › Your Stack", "Home › Playbook › Your Playbook", back to the
  group) and lights Home in the bar.
- **Names:** Health Score → Capabilities (its card, Edit My Focus); every crumb and back link that said Today says
  Home ("Home › Briefing", "Home › Cardio Load", "Back to Home ›").
- **New lists** (`FOCUS_DEFAULT`, the longevity pick's cards, the longevity layout's top): no Biological Age. The
  longevity top is Today's Priorities, Do Next and Night Signals (Do Next and Night Signals in production). Lists
  people already saved are not changed; someone on the longevity layout who had Biological Age in the top now finds
  it under the top, in their own order.
- **The one-time "new layout" card** shows once more for phones that hold data, with the new moves (Today → Home,
  Stack → Home › Nutrition › Your Stack, Playbook → Home › Playbook, Health Score → Capabilities).

## Checked against the boards

- **Board 171–172:** built as drawn: header, tiles (icon and name, name under the icon), switch, My Focus with Edit,
  the morning card and Your Top Three; the Health and Body pages with their cards on their own.
- Differences:
  - the Health and Body pages do not have their summary cards yet (the Health card, Body Composition's six
    readings): alpha.71;
  - the Body page's line reads "Body composition, visceral fat, muscle and skin", as drawn; Readiness's "Recovery,
    sleep, the weekly test and how you feel", Nutrition's, Capabilities' and the Playbook's lines are mine (not on the
    boards);
  - the group pages' bar shows Home lit, as drawn.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 897 passed, 10 skipped. Updated for the new lists and the bar: `nav`, `links` (Home › Nutrition's Your
  Stack may use the bare `#/stack`, as the Plan switch did), `layouts`, `setup.rules`, `firstdays`.
- **Full run (Chromium, four sizes), on the final build:** 418 passed, 2 skipped, none failed. The first run of
  this build had 35 failures, all the renames and the list change (Today → Home in crumbs, titles and the bar; Edit
  Today → Edit My Focus; Biological Age no longer on Home by default; the Stack and the Playbook out of Plan's
  switch); the tests were updated, the specs run again at four sizes, then the whole suite once more.
  - New: `e2e/home-groups.spec.ts` (Home's title, bar and five tiles; the tiles' height; Week and Month keep the
    tiles; Edit opens Edit My Focus; each group page with its crumb, line and a card, axe-clean, back to Home; Your
    Stack and Usual Diet from Nutrition; Plan's switch; Capabilities; a new list without Biological Age; an unknown
    group).
- **Staging end-to-end:** 20 of 20. New: `e2e/home-groups.staging.spec.ts` (six tiles with the Playbook; Your
  Playbook lights Home; and for the demo person the same text on Home, in the group and in Map for Recovery, Sleep
  Time, Blood Pressure, Lipids, Muscle Reserve, Body Composition's weight and Biological Age; Train's training cards).
  `sources.staging.spec.ts` now also reads five group pages: no data source named.
- **Budget:** all lines pass; app shell 142.5 of 150 KB (alpha.69: 142.1), CSS 14.8 of 15 KB, new line "groups CSS"
  0.6 of 1 KB.
- **Lighthouse:** accessibility 1.0; performance 0.62–0.65 (alpha.69: 0.55–0.58), total blocking time 0.66–0.78 s,
  still below the 0.85 assertion as since alpha.39.
- **Seen on screen:** the demo person's Home, the six group pages, Your Stack, Plan, Plan › Training › Week and Your
  Playbook, in dark.
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.70-staging.zip`, SHA-256 `bb35e1c5fa563adc…`; baseline
  `2a32aafa4c22f662`.

## Not built, not tested

- **Not built:**
  - the Health card and Body Composition's six readings with graphs (alpha.71);
  - a light-theme look at the new screens (seen in dark only; the styles use the same tokens as the rest);
  - Readiness, Nutrition, Capabilities and Playbook pages were not drawn on the boards, so their lines and order are
    mine;
  - everything alpha.67 to alpha.69 list as not built.
- **Not tested:** the tiles' sideways scroll by touch (scrolled by the test runner only); a screen reader on the
  tiles beyond their names; a real phone and iPad, WebKit; text at 200%.
- **Seen, not changed:** the Visceral Fat card's value line reads "kg visceral fat, DEXA" — a source word that
  alpha.67 missed in the value note. It goes in alpha.71 with the Body work.
- **Audit findings still open:** 7 to 12.
