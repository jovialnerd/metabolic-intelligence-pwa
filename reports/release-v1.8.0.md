# Release v1.8.0 (a Settings tab with every warning, cards and type like the Withings app)

Builds on v1.7.0 (packaged, not yet uploaded) and contains it: uploading v1.8.0 alone is enough. Data pack: v08. Personal data: nothing moves; nothing new is stored.

Design: canvas boards 42–45 (round 2).

## What changed

- **Top of Today:** your photo is 42 px (was 56) with no ring. The greeting, the date and day-type pill and the "1 limit flag" chip are gone, so the tabs start right under the header. Header: photo (opens Profile) · bell · + morning check-in · weekly review.
- **Settings, a new last tab:**
  - **Warnings and notifications** first: one row per warning, only while it applies, each leading where it is fixed. The rows: stack over an upper limit (to Stack); backup due (to Data & backup); inputs due (to Inputs); the phone may clear your data; a new version is ready (Update button); a newer data pack; the weekly review on Sunday and Monday (to the review). With nothing waiting: "Nothing needs you right now."
  - **Your data:** Profile & inputs, Inputs: what is due, Import a file (moved from the bottom of Markers).
  - **This device:** Data & backup.
  - **Setup** (moved from My focus) and **Install the app** (until installed).
- **The bell** shows a dot when anything is waiting and opens Settings. The Settings tile shows the count. Both read the same list as the card, so they always agree.
- **Removed from elsewhere:** Today's backup card, the "new version" banner at the top, the Sunday review button in This week. Kept where they explain the screen: the deload advice on Readiness, out-of-range labs on Markers, notices in the day plan, the STAGING banner.
- **Data & backup:** the one Backup card comes first, marked Due or Up to date. The Data button left Today's header; Data & backup is reached from Settings.
- **Cards and borders, both looks:** no outline on cards and tabs in the dark look, one neutral hairline in the light look. Gone: the readiness card's gold ring, the thick top bars on the day plan and bio-age cards, the daily line's side bar, the coloured strips on the HRV, heart-rate, sleep and bio-age tiles, the gold next-window outline, the 2 px outlines on today's day in Train's week and on the chosen feeling, and coloured outlines on plain buttons. The current tab, the current dock item and today's day show by a fill and a bold label. Keyboard focus rings are unchanged.
- **Type:** one family, Inter, as one variable-weight file (48 KB) in place of three Inter weights and Space Grotesk (98 KB). Headings and numbers are Inter too.

## Correction to what I told you in the assessment

The app did ship its fonts (Inter and Space Grotesk, inside the app). I said it shipped neither; that was wrong. v1.8.0 keeps Inter, now as one smaller file, and drops Space Grotesk.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 243 pass (10 real-file checks skipped without the files) |
| Playwright, Chromium, phone size | 140 pass, axe in light and dark included (new: the Settings tab) |
| Warnings across screens (`e2e/alerts.spec.ts`) | the bell, the Settings count and the card agree as the stack flag, a due backup (made by a check-in, cleared by an export) and an input due come and go; each row leads to its screen; the bell opens Settings; Markers no longer ends with the links |
| Under load (4 workers, each test twice) | 68 pass (`alerts`, `focus`, `regression`, `import`, `stack`, `today`) |
| Lighthouse CI (7 runs), splash playing | performance best 95 (95, 93, 93, 95, 95, 91, 95); accessibility 100; best practices 100; layout shift 0.002 |
| Bundle budget (gzip) | shell JS 147.0 KB of 150, CSS 13.1 of 15, import worker 17.9, data pack 100.8, service worker 5.8. The Settings tab loads on first use |

Found and fixed on the way: the hidden ", 2 waiting" label of the Settings tile, placed past the edge of the scrolling tab row, made the page 1,074 px wide on a phone, so the browser zoomed out. The tile now holds it; a test checks the page is never wider than the screen.

## Upload

`mi-pwa-v1.8.0-staging.zip` to staging first, then `mi-pwa-v1.8.0.zip`: folder 1, then folder 2.

## Results (to fill in)

- [ ] Today starts with the header and the tabs; the photo is smaller; no greeting or date.
- [ ] The bell shows a dot; it opens Settings; the rows there match what you expect (the magnesium flag, a backup due).
- [ ] Settings › Your data opens Profile, Inputs and Import.
- [ ] Dark and light: no coloured outlines on cards or tabs.
- [ ] The v1.0.0 after-upload checks.
