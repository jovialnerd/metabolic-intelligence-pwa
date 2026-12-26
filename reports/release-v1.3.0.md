# Release v1.3.0 (guided weekly review)

Replaces v1.2.0, which was checked in staging but not uploaded to production. Data pack: v08. Personal data: no change to existing rows; reviewed weeks are a new setting per week (`review.YYYY-MM-DD`), kept in Export backup.

## What changed

The Weekly review was a read-only summary with nothing to tap and no word on where its numbers came from. It is now a guided routine over one Monday–Sunday week.

- **Week picker:** opens on this week (on a Monday, on the week that just ended); ‹ › moves between weeks, never past this one.
- **1 · Is this week’s data in?** One line per weekly source, each with a done / to do / for information mark and the button to fix it:
  - Morning check-ins: mornings with HRV out of the days so far (one gap allowed while the week runs) → Log a morning, or import polar_daily.csv.
  - Polar workouts: count this week and the last Polar data date → Import Polar export when nothing came in for a week.
  - Body scan (Withings): a reading this week, or the last one → Add a reading, or Withings export.
  - Recovery sessions: done out of your Train target → Log a session, or Set a target.
  - Blood draw, DEXA and usual diet appear only when they are due or overdue; never-entered sources stay on the Inputs hub.
- **2 · How did recovery go?** A Monday–Sunday strip of each morning’s readiness (the same rule as Today: ready, caution, easy day, or no verdict), counts of nights with HRV under its band and night heart rate over its baseline, training hours against the week before (Polar workouts only; recovery sessions are counted in step 1), and the 28-day chart with a readable key under it.
- **3 · Anything to change?** Only what the data shows: two easy-day mornings in a row (the readiness rule’s lighter-week cue), HRV under the band on 3 or more nights, each Stack upper-limit flag → Open Stack; next week’s training days, rest days and match → Set your week / Change; the recovery target → Change.
- **4 · Mark the week reviewed:** an optional note and one button. Afterwards it shows when, the note, Edit note and Undo.
- **Today:** on Sunday (this week) and Monday (last week) This week’s momentum shows “Your Sunday review is ready · 10 min” until that week is reviewed, then “This week is reviewed”.
- **The long game**, below the steps: the biological-age tiles (or what the next blood draw needs), marker coverage folded with the count of categories measured and Next step links, and the old v4 pillar map folded, each pillar now a link.
- The HRV, VO₂max, Training and Stack tiles are gone: their content now sits in the steps (VO₂max stays on Profile).

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 198 pass (11 new for the review’s weeks, steps and wording) |
| Playwright, Chromium, Pixel 7 size | 66 pass (a Sunday review from Today’s nudge to Undo; wide-screen layout and links) |
| Accessibility | axe-core 4.14: no serious or critical issues, also on the review and Today with a month of check-ins |
| Lighthouse CI (3 runs, best run) | performance 91 (runs 89, 91, 91); accessibility 100; best practices 100; SEO 100; CLS 0.02 |
| Bundle budget (gzip) | shell JS 135.4 KB of 150, CSS 8.4 of 15, others unchanged |

## Upload

Staging first: `mi-pwa-v1.3.0-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.3.0.zip` into the root, with the after-upload checks in `release-v1.0.0.md`.

## Results (to fill in)

- [ ] Staging on the phone: Today › Weekly review ›, work the four steps with your own week, mark it reviewed, see it on Today.
- [ ] Production: the v1.0.0 after-upload checks.
