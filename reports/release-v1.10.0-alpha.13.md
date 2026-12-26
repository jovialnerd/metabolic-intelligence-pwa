# Release v1.10.0-alpha.13 (staging only)

Date: 2026-12-13. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

Skin, Phase 3: cards and actions (F7–F10 of the strategy doc), built while your two noise sessions are still to
come. It reads which signs your noise session keeps, so it works whatever they show. Staging builds only: nothing
of Skin reaches production until Phase 3 passes on your phone.

## What changed

- **One state for every Skin screen** (`src/skin/state.ts`). The Skin card, the tile in My focus, the insight
  card and the detail all call this one function on the same data. The states:
  - **Waiting for data:** no check yet; noise not measured; baseline still filling (1 or 2 of 3); no sign steady
    enough to follow; "Baseline set" until the first check after it; or the last check over 3 weeks ago (grey).
  - **To be improved / Accomplishment:** a followed sign sits beyond its smallest reportable change (twice its
    noise) from your baseline on the last 2 checks in a row, the same way both times. The card names that sign:
    "Spots up on your last 2 checks". One check alone never moves it. A sign up outranks a sign down.
  - **Steady:** every followed sign within its noise of the baseline: "Steady over 4 weeks".
  - Never a clinician state, no age, no 0–100 score. Signs too noisy to follow are listed as such and never move the card.
- **Markers › Bio-age:** the Skin card under Vascular age ("From your home devices"). It shows the state, the
  sign that moved, a 12-week line against your baseline band, and the first thing to do. It replaces the
  "In development" entry.
- **My focus › Biological age:** a Skin tile beside the others, with the state word, the headline when a sign
  moved, and the date of the last check. No tile before your first check. The card's headline never changes for Skin.
- **Insight card "Skin"** under Body composition in the weekly review. It can reach the Today feed like any card
  (cooldown 28 days). Opening it goes to the Skin page.
- **The Skin page** (Markers › Bio-age › Skin; F8):
  - the state and what it is based on;
  - "Take this week's check";
  - your first and latest crops side by side;
  - each of the four signs: now, baseline, smallest change, Steady / Up / Down / Not followed, and its last 12 weeks against its band;
  - your weeks' three taps;
  - what to do;
  - your routine;
  - why it matters, with sources.
  The capture screen (weekly check, noise, every check) moved to Markers › Bio-age › Skin › Your noise and every
  check, and its back arrow returns to the Skin page.
- **What to do (F9),** at most 3, fixed rules:
  1. SPF 30+ on outdoor days, first, whenever the week's taps report sun and fewer than 7 SPF days; or a daily
     sunscreen habit if your routine says "rarely".
  2. What the state needs: measure your noise, fill the baseline, or take this week's check.
  3. When lines, texture or spots are up and you use no retinoid: ask a pharmacist about one.
  4. When redness is up or the skin felt irritated: go gentle for 2 weeks.
  5. Felt dry: moisturise.
  6. Smoking: stopping slows skin ageing.
- **Your routine (F10),** asked once on the Skin page and changeable any time: retinoid, vitamin C, acids
  (AHA/BHA), sunscreen habit, smoking, skin type. It shapes the suggestions only, never the state.
- **Rule pack 2026.12-3:** the Skin rule (Body composition, Low evidence) with Hughes 2013 (daily sunscreen
  trial), Guyuron 2009 (twins) and Lee 2026 (phone skin grading). All three DOIs were checked earlier.
- **Tests run against a staging build too:**
  - `npm run build:staging-e2e` builds to `dist-staging`.
  - Playwright then adds a `chromium-staging` project, served at `localhost:4174/staging/`, for specs named
    `*.staging.spec.ts`.
  - `dist-staging` is in `.gitignore`.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 370 pass, 10 skipped (new: 9 Skin state tests; rule-pack checks cover Skin and its actions with no diagnosis words) |
| Playwright, Chromium (Pixel 7), production build | 181 pass (Skin card absent; the Skin page and capture screen pass accessibility checks) |
| Playwright, Chromium, staging build | 4 pass. The cross-screen check: To be improved, Steady, Waiting and no check yet each read the same on the Bio-age card, the My focus tile, the weekly review and the Skin page; the routine changes the suggestions and not the state; accessibility in light and dark |
| Bundle budget | shell JS 149.5 KB gz of 150 (staging 149.6); the Skin code is in separate chunks |
| CSS budget | 14.8 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.13-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. Check Settings › App version reads 1.10.0-alpha.13 · staging (Today's bell, or close and reopen the app).

Your staging checks and noise session carry over: nothing in the data changed.

## Phase 3 checklist

1. Markers › Bio-age: the Skin card sits under Vascular age. Until your noise sessions are done it says
   "Measure your noise first".
2. Do the two noise sessions in your weekly setup (alpha.12 notes), then 3 weekly checks for the baseline.
3. After each check, the Bio-age card, the My focus tile and the Skin page should read the same.
4. Fill in your routine once on the Skin page.

**Phase 3 gate (strategy doc):** all tests pass (done), every screen shows the same state (done in tests; yours to
confirm on the phone), and **four weeks of your own checks after the baseline without a false alarm**. A false
alarm is a card that says a sign moved when nothing changed. Only then can Skin go to production. A face-age
estimate (Phase 4) is a separate decision after that.
