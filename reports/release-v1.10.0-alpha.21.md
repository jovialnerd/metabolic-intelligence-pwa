# Release v1.10.0-alpha.21 (staging only): onboarding, and one source for each kind of data

Date: 2026-12-15. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.20.
Milestone 3 (onboarding) of the go-to-market plan, with the sources chooser of milestone 4.

## Why

The onboarding designed on the UI Mockups & Workflow canvas (boards 54–60, 13 Dec) was not in the app. This
release builds it, following the decisions behind it:

- Go-to-market (12–13 Dec): the PWA is the deliverable; native apps wait for marketing and testing. No score on
  day one. Everything stays on the phone; no usage counts.
- Onboarding (13 Dec): one or two picks, the first is main; up to two focus tags each; "Not sure yet? Keep it
  simple"; first-person card titles; the Coach card promises no client tools; "Masters 40+" dropped,
  "Power + endurance" in place of "Endurance mix"; a pick only sets the starting layout; fresh install only.
- Show the science (13 Dec): a free display setting, separate from Pro; with it off, jargon leaves the main
  screens (the RFD tab reads "Power", the bio-age subtitles read "Several age models").
- Sports (13 Dec): up to three, the first is main; each match day carries a sport; other sports get a general
  court-and-field plan, labelled.
- Data (13 Dec): the step follows the phone; one source for each kind replaces the fixed Polar/Withings rule,
  and a phone that synced before keeps that rule.
- The science thread (14 Dec): each pick says what the goal depends on, each question says why it is asked,
  each kind of data says what it lets the app see and what stays unknown, and onboarding ends with a first goal
  path.
- Later decisions applied to the boards: the age question is the birth date (references follow it since
  alpha.20); reference values are the same for everyone, so sex is used only by the KDM model and the muscle
  card's cut-offs; "You can change this anytime" added to step 1.
- This release's answers (15 Dec): web app only for now (no Android app change); Apple Health import later;
  the Android app is described as in private beta, with no link.

## What changed

**Onboarding** (`#/today/setup`, `src/screens/Onboarding.tsx`, loaded only when it runs)
- Opens by itself only on a fresh install that opens on Today. A phone with data keeps its setup (marked
  "kept") and never sees it. While it runs there is no tab bar.
- Step 1, which best describes you: the four cards, one or two picks with Main and Make main, the other cards
  greyed when two are picked, up to two focus tags each, the "Depends on…" line of each pick, Keep it simple,
  and the two lines on changing it and on the phone.
- Step 2, a little about you, asking only what the picks need: birth date and sex (with Prefer not to say) for
  any personal pick; sports, the usual week and the sport of each match day for the athlete; training days and
  wake and sleep times for everyday energy; Show the science for all, starting on if either pick has it on.
  Coach alone asks nothing personal and has two steps.
- Step 3, bring in your data: in the Android app, "Found on this phone · Allow access", then step 60 (one source
  for each); in an Android browser, the Android app in a private beta; on iPhone, Apple Health import coming
  and files meanwhile. "First things to add" follows the picks (watch, lab panel, scale or DEXA, supplements),
  each with what it lets the app see. Import a file, CSV templates and Restore a backup; Skip for now.
- The end: the athlete gets the power goal path (from the science pack); other picks get the sourced system
  pages their goal depends on, with a note that a step-by-step path is being written.
- Finishing saves the birth date and sex to Profile, the week to Train, wake and sleep to the day plan, sets My
  focus from the picks, sets Show the science, and keeps the setup in the settings table (a backup carries it).

**What a pick sets** (`src/setup/goals.ts`, board 58): My focus starts with the main pick's cards, the other's
first two not already there, then the insight cards (athlete: match day and jump); the tags move a card or two;
the insight feed leads with the picks' insights (clinician cards still first); Coach adds an "Explore the
framework" card; Not sure gets the everyday set and, after a week, "Want to tailor this?". A longevity setup
without the athlete keeps Power and Match day at the end of Train's tabs. Reset to default in the card picker
resets to the setup's cards.

