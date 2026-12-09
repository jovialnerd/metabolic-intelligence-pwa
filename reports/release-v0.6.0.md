# Release v0.6.0 (milestone 4 of 4: wide views and release checks)

Data pack: v08 (unchanged). Personal data: no schema change (stack.csv rows use the existing `stackConfig.batchId` index).

## What changed

- **Insights** (design boards Weekly review and Network), the sixth tab on screens 1024 px wide or more; on a phone it opens from the Weekly review card on Today:
  - **Weekly review:** the 12 v4 pillars with where each lives in the app; this week's HRV, VO₂max, training hours and stack (with limit flags); HRV, overnight heart rate and training over 28 days, drawn once 7 nights are logged; the PhenoAge and KDM status with the missing markers; marker coverage by v08 category (what you have measured, what is missing, the next step).
  - **Network:** the 20 cell systems, coloured by how they can be measured (lab or home marker, specialty test only, no human marker yet), sized by the cascade links in your BioAge dashboard's snapshot. Picking a system shows its v08 category, markers, your latest value, graded ingredients and its links. Links that name systems outside the 20 are counted, not drawn. The dashboard's scores are not shown.
- **stack.csv** (promised in the v0.4 and v0.5 records): one row per dated change (dose in g, mg or µg; window; active or stopped). Rows are matched to v08 ingredients by id or name; unknown names are left out and listed; a changed dose for the same date and a dose over 10 times v08's are held for Keep or Skip; importing the same file twice adds nothing; Undo removes the batch. Template download on Import and the Inputs hub; the Supplements card now points to it.
- **Undo for typed entries:** Undo beside a saved jump or field test and a logged recovery session; Data & backup lists the last 12 entries typed in any form, each with Undo.
- **Data-pack swap:** a unit test swaps in a changed pack and checks every personal row survives; the Stack builder shows an amber card for stack items whose ingredient is no longer in the pack.
- **Release checks:** axe-core on every screen, Lighthouse CI, a gzip bundle budget, and an installable-manifest test; the last three run in GitHub Actions too.
- Fixes found while testing: a dose-window tick could be undone by a re-render that landed before the tick was stored (the tick now shows at once and the stored row follows); the Insights coverage table could not be reached by keyboard (now focusable, with a label); two dashboard systems (PI3K/AKT, mitochondrial dynamics) lost their outgoing links; the wide layout was held at phone width; the Network and RFD notes sent you to menus that do not exist (they now link straight to Import old dashboard).

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 160 pass (new: marker coverage, network links and aliases, pack swap keeps personal rows and flags a stack item whose ingredient left, stack.csv: recognition, units, matching, duplicates, held rows, Undo), real-file tests skipped |
| Real files, local only | BioAge dashboard: 66 cascade links drawn, 8 naming systems outside the 20 (proteostasis ×2, gene expression, angiogenesis, muscle contraction, immune senescence, satellite cells, bone) |
| Playwright, Chromium, Pixel 7 size | 59 pass (new: axe on 24 screens, installable manifest, Insights at 1280 px, Insights hidden at phone size, Undo of typed entries, stack.csv import) |
| Accessibility | axe-core 4.14 (WCAG 2.1 A and AA): no serious or critical issues on 24 screens |
| Lighthouse CI 0.15.1 (Lighthouse 12.6, simulated mobile) | 3 runs: performance 89–90, accessibility 100, best practices 100, SEO 100; LCP 2.4–2.7 s, TBT 220–260 ms, CLS 0.046 |
| Bundle budget (gzip) | shell JS 123.6 KB of 150, import worker 17.9 of 30, CSS 5.1 of 15, data pack 100.8 of 150, service worker 5.8 of 10 |
| Outside origins in the build | none fetched (CSP is self only); the only addresses are evidence links in the data pack, opened by a tap, and the SVG namespace |
| WebKit | runs in GitHub Actions after the push |

Notes on the checks:

- The Lighthouse performance floor is 0.85, not 0.90: simulated mobile throttling moves the score by a point or two between runs (89 and 90 here), so a 0.90 floor would fail CI at random. 0.85 still catches a real regression. Accessibility must be 0.95 or more; best practices warns below 0.90.
- Lighthouse 12 no longer has the PWA category or its installability audits, so installability is checked by a Playwright test instead: the manifest is linked and fetched, is `standalone`, and has 192 px, 512 px and maskable icons.
- New dev dependency: `@axe-core/playwright`. Run `npm install` once after pulling.

## Staging upload and phone checks

Result: passed on the phone and on a laptop browser (Network with the BioAge dashboard imported), 2026-12-09 (reported by the user). Found during the check: the Network note pointed to a menu that does not exist; fixed before this record (the zip was rebuilt as 0.6.0).

- [x] Upload `mi-pwa-v0.6.0-staging.zip` (folder 1, then folder 2); Update offered; Data & backup shows 0.6.0.
- [x] Today: tick a dose; the tick shows at once and is still there after closing and reopening the app.
- [x] Train › RFD: save a jump, tap Undo; Train › Recovery: log a session, tap Undo.
- [x] Today › Data & backup: "Entries you typed" lists what you typed, each with Undo.
- [x] Markers › Inputs: the Supplements card offers stack.csv; the template downloads.
- [x] Today: the Weekly review card opens the review on the phone.
- [x] On a laptop browser or a tablet in landscape (1024 px or wider), staging address: Insights is the sixth tab; Weekly review; Network: pick a system. (A laptop browser has its own storage, so import the BioAge dashboard there to see the links.)
