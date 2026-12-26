# Audit: design boards 68–116 against staging 1.10.0-alpha.45

Date: 2026-12-20. Build audited: 1.10.0-alpha.45 (staging). Design: the "Day-one UX phases" page, version
1797736418-da85: boards 68–116 and the written rules of each phase (Phases 1–6 and Sport kinds).

## Status since this audit

- **1.10.0-alpha.46** fixed findings 1 and 2, with a test for each link and a style check on a fresh start.
- **1.10.0-alpha.47** built Phase 2's day pairs (boards 79–81) and the two-week test, closing findings 3 and 5 and
  finding 13's "7 against 14 mornings" (14, as decided with Nova). The test is a card on Plan › Day, not a timeline
  row, and the Week keeps board 110's layout: see `reports/release-v1.10.0-alpha.47.md` for what differs. Findings 4
  and 6 to 12 are still open.
- **1.10.0-alpha.48** moved Insights' "Seen in Your Data" onto the same day-pairs engine, so every screen that shows a
  pattern shows the same one.
- **1.10.0-alpha.49** built Phase 3's guided first week (boards 82–85) and Do Next with the Add sheet's next best
  reading (boards 93, 94), closing findings 4 and 6. Day 7 is the first week, not a first pattern (the pattern needs
  14 mornings); see `reports/release-v1.10.0-alpha.49.md` for what differs. Findings 7 to 12 are still open.
- **1.10.0-alpha.50** built Phase 7, daily activity from Health Connect (boards 117–121). Those boards came after
  this audit, so they are not findings here; see `reports/release-v1.10.0-alpha.50.md`. Findings 7 to 12 are still
  open.
- **1.10.0-alpha.51** rebuilt Phase 7 on the revised boards 117–121 (21 December): distance, or the peak heart rate
  where a workout has none, from the app's own sync, with no steps. See `reports/release-v1.10.0-alpha.51.md`.
  Findings 7 to 12 are still open.
- **1.10.0-alpha.52** built Nova's choices from the visual-upgrade drafts (21 December): Today as the 24-hour dial
  (board 127) and the week's chart of plain bars with the heart above (boards 122, 123). See
  `reports/release-v1.10.0-alpha.52.md`. Findings 7 to 12 are still open.
- **1.10.0-alpha.53** added swiping between days, weeks and months, and the week as a picture to share (board 128),
  on Nova's go of 21 December. See `reports/release-v1.10.0-alpha.53.md`. Findings 7 to 12 are still open.
- **1.10.0-alpha.54** added Today › Cardio Load Buildup and the new My Focus Cardio Load card (boards 129–134), on
  Nova's choices of 21 December. See `reports/release-v1.10.0-alpha.54.md`. Findings 7 to 12 are still open.
- **1.10.0-alpha.55** put the frame on every Today card and moved the dial's and Cardio Load's legends behind an ⓘ
  (boards 135–138), on Nova's choices of 22 December. See `reports/release-v1.10.0-alpha.55.md`. Findings 7 to 12 are
  still open.
- **1.10.0-alpha.56** toned the frame's edge down to one 1-pixel line, coral fading into light grey (option A), on
  Nova's choice of 22 December. See `reports/release-v1.10.0-alpha.56.md`. Findings 7 to 12 are still open.
- **1.10.0-alpha.57** added markers for seven categories that had none (4, 9, 10, 17, 30, 31, 33) and renamed "Needs
  data first" to "No age reference yet", on Nova's go of 22 December. See `reports/release-v1.10.0-alpha.57.md`.
- **1.10.0-alpha.58** made Calm mode visible in the card editor (Cardio Load stays on its list, on Nova's word of 22
  December), kept the editor's Confirm solid, fitted the Skin tile's word, and added tablet and desktop sizes to the
  browser tests. See `reports/release-v1.10.0-alpha.58.md`.