**Today and Settings**: My focus shows "Set up for: athlete (main), with longevity. Change", dismissible.
Settings has a "Your setup" card (Change, and the Show the science switch). A phone that kept its setup sees
"Set up for a goal". Match-day plans show their sport: beach or indoor volleyball by name, any other as
"General court-and-field plan · Tennis…".

**One source for each kind** (`src/import/sources/hc-choice.ts`, board 60): workouts (with VO₂max and the
workout's heart rate), sleep, a scale's heart rate, body readings and blood pressure each come from one app.
- A phone that synced before keeps its rule exactly (Polar Flow / Withings) and is offered nothing.
- A phone set up through onboarding starts on "the app with the most data", fixed once that app is known; an app
  that starts writing the same kind later is offered once.
- Markers › Inputs › Health Connect: the line says where each kind comes from, and "One source for each kind of
  data" opens the chooser. Changing a kind's app takes out what the old app sent through Health Connect for that
  kind (said before saving, with the count), so nothing is counted twice; the next sync asks for everything
  again so the new app's older records come in.
- On a fresh install the Android app's opening sync waits until onboarding has finished.
- Another app's data reads the same as Polar's and Withings' everywhere: Today's night, Train's week and workout
  list, Inputs' freshness, the weekly review ("Watch workouts" / "Body scan (scale)" when another app is in use)
  and Profile.

## Not in this release

- Apple Health import: needs a real export file (the import rule). The iPhone step says it is coming.
- A download link for the Android app: private beta.
- Counting each app's last 30 days in the Android app: web app only, so counts start from the first sync.
- CSV templates for workouts, sleep, body readings and blood pressure: next release, with the rest of milestone 4.
  Step 3 lists the five templates there are.
- Match-day plans of their own for sports other than volleyball.
- "Biological age shows once there is data for it" (everyday pick): not automatic yet; it is one tap in Edit.
- A fresh install still shows the default stack's doses in Today's plan; "no personal defaults" is milestone 6.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 437 pass, 10 skipped (new: 22 for the pick rules, the source choice and the sources sentence; 5 for the sync: the kept rule, most data, no opening sync before onboarding, and a source change) |
| Playwright, Chromium (Pixel 7), production build | 207 pass (new e2e/onboarding.spec.ts, 6 tests: athlete with longevity end to end, Not sure and Change, a phone with data, the Android app with Allow access and the chooser, the dark look, and another watch and scale read the same on every screen; onboarding's first step added to the accessibility routes, light and dark) |
| Playwright, Chromium, staging build | 4 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment; check on the iPhone |
| Bundle budget | shell JS 137.3 KB gz of 150; CSS 14.6 of 15; onboarding CSS 0.9 of 5 (its own line: it loads with onboarding); reference 12.4 of 30; science 9.5 of 30 |
| Lighthouse CI, 3 runs (a fresh profile now opens on onboarding) | assertions passed: performance 0.89 best of 3, accessibility 1.0 |

Every other browser test starts as a phone already set up (`playwright.config.ts`, storageState), so it opens
on Today as before; the onboarding tests clear that mark.

## Build checks

- Zip: `release/mi-pwa-v1.10.0-alpha.21-staging.zip`, SHA-256 begins c01d7320fe0eafaa.

## Upload

`release/mi-pwa-v1.10.0-alpha.21-staging.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

Your phone has data, so it keeps its setup and does not show onboarding by itself.
- [ ] Settings › App version: 1.10.0-alpha.21 · staging (close every window of the app first).
- [ ] Today › My focus is unchanged; Settings shows "Your setup · Set up for a goal" and Show the science on.
- [ ] Markers › Inputs › Health Connect (Android app): "Workouts and sleep from Polar Flow, body scans from
      Withings"; "One source for each kind of data" opens the chooser with Polar Flow and Withings selected.
- [ ] A fresh install: open the staging site in a private (incognito) tab on the phone. Onboarding opens; go
      through it (try two picks, a sport other than volleyball, Keep it simple another time). Close the tab after.
- [ ] Optional, on your own phone: Settings › Your setup › Set up for a goal runs onboarding; finishing sets My
      focus from your picks (Edit changes it back).
- [ ] iPhone: in Safari, a private tab shows step 3's iPhone version.
