# Release v1.10.0-alpha.66 (staging only): Option B kept; Your First Week in Edit Today and You

Built on 24 December 2026 from alpha.65. Production stays on v1.8.0.

## Why

Nova, 24 December:
- "what happens with the "Your First Week" card after the first week is in the past": it went on day 8, with no way
  back to the week's screens.
- "Let's try option 3" (a lasting way back to the first week).
- "why, regardless of the chosen layout the "Quick Jump Test" card id always on Today screen": the first-week block
  (Your First Week and the setup's daily test) stood outside the cards a layout arranges, for days 1–7.
- "Let's keep Option B and separate "Your First Week" group under "Your Morning Card"".

## What changed

- **Option B is kept** (layouts by profile, alpha.65). Option A's free top three is not offered.
- **Edit Today › Your First Week** (`src/today/first-week-prefs.ts`, setting `today.firstweek`), under Your Morning
  Card, for the seven days after setup only:
  - *Your First Week*: "Today's small step, day N of 7; on day one, your blueprint";
  - the setup's daily test by its name (*Quick Jump Test*, or the test the setup chose): "The first week's daily test;
    you can still log it in the check-in";
  - both on to start, saved with Confirm, kept after a reload;
  - a coach-only setup has one switch, *Your Blueprint*, as it never had the test card.
- **Do Next** waited during the first week because the test card asked for the same reading. With that card switched
  off it now shows in the first week too, leading with the test.
- **You › Your first week** (a row in You, to `#/today/first`): "Day N of 7: the steps and the week so far" during the
  week, then "The seven first steps and the week in short". Not shown for a coach-only setup. The week's screens open
  as they did; after the week they show day 7.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 897 passed, 10 skipped (alpha.65: 896). New in `tests/unit/first-week.test.ts`: the switches start on and keep only true or false;
  the coach-only test.
- **Full run (Chromium, four sizes):** 405 passed, 2 skipped, none failed (alpha.65: 401 of 402, fixed then). New in `e2e/first-week.spec.ts`: on day 3 the test card off, the
  week card still there, Do Next asking for the Quick Jump Test; both off, nothing of the first week on Today, kept
  after a reload; after the week no group in Edit Today, and the You row opening the week's list; the row's day during
  the week; no row for coach-only.
- **Staging end-to-end:** 17 of 17
- **Budget:** all lines pass; app shell 141.3 of 150 KB, staging 141.5, CSS 14.9 of 15 KB, lifestyle pack
  62.6 of 80 KB.
- **Lighthouse:** accessibility 1.0. Performance 0.52–0.55 (alpha.65: 0.52–0.55), total blocking time 1.48–1.84 s,
  below the 0.85 assertion as since alpha.39.

## Not built, not tested

- **Not built:**
  - the first-week cards are not cards of the layouts: while they show they stay above the layout's top, and only
    these switches hide them;
  - Reset to default in Edit Today resets your cards, not the morning card's or the first week's switches (as before);
  - the week's screens keep "Today › Your First Week" as their path and go back to Today, also when opened from You;
  - the "Day 3 of 7" line in the morning card (offered, not chosen);
  - anything alpha.65 lists as not built.
- **Not tested:** the switches on a real phone and iPad, and WebKit; text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.66-staging.zip`, SHA-256 `ca6c2744c337c91e`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.66-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `d987a59e5ced6fe5`.
- **To reverse:** upload alpha.65's zip. `today.firstweek` is then left unused, and both cards show for the week.
- **Not committed.** Production waits for Nova's go.