- **1.10.0-alpha.59** ported workbook v03's lifestyle engine and proved it on the five example people (53 of 53
  actions each), with the input adapter, the answers table and the pack in staging only; no screen changes, on Nova's
  go of 23 December. See `reports/release-v1.10.0-alpha.59.md`.
- **1.10.0-alpha.60** drew welcome screen 1 (board 68) in 3D as a trial, with the drawn map kept as the fallback, and
  removed alcohol from the app, on Nova's word of 23 December. See `reports/release-v1.10.0-alpha.60.md`.
- **1.10.0-alpha.61** built the Playbook (boards 139–145) and moved Stack, Foods and Map to workbook v03 (data pack
  v10, schema 2), with Nova's three choices of 23 December. See `reports/release-v1.10.0-alpha.61.md`.
- **1.10.0-alpha.62** built the daily layer (boards 151–155): Three for Today, Plan › Day, Train › Recovery and Map's
  categories from the Playbook, with your measured bedtime, and one 9 h caffeine rule, on Nova's answers of 23
  December. See `reports/release-v1.10.0-alpha.62.md`.
- **1.10.0-alpha.63** added the wording rules to the lifestyle converter and the screens, the note on who made the
  grades, and a Baseline 2 restore on every build. See `reports/release-v1.10.0-alpha.63.md`.
- **1.10.0-alpha.64** opened Today with the morning card, Your Top Three, Edit Today and one line for one-time cards
  (Option A, boards 157–159), and moved Your Cards to the bottom. See `reports/release-v1.10.0-alpha.64.md`.
- **1.10.0-alpha.65** set the top of Today by a layout chosen from the start-up answers or in You › Today's Layout
  (Option B, board 160). See `reports/release-v1.10.0-alpha.65.md`.
- **1.10.0-alpha.66** kept Option B and added Edit Today › Your First Week and You › Your first week. See
  `reports/release-v1.10.0-alpha.66.md`.
- **1.10.0-alpha.67** made every card borderless with icon heads (Phase 11, boards 162–168) and took the data
  sources off cards and detail screens. See `reports/release-v1.10.0-alpha.67.md`.
- **1.10.0-alpha.68** set card titles in the text colour (white in dark). See
  `reports/release-v1.10.0-alpha.68.md`.
- **1.10.0-alpha.69** gave My Focus's insight cards and Cardio Load a small history graph (Phase 12, boards
  169–170, option B). See `reports/release-v1.10.0-alpha.69.md`.
- **1.10.0-alpha.70** made Today Home, with six group tiles over My Focus and a page per group (Phase 13, boards
  171–172). See `reports/release-v1.10.0-alpha.70.md`.
- **1.10.0-alpha.71** gave Body Composition six readings with their history and added the Health card (Phase 13,
  boards 171–172). See `reports/release-v1.10.0-alpha.71.md`.
- **1.10.0-alpha.72** took in workbook v05 as data only, no screen changed: data pack v11, lifestyle pack v05 (the
  check-in answers now count) and the new glycation pack, staging only. See `reports/release-v1.10.0-alpha.72.md`.
- **1.10.0-alpha.73** built the Glycation Map in Home › Health (Phase 14, boards 173–174), staging only. See
  `reports/release-v1.10.0-alpha.73.md`.
- **1.10.0-alpha.74** built cooking and buying in the Library, the Stack and Home › Nutrition (Phase 15, boards
  175–176), in every build. See `reports/release-v1.10.0-alpha.74.md`.
- **1.10.0-alpha.75** built the skin AGE reading (Add, Home › Body, its page, the Inputs hub, Your Values; stage 4 of
  the Glycation Map in staging) and the early signals on the Library's supplement pages (Phase 16, boards 177–178), in
  every build. See `reports/release-v1.10.0-alpha.75.md`.
- **1.10.0-alpha.76** added the "Designed and built by" credit in You › Setup, Data and the opening animation (Phase 17,
  boards 179–182), in every build. See `reports/release-v1.10.0-alpha.76.md`.
