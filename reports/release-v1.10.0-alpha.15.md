# Release v1.10.0-alpha.15 (staging only) and the Android app 1.0.3 (source)

Date: 2026-12-13. Production stays on v1.8.0. The Android app 1.0.3 is ready as source; it needs a GitHub build
(see "Android app 1.0.3") before workouts get their heart-rate curves on the phone.

## Why

Nova sent Polar Flow's view of a beach-volley session (12 Dec, 2:04:20, 126 bpm average, 87–159, 1369 kcal,
time in zones) and Health Connect's (617 kcal, 125 average, Peak, Intense and Moderate times) and asked why the
app has no daily workout cards or workout details. The cause: workouts were stored as summaries only and shown
only as "N × min" in Train › Week, and the workout's heart-rate series never reached the web app.

## What changed

**Workouts one by one**

- **Latest workout** card in My focus (new, on by default after Night signals; a saved card list gets it once,
  and removing it then sticks). Data only: sport, date and time, duration, average heart rate, highest and
  lowest, calories with whether they are active or total.
- **Train › Workouts** (new tab): the last 60 days by day, each row "start–end · duration · average bpm ·
  calories", and "Show N older". Each row opens the workout.
- **Workout detail**: duration, average, lowest (from the curve), highest, calories; the heart-rate curve with
  Polar's zones shaded behind it; time and share in each zone.
- **Polar's five zones** (50, 60, 70, 80 and 90% of your maximum: Very light, Light, Moderate, Hard, Maximum).
  Your maximum is typed once in Train › Workouts › Heart-rate zones (120–230 bpm), the value set in Polar Flow;
  until then the zones use the highest heart rate in your last 12 months of workouts, and say so.
- **Calories are labelled** "active" or "total" by what Polar sent to Health Connect, so you can see which of
  the two numbers (1369 in Polar Flow, 617 in Health Connect) came through.

**Heart-rate curves**

- Each workout keeps its heart-rate curve: the mean every 5 seconds, from the app that wrote the workout
  (new table `workoutHr`, database version 4; Undo of a sync removes its curves too). About 1,500 numbers for
  a 2-hour match.
- The curve is worked out on the phone by the Android app 1.0.3 and sent inside the workout's record. A
  workout's own heart-rate series has thousands of samples; the Android app has always held back heart-rate
  records of more than 10 samples, since one such series is larger than a message can carry.
- Once an app that sends curves connects, the web app asks once for a full sync, which fills in the curves
  for every workout Health Connect still holds (the 30 days before your first sync, onward). Phones on the
  Android app 1.0.2 are not asked, and their workouts show "No heart-rate curve for this workout yet".

**Train wording**

- The week grid reads "1 workout · 45 min" in place of "1 × 45 min".
- Train › Week: "N sessions logged this week, H h. Workouts one by one ›".

**Smaller shell**

- The backup library (`dexie-export-import`) now loads only when you export, check or restore a backup:
  shell JS 149.7 → 133.2 KB gz, which leaves room under the 150 KB budget.

## Android app 1.0.3 (source in `android/`, not yet built)

- `HrCurve.kt` (new): the 5-second curve, the same rule as the web app's (means, 0 for a slot with no sample,
  no curve when fewer than one slot in ten has a sample, readings above 250 left out, at most 20,000 slots).
- `HcSync.kt`: for each workout it sends, reads the heart-rate series over the workout's window from the same
  app (Polar Flow) and adds the curve; a failed read leaves the workout without a curve.
- `RecordJson.kt`: the workout record carries `hrCurve: {step: 5, bpm: [...]}`.
- `Bridge.kt`: the hello lists `features: ["hrCurve"]`; protocol stays v2, nothing else changes.
- Version 1.0.3. JVM tests: 21 pass (6 new in `HrCurveTest.kt`), compiled with Gradle's Kotlin 2.0.21 in the
  cloud workspace. The classes that use Health Connect are compiled by the GitHub build only.
- Known limit: a workout whose heart-rate series reaches Health Connect after the workout record (in a later
  sync) gets no curve until the next full sync. Not yet seen on your phone; the first 1.0.3 sync will show it.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 382 pass, 10 skipped (new: curves from records and from the phone, a malformed curve refused, zones, durations, join of workouts, the one-time full sync only for an app that sends curves, the focus-card insert) |
| Playwright, Chromium (Pixel 7), production build | 182 pass. New: a synced Polar workout with its curve shows in My focus, Train › Workouts and its detail (numbers, curve, zones against the highest on record, then against a typed maximum); axe on the list and the detail |
| Playwright, Chromium, staging build | 4 pass |
| Bundle budget | shell JS 133.2 KB gz of 150; CSS 14.8 of 15; service worker 6.4 of 10 |
| Lighthouse CI, 3 runs | assertions passed |
| Android JVM tests | 21 pass |

Fixed in a test: the Health Connect Undo test checked "14 readings and 1 workout new" before the new sync had
run, as the undone line says the same words; it now waits for the new line.

## Upload

`release/mi-pwa-v1.10.0-alpha.15-staging.zip` into `/staging/`: folder 1 first, then folder 2.

## On the phone

- [ ] Settings › App version: 1.10.0-alpha.15 · staging.
- [ ] My focus: a Latest workout card (with the Android app 1.0.2 it shows the workout without a curve).
- [ ] Train › Workouts: your workouts by day; open the 12 Dec beach-volley session. Which calories does it show,
      and are they marked active or total?
- [ ] Train › Workouts › Heart-rate zones: type the maximum from Polar Flow (physical settings) and Save.
- [ ] After the Android app 1.0.3 is installed: one sync (it reads everything once), then the 12 Dec session
      shows its curve; compare its zone times with Polar Flow's.
