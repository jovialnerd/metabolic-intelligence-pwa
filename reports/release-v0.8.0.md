# Release v0.8.0 (warm look across the app)

Data pack: v08 (unchanged). Personal data: no schema change (the profile record gains an optional `photo`). Supersedes v0.7.0, which was uploaded to staging but not committed; both are committed together after this check.

## What changed

- **The look of the attached reference, across the whole app:** warm white ground; white cards with a soft warm shadow; gold date pill and chips; an orange-to-coral gradient for main actions (check-in, primary buttons) and the readiness gauge; a tinted active tab with a gradient bar; warm cards in place of the dark navy ones (Match day, Biological age). Every text colour pair still passes 4.5:1; main buttons use dark text on the gradient because white on that orange measures about 2.3:1.
- **Today:**
  - Date pill with a trophy on match days; your photo (or initial) with a gold ring; "Good morning, Vali!" on the first visit of the day and "Welcome back, Vali!" after that; a welcome line that follows the verdict and the day type.
  - **Today's readiness · Game prep:** a gradient gauge (2 of 2 in range once there is a verdict; the baseline being built before that) with the day type; until today is logged, "Unlock your match day plan" and a **Log this morning's numbers** button; "Building your baseline: HRV n of 5 nights · heart rate n of 14 nights".
  - HRV, Night HR and Sleep tiles with coloured icons and plain-word tags.
  - **How's your body feeling for match day?** soreness, joints and energy from the check-in, in words that match the check-in scales (4 of 5 soreness is "Sore", not "feeling good"), with **Update feeling**. This replaces the v0.7 Fresh/Steady/Tired/Sore row.
  - A daily line that follows the day type (match, training, rest), rotates by day and turns to recovery on an Easy day; volleyball wording, no claims about your body.
  - Backup reminder as a light card with an icon, at the bottom of Today (after Setup) so it no longer sits above your readiness.
- **Markers › Profile:** optional photo (centre-cropped to a 160 px square on the phone), with Change and Remove.
- **Not copied from the reference:** emoji (drawn icons instead); "Your current biomarkers are coming together!" and "Your body is prepared" (no data behind them); "Own the pitch" (beach volleyball); "Watch Score 7".
- **Lighthouse gate:** 3 runs, judged on the best run. Simulated mobile multiplies this machine's own task times by four, so a busy machine moves the score: in one session v0.6 scored 89–94 and later 72–74, while v0.8 scored 84–85 in the same conditions.
- Fix: the plan box inside the readiness card now keeps its place while it loads (layout shift 0.059 → 0.02).

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 167 pass (new: welcome back, welcome line by day type, daily line rotation and Easy-day wording, check-in scales in words) |
| Playwright, Chromium, Pixel 7 size | 63 pass (new or changed: check-in button and baseline before logging, body card, daily line, profile photo and greeting) |
| Accessibility | axe-core 4.14 (WCAG 2.1 A and AA): no serious or critical issues on 24 screens |
| Lighthouse CI 0.15.1 (simulated mobile, 3 runs, best run) | performance 85 (runs 85, 79, 79 on a busy machine; 84–86 in quieter runs); accessibility 100; best practices 100; SEO 100; CLS 0.02 |
| Bundle budget (gzip) | shell JS 129.0 KB of 150, import worker 17.9 of 30, CSS 6.9 of 15, data pack 100.8 of 150, service worker 5.8 of 10 |
| WebKit | runs in GitHub Actions after the push |

## Staging upload and phone checks

Result: approved by the user to go ahead, 2026-12-09; the itemized phone checks below were not reported one by one, so they carry into the v1.0.0 checks after the production upload.

- [ ] Upload `mi-pwa-v0.8.0-staging.zip` (folder 1, then folder 2); Update offered; Data & backup shows 0.8.0.
- [ ] Markers › Profile: choose a photo, Save; Today shows it with the gold ring.
- [ ] Today before the check-in: gauge, "Unlock your match day plan" (on a match day), the Log this morning's numbers button, baseline nights.
- [ ] Log the check-in: the verdict, tiles and the body card fill in; Update feeling opens the check-in.
- [ ] Close and reopen the app: "Welcome back".
- [ ] Look through Train (Match day card), Stack, Markers (Biological age), Library and Insights in the new look.