- **1.10.0-alpha.77** redrew the welcome (boards 68–71) as Phase 18 (boards 183–185): a new opening line, four new
  screens with the pack's numbers, an optional day-one test on the blueprint (board 75) and one voice for the day-one
  buttons (boards 72–76, 82–85). See `reports/release-v1.10.0-alpha.77.md`.
  Findings 7 to 12 are still open.
- **Finding 1 was incomplete:** while fixing it, a full search found two more links in Insights (Superfoods & Supps,
  Item Explorer). Fifteen addresses were fixed in all.

## How it was checked

- **Design side:** every board's title, caption, headings, buttons and text were read from the design page by a script.
  Each phase's written rules, tables and build notes were read the same way.
- **App side:**
  - Every board heading and button was searched for in the app's source; each miss was then looked at by hand.
  - The code behind each board was read, and the tests that cover it were listed from the test files.
  - A new probe file, `e2e/audit-probes.spec.ts`, tests the corner cases alpha.45's own tests left out: dark mode,
    a wide screen, offline, a goal change and links that name a tab.
  - A script measured tap-target sizes on twelve main screens.
  - Screenshots were checked by eye only for the alpha.45 screens (boards 86–92).
- **Limits of this audit:**
  - **iPhone (WebKit):** not run. The browser download (cdn.playwright.dev) is blocked in this environment, and it
    has not run since alpha.28.
  - **Real phone:** nothing was tested on a real phone.
  - **Text at 200%:** not tested.
  - **Sample data:** boards show sample values, so values were not compared; labels, structure and rules were.
  - **Screens before alpha.45:** checked against the boards by code and tests, not pixel by pixel.

## Summary

| Status | Boards | Count |
|---|---|---|
| Built and tested | 68–75, 77, 88, 89, 92, 95, 96, 98, 100, 103, 104, 106–116 | 29 |
| Built, with differences or missing parts | 76, 87, 90, 91, 93, 94, 97, 99, 101, 105 | 10 |
| Superseded by a later phase (and the later board is built) | 78, 86 | 2 |
| Not built | 79, 80, 81, 82, 83, 84, 85 | 7 |
| Later, by design (not built) | 102 | 1 |
| All boards | | 49 |

Not built in all: Phase 2 (79–81), Phase 3 after day one (82–85), and board 102 (marked "later" on the design page). Board
102 also lists "a notification now", which is not built either.

## Findings that need action, most serious first

1. **Wrong tab after a link (alpha.45 regression, mine). Fixed in alpha.46.** Since alpha.45, `#/stack` and `#/train` open on the
   profile's tab. These links meant the Builder or the Week and still use the bare address:

   | Link | Lands on now | Should land on |
   |---|---|---|
   | Add › Your stack ("Change a dose or an item") | Timing (athlete), Audit (biomarkers, coach) | Builder |
   | Inputs › Supplements, "Enter: Stack" | Timing or Audit | Builder |
   | Inbox warning "Stack: n nutrients over their upper limit" | Timing or Audit | Builder (where the totals and limits are) |
   | Weekly review, "Open Stack" on an upper-limit flag | Timing or Audit | Builder |
   | Weekly review, "Plan next week", "Set your week", "Change" | Power, Workouts or Recovery | Training › Week |
   | Today's training-day line | Power, Workouts or Recovery | Training › Week |
   | Insights, "Training Protocol · Train › Week"; insight card "Training Week" | Power, Workouts or Recovery | Training › Week |

   - **Confirmed by test:** for a biomarkers profile, Add › Your stack opened Audit (`audit-probes.spec.ts`).
   - **How it was missed:** in alpha.45 I searched only for links written as `href="#/stack"`, not for addresses
     inside data lists.
   - **Fix:** use `#/stack/builder` and `#/train/week`, and add a test per link.
