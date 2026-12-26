# Release v1.10.0-alpha.2 (staging only) and the Android app 1.0.1

Date: 2026-12-11. Production stays on v1.8.0. A fix round after a sync on the phone stayed at
SYNCING for over 10 minutes (the 13:52 sync before it had stored 142 readings and 30 workouts).

## What changed

**Web app (staging)**

- A sync can no longer stay at SYNCING. It ends after 3 minutes by the wall clock, which is also
  checked when the page comes back from the background (a background page's timers pause).
- The Health Connect card shows each step: asking the Android app, receiving records (count and
  seconds), storing, waiting for the app to confirm.
- **Stop** ends a running sync; nothing is stored and the next sync sends the same records again.
- When the Android app has no Health Connect access, the card says so and offers **Allow access**,
  which opens Health Connect's screen and then syncs.
- When Health Connect refuses because the app was not on screen, the card says to keep the app
  open until the sync finishes.
- When the records are stored but the Android app does not confirm, the card says the records are
  stored; the next sync sends them again and the duplicates are skipped.

**Android app 1.0.1**

- Every request gets an answer: replies are retried like record batches, any failure while reading
  Health Connect is passed to the web app with its reason, and a request that arrives before the
  app is ready is answered instead of dropped.
- A refusal because the app was in the background is told apart from missing access.
- The bridge log is also saved in the app's private storage (`bridge-log.txt`, 256 KB at most), so
  it survives Android ending the app. It logs message types, ids, counts and timings, and a record
  batch only by its size, never readings.
- Diagnostics opens with the last 40 lines of that log, and has "Show the saved log (last 300
  lines)" and "Delete the saved log".
- Each sync logs how long Health Connect took to read, how many records and batches went, and
  whether the web app stored them.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 280 pass, 10 skipped (5 new: steps, Stop, the 3-minute limit, no access, records stored but not confirmed) |
| Playwright, Chromium (Pixel 7), 3 workers | 148 pass (2 new: Allow access when the app has none; an app that never answers shows where the sync is, and Stop ends it) |
| Bundle budget | shell JS 149.0 KB gz of 150 |
| Lighthouse CI, 3 runs | assertions passed |
| Android JVM tests | 9 pass (JSON writer, message batches); GitHub runs them again with the build |

Browser tests and Lighthouse ran in the cloud workspace with its installed Google Chrome.

The shell is 1 KB under its budget. The next feature that adds to it should move code out to a
lazily loaded chunk, or the budget should be raised on purpose.

## Upload

1. `release/mi-pwa-v1.10.0-alpha.2-staging.zip` into `/staging/`: folder 1 first, then folder 2.
   Nothing changes at the site root.

## Phone checklist

- [ ] Install `mi-staging-<run>.apk` from the new GitHub run over the old one (same key, data kept).
- [ ] Open it, then Settings › Inputs: what is due › Health Connect: Sync now. The card shows each step.
- [ ] If it stops with a message, take a screenshot of the card.
- [ ] Long-press the icon › Diagnostics: screenshot the log lines at the top.
- [ ] Today, Train, Insights and Profile show the same workout, night and weigh-in.
- [ ] Sync now again: nothing new, already stored.
- [ ] A Polar export imported beside the sync stores no workout twice; a night lands on the same date.
