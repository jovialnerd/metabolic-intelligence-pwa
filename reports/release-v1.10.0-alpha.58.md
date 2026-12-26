# Release v1.10.0-alpha.58 (staging only): Calm mode in the card editor, a solid Confirm, tiles that fit, and tablet sizes

Date: 2026-12-22. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.57.

## Why

On the iPad, Cardio Load was ticked and confirmed in the card editor but did not show on Today. Calm mode was on, and
since alpha.44 it hides Your Numbers, Night Signals and Cardio Load. Today said only "3 daily-score cards hidden", and
the editor said nothing. No test covered Calm mode and the editor together, and no test ran at iPad width.

Nova: "Cardio Load stay hidden in Calm mode. Cardio Load, shows a load and a range, and a score." So Calm mode keeps
its list, and this build makes it visible where the cards are chosen. It also closes the first gaps of the test plan
(Claude Docs, "Metabolic Intelligence PWA: test plan", 22 December).

## What changed

| Screen | Now |
|---|---|
| Today › My Focus (Calm mode on) | "Calm mode is on: Your Numbers, Night Signals and Cardio Load are hidden. Turn it off in You." Only the ticked cards are named |
| Today › Change cards (Calm mode on) | A note at the top, a "Turn Calm mode off" button, and "Hidden while Calm mode is on" under Your Numbers, Night Signals and Cardio Load |
| Today › Change cards | Confirm, while disabled, is a solid muted colour; the list no longer shows through it |
| Today › Biological age | The Skin tile spans two columns when its word has more than 10 letters ("Accomplishment"), so the word is not cut |

- **One list** (`src/today/focus.ts`): `CALM_HIDES` (readiness, signals, cardio), `visibleCards()` (which chosen cards
  show and which Calm mode hides, in your order), `calmNote()` and `andList()` for the wording. Today and the editor
  both use it, so they cannot disagree.
- **The editor** (`src/screens/FocusEdit.tsx`): the note and the button appear only with Calm mode on. The button
  turns Calm mode off at once (the same switch as You), and the three cards then show on Today if ticked.
- **Confirm** (`src/styles.css`, `.pickbar__go.btn:disabled`): opacity 1 with a muted fill, light and dark. Other
  disabled buttons keep opacity 0.5.
- **Skin tile** (`src/screens/SkinTile.tsx`, `.btile--wide`): two columns when a word is longer than 10 letters.
  "Steady", "To be improved" and "Talk to a clinician" keep one column.

## Differences from the boards

No board shows Calm mode in the card editor. The note uses the editor's existing info card and link button, so
nothing new is drawn.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 778 passed, 10 skipped (alpha.57: 775). `tests/unit/focus.test.ts` (+3): the Calm list and its names;
  `visibleCards` with Calm on and off, in your order; the note's wording for one, two and three cards.
- **End-to-end, new and changed:**
  - `e2e/focus.spec.ts` (+1): with Calm mode on, the editor's note and the three tags; Confirm disabled, opacity 1, a
    solid colour; "Turn Calm mode off" removes the note and tags, Today shows the three cards, and You's switch is off;
  - `e2e/build4.spec.ts`: the note's new wording; the phone-only test skips from 1024 px, where the tabs are a rail;
  - `e2e/demo-kit.staging.spec.ts`: the Skin tile spans two columns, and nothing in any bio-age tile reaches past the
    tile's edge. Vascular's "about 47 y" reaches 4 px into its tile's padding at phone size but stops short of the
    edge, so it is unchanged;
  - `e2e/wide.spec.ts` (new, 3 tests): 13 screens fit the width; the tabs and Add keep clear of each other and of the
    content (a bottom bar at 820 px, the side rail from 1024 px); Confirm on screen and solid; Calm mode on Today.
- **New sizes** (`playwright.config.ts`, Chromium): `chromium-ipad` 820 × 1180, `chromium-ipad-pro` 1024 × 1366,
  `chromium-desktop` 1280 × 800. Each runs `wide`, `focus`, `build4` and `frame` specs.
- **Full run:** 391 of 393 passed, 2 skipped, none failed: phone size 336 of 336 (alpha.57: 332), iPad 19 of 19,
  iPad Pro 18 and desktop 18, each with the phone-only bar test skipped.
- **Staging end-to-end:** 9 of 9, the demo kit included. The demo files it makes match the kit on your computer
  apart from import times, so the kit was not remade.
- **Checked by eye:** the Biological age card with the demo backup restored (phone size): five tiles, Skin across two
  columns, nothing cut.
- **Budget:** all 22 lines pass. App shell 133.0 KB of 150 (alpha.57: 132.9); CSS 14.9 of 15 (alpha.57: 14.8). The
  production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.65–0.77 over 3 runs against the 0.85
  assertion (alpha.57: 0.70–0.74); total blocking time 291–659 ms. Rerun before production.

## Not built, not tested

- **Not built:**
  - a Calm mode that keeps chosen cards: Nova kept the list as it is;
  - lighter corner marks;
  - Rhythm (124), and a new look for the month and By Sport;
  - categories 6 and 35 (no test a person can get); SpO₂ from Health Connect or Polar; Snellen fractions;
    category 20's "Watch-list only" line beside a measured PSA;
  - the test plan's gaps 5 to 12;
  - the carried items: the two-week test on Plan's timeline; carbohydrate as g/kg; board 81's age bars; board 101's
    stepped cards; bedtime as a day-pairs condition.
- **Not tested:**
  - **iPad Safari and iPhone (WebKit):** the new sizes run in Chromium only. WebKit has not run since alpha.28,
    because its download (cdn.playwright.dev) is blocked here. Safari's own rendering of the note, the tags and the
    solid Confirm needs your iPad.
  - **Real phone:** the editor's note with a real Calm mode switch on the Android app.
  - **Text at 200%,** and widths under 360 px (the Skin tile's two columns at 320 px).
- **Main CSS budget:** 14.9 of its 15 KB budget (alpha.57: 14.8). The next CSS change probably needs room made first.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.58-staging.zip`, SHA-256 `92351b038f0fbdf1`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.58-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `016609eaff7418d5`.
- **Not committed.** Production waits for Nova's go.