2. **The Map's hero cards lose their style on a fresh start (since alpha.43; alpha.45 adds one). Fixed in alpha.46.**
   - **What happens:** the hero style (accent border and tint) lives in the first-days stylesheet. That stylesheet
     loads only with onboarding, the day-one card, the quick test and Explore.
   - **Who sees it:** anyone past their first week who opens the Map directly. The next best reading and the "Light
     Your First Node" card show as plain cards.
   - **Confirmed:** the card's computed style had a 1 px border and no tint, and the first-days stylesheet was not
     loaded.
   - **Same cause:** the check-in's and the weekly check's Save buttons lose their larger 52 px size.
   - **Fix:** move the shared hero and button styles into a stylesheet these screens load themselves.
3. **Phase 2 is not built (boards 79–81). Built in alpha.47.**
   - **What is missing:**
     - the Yesterday → Today card;
     - Day pairs over 14 mornings;
     - What came before your best days.
   - **Why it matters now:** the app promises it. My Focus says "Day pairs start after 7 mornings · n of 7", and the
     quick test says "day pairs start after 7 mornings". After the 7th morning nothing starts.
   - **The design disagrees with itself:** boards 69, 76 and 80 say 14 mornings, board 76 says 7.
4. **Phase 3 is not built beyond day one (boards 82–85). Built in alpha.49.**
   - **What exists:** day one's blueprint card and the quick test (board 76).
   - **What is missing:**
     - the seven-step "Your First Week" list;
     - the Day 1 "first category filled" screen;
     - the Day 2 "first age comparison" screen;
     - the Day 7 "first pattern".
   - The age comparison itself exists on each category page (board 96); the guided step does not.
5. **The two-week test is not built (Phase 5's "Patterns and tests"; boards 93, 97, 101). Built in alpha.47.**
   - **The design:** a pattern after 7 + 7 days, whose action is a two-week test in Plan, shown on the day timeline
     and in the week's review.
   - **The app:** no test exists. Build 2's note said "the two-week test waits for patterns", and patterns are
     Phase 2.
6. **The next best reading is only on Map (boards 93, 94). Built in alpha.49.**
   - **Today:** the design's "Do Next" card on Today is not built.
   - **Add:** the design says the Add sheet "opens on the next best reading". It opens on the morning check-in.
7. **You is missing parts of board 99 and Phase 5's rules.**
   - **Missing:**
     - Consent per source (collect, export and share as separate switches; Phase 5 cites Washington's My Health My
       Data);
     - a Privacy row ("Everything stays on this phone · no accounts, no analytics, no tracking");
     - an Accent row;
     - a "Today cards" row (Edit stays on Today);
     - Calm mode's weekly digest.
   - **Built:** Calm mode hides scores and shows four weeks, without the digest.
8. **The profile accent is only partly applied (Phase 4, rule 4).**
   - **Design:** "Your hero card, capacity and current tab take the profile colour."
   - **App:** the accent is used only by hero cards: the first days, Explore, See It As, and the Map's cards when their styles load (finding 2). The bar's current
     tab and the capacity on the Map keep the app's own colours.
9. **Today's starting cards differ from Phase 5's rule.**
   - **Phase 5:** "the Phase 4 tab table becomes the feed's starting order", with the second goal's lead card in
     third place.
   - **The app uses its own lists:**
     - Sport: Plan, Readiness, Workout, Cardio Load, Week, Signals;
     - Biomarkers: Bio-age, Insights, Body, Signals, Flags;
     - Energy: Readiness, Line, Signals, Week.
   - **The second goal:** its first two cards are added at the end, not moved into third place.
   - No Health Score or Body card starts for Sport, and no Health Score card for Biomarkers.
10. **Tap targets under 44 px (Phase 5, rule 11).** All of these meet WCAG's 24 px minimum, but not the design's 44 px:
   - segmented switches, 34 px tall;
   - on/off switches, 30 px;
   - the check-in's 1–5 buttons, 40 px;
   - the avatar, 42 px;
   - search chips, 40 px.

   Screens with the most are Plan (15 of 25 targets), Training (30 of 40), Stack (31 of 40) and the check-in (29 of 48).
11. **Testing gaps.**
    - **WebKit/iPhone:** not run since alpha.28. Every report from alpha.29 to alpha.45 left out that it was not run.
    - **Not tested:** text at 200%, or anything on a real phone.
    - **Lighthouse performance:** 0.76–0.79 against 0.85.
12. **Open items from the design's "To test before building", still open:**
    - staff sign-off on the design defaults (two hard days, two weeks of low mood or sleep, weight and energy
      dropping, the resting-pulse floor, growth rate);
    - legal review of the urgent wording, the clinical ranges and the crisis line;
    - recounting Primed after four weeks of real check-ins (alpha.37 counted 1 Primed morning in 35 Polar nights,
      watch only);
    - academy contacts (skipped by choice: red-flag screens stay generic).

    Done earlier: the OSTRC-H2 licence was checked in alpha.36. The items are reworded and the screen says the total
    is close to, not the same as, an OSTRC-H2 score.
13. **The design page disagrees with itself in two places.**
    - **Quick test:** the Sport kinds table and boards 75–78 say "Each morning", while Phase 6 moved it to Monday and
      Thursday. The app follows Phase 6.
    - **Day pairs:** board 76 says they start after 7 mornings; boards 69 and 80 say 14.

## Board by board

| Board | Design | In the app (alpha.45) | Status | Tests | Gap |
|---|---|---|---|---|---|
| 68 Welcome 1 · the map | Live graph, tap a capacity | Welcome.tsx | Built, tested | onboarding.spec (headline, tap and keyboard, axe) | — |
| 69 Welcome 2 · yesterday and today | 14 mornings, best 5 | Welcome.tsx | Built, tested | onboarding.spec | Promises day pairs (finding 3) |
| 70 Welcome 3 · 32 categories | Wheel in seven families | Welcome.tsx | Built, tested | onboarding.spec | — |
| 71 Welcome 4 · reference values | Sources → category → age values | Welcome.tsx | Built, tested | onboarding.spec | — |
| 72 Step 1 | Up to three picks, first leads | Onboarding.tsx | Built, tested | onboarding.spec | — |
| 73 Step 2 | Birth date, three sport lists (18 groups, 81 sports), week | Onboarding.tsx | Built, tested | onboarding.spec (18 + 81 options) | — |
| 74 Step 3 | Watch, scale, labs or none; first bars | Onboarding.tsx | Built, tested | onboarding.spec | — |
| 75 Blueprint | Six rows from the answers | Onboarding.tsx | Built, tested | onboarding.spec | Test timing follows Phase 6 (finding 13) |
| 76 My Focus · day one | Hero, quick test, cards by goal | DayOne.tsx | Built, differs | onboarding.spec | "Day pairs start after 7 mornings" leads nowhere (finding 3) |
| 77 Your map | Capacity, categories, first node | Map › your capacity | Built, tested | onboarding.spec, phase4.spec | Moved to Map in Phase 5 |
| 78 Check-in · quick test | Best of three, every morning | — | Superseded by 105 | — | — |
| 79 Yesterday → Today | One card pairing yesterday with this morning | — | Not built | — | Finding 3 |
| 80 Day pairs · 14 mornings | Each morning with what came before | — | Not built | — | Finding 3 |
| 81 What came before your best days | Best 5 against the other 9 | — | Not built | — | Finding 3 |
| 82 Your first week | Seven steps, day 2 shown | Only the day-one card | Not built | — | Finding 4 |
| 83 Day 1 · first category filled | The category your first reading lands in | — | Not built as a step | — | Finding 4 |
| 84 Day 2 · first age comparison | Reading beside 25 and your age | Category page has the bars | Not built as a step | — | Finding 4 |
| 85 Day 7 · first pattern | Mornings after hard sessions vs others | — | Not built | — | Finding 4 |
| 86 Your Tabs | Reorder tabs by profile | You › Where each screen opens | Superseded (Phase 5 fixed bar) | phase4.spec | Table built, drag-to-reorder retired by Phase 5 |
| 87 Next best reading | On your capacity | Map › your capacity | Built, differs | phase4.spec, phase4.test | Not on Today or Add (finding 6); loses its hero style on a fresh start (finding 2) |
| 88 Your categories | Yours, ordered by profile; All 32 | Map › Categories | Built, tested | map.spec, phase4.spec | — |
| 89 Library graded for you | By profile; graded for your capacity | Library | Built, tested | phase4.spec | — |
| 90 Coach Explore | Today becomes Explore | Coach Mode card + Explore screen | Built, differs | phase4.spec | Explore is one level down, not the whole of Today |
| 91 See it as | Preview switches the whole page | Read-only preview screen | Built, differs | phase4.spec | By decision: nothing is written |
| 92 Evidence by category | 26 graded, 6 not | Library › By category | Built, tested | phase4.spec, phase4.test | — |
| 93 Today · one feed | Feed, Today/Week, two rings, Do Next, pattern, moved card | Feed, Today/Week/Month, briefing, moved card, Edit | Built, differs | focus.spec, nav.spec, nav2.spec | No Do Next, no pattern card, no long-term ring (findings 3, 6) |
| 94 Add · one way in | Next best reading leads; tiles say where | Add sheet | Built, differs | nav.spec, today.spec | Opens on the check-in; dose tile lands wrong (findings 1, 6) |
| 95 Map · your capacity | Four lenses, list leads, graph overview | Map | Built, tested | map.spec | — |
| 96 Map › one category | Age bars, three signals, tiers, provenance, evidence | Category page | Built, tested | map.spec, metabolism.spec | — |
| 97 Plan · one timeline | Checks, doses, session, two-week test | Plan › Day | Built, differs | nav2.spec, dayplan.spec | No two-week test (finding 5) |
| 98 Search and ask | Answer card from the data pack | Search | Built, tested | build4.spec, search.test | Own-words questions later, by design |
| 99 You | Profile, your app, devices, privacy, consent, backup | You | Built, differs | build4.spec, onboarding.spec | Finding 7 |
| 100 Inbox | Grouped, two a day, quiet hours | Inbox | Built, tested | build4.spec, alerts.spec | — |
| 101 Today › Week | Five short cards, four weeks, running test | Week (board 110's layout), four weeks | Built, differs | build4.spec, phase6d.spec | No running test (finding 5); one screen, not five stepped cards |
| 102 Glanceables | Notification now; widgets later | — | Later, by design | — | The notification is not built either |
| 103 Briefing on top | Status, signals, three actions, guardrail | Briefing card | Built, tested | briefing.spec, focus.spec | — |
| 104 Why this status | Signals against range, HRV chart, rule | Why this status | Built, tested | briefing.spec, morning.spec | — |
| 105 Check-in · 45 s | Watch fills itself; four taps; unwell | Check-in | Built, differs | morning.spec, phase6.spec | Watch numbers are boxes, filled from an import: a web app cannot read Health Connect live |
| 106 Effort tap | Effort × minutes, loads side by side | Workout page | Built, tested | phase6.spec, today.spec | — |
| 107 Monday health check | Four questions after OSTRC-H2 | Weekly check | Built, tested | phase6.spec | Reworded for the licence (alpha.36) |
| 108 Fuel and your stack | Portions, protein four times, stack timed | Plan › Day | Built, tested | actions.spec | — |
| 109 The payoff | What you did, what moved, a count | Payoff card | Built, tested | phase6d.spec | — |
| 110 Week · repairable | 5 of 7, pattern, one target | Week | Built, tested | phase6d.spec | — |
| 111 Month | Labs beside actions | Month | Built, tested | phase6d.spec, focus.spec | — |
| 112 Guardrail | One a morning; rest, easy or not today | Guardrail | Built, tested | actions.spec, watch.spec | — |
| 113 Talk to someone | Opened by a symptom | Talk | Built, tested | briefing.spec, phase6.spec, watch.spec | — |
| 114 Share | Coach or medical, per send | Share | Built, tested | phase6d.spec | — |
| 115 Youth mode | Food only, no weight, sleep 8–10 h | Youth mode | Built, tested | actions.spec, watch.spec | — |
| 116 Today So Far | Evening top card | Today So Far | Built, tested | evening.spec | — |

## Each phase's written rules

| Rule | Status | Note |
|---|---|---|
| Phase 4 · 1 Order, never hide | Met | Phase 5 fixed the bar; every tab stays |
| Phase 4 · 2 Stable | Met | Nothing moves by itself |
| Phase 4 · 3 Next measurable step | Partly | On Map only (finding 6) |
| Phase 4 · 4 Accent marks what's yours | Partly | Finding 8 |
| Phase 4 · 5 Coaches apart from personal data | Met | Nothing about anyone else is stored; science view on |
| Phase 4 · Where each screen opens | Met | alpha.45, with finding 1's links to fix |
| Phase 5 · Four tabs and Add, the same for everyone | Met | |
| Phase 5 · A tab and one switch, then titled screens | Met | |
| Phase 5 · Personalise content, not the bar | Met | |
| Phase 5 · Lists lead, the graph is the overview | Met | |
| Phase 5 · Every value says where it came from and how fresh | Met | Build 3 |
| Phase 5 · Patterns wait for 7 + 7 days, then a test | Met by decision (alpha.47) | Phase 2's rule instead: 14 mornings, best 5 against the other 9, then a two-week test |
| Phase 5 · Evidence, effect and urgency are three signals | Met | Board 96 |
| Phase 5 · Explain where the value is; nothing generated | Met | Templates and the data pack |
| Phase 5 · Calm by default, no streaks | Partly | Calm mode built; no weekly digest |
| Phase 5 · 44-px targets, text to 200%, Reduce Motion | Partly | 44 px not met (finding 10); 200% untested; Reduce Motion handled in the CSS |
| Phase 5 · "Stays on this phone" on Add, sources and search | Partly | Said on Add, Search and onboarding; not on Inputs or the sources screen |
| Phase 5 · Consent per source and purpose | Not built | Finding 7 |
| Phase 5 · Export as JSON | Met | Data & backup writes and restores a JSON file |
| Phase 6 · the fourteen rules | Met in the builds A–F tested | Design defaults and wording await staff and legal review (finding 12) |

## What the new probes found (`e2e/audit-probes.spec.ts`)

| Probe | Result |
|---|---|
| Dark mode: axe on the ten alpha.45 screens | Passed |
| A 1280 px screen: nothing wider than the window | Passed |
| Offline after the first visit: an athlete's Training opens on Power | Passed |
| Changing the main goal in You moves the openings at once | Passed |
| Links that mean a tab land on it | Failed, as expected: finding 1. Marked `test.fail` so the suite stays honest and green; it turns red once fixed, so the mark comes out |

## Suggested order of work

1. alpha.46: fix findings 1 and 2, with a test per link and a style check on a fresh start.
2. The iPhone run: you run two commands on your computer, or allow `cdn.playwright.dev` for this environment.
3. Phase 2 and the two-week test (findings 3 and 5). The app already promises them.
4. Phase 3's guided first week (finding 4).
5. You: consent per source, privacy, accent, weekly digest (finding 7). Then the accent (finding 8) and the starting
   cards (finding 9).
6. Tap targets to 44 px (finding 10).
7. Staff and legal sign-offs before production (finding 12).
