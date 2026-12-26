# Release v1.7.0 (Today's top tabs, My focus cards you choose, the Health Score, the Withings-style dark look)

Builds on v1.6.1 (packaged; upload it first or go straight to this one: v1.7.0 contains it). Data pack: v08. Personal data: nothing moves; one new setting (`today.focus`) is written when you first confirm your cards.

Design: canvas boards 35–41 (My focus, Edit, Plan tab, Match day and Markers in the new look, Health Score tab, a capacity).

## What changed

- **Top tabs on Today:** My focus · Health Score · Readiness · Plan · Body · Bio-age · Week. Each tab shows its own content; the current tab is marked and scrolls into view. Setup and Install stay at the bottom of My focus.
- **My focus, your cards:** Edit opens the picker. Tick the cards to show, drag ≡ to order them (or focus ≡ and use the up and down arrows), Reset to default, Confirm. Defaults: Readiness, Today's plan, Night signals, How you feel, Biological age, This week. More: Health Score, Body composition, Daily line, Stack check. The choice is kept in the personal database, so a backup carries it. Back without Confirm changes nothing.
- **New compact cards:** Readiness in one word with the rule's count; Today's plan with the next window and doses ticked; Night signals with a 7-night HRV line, night heart rate and sleep; Body composition (weight and its 30-day change, muscle, fat); Stack check (upper-limit flags); Health Score.
- **Health Score tab:** the Performance Impact tab of your BioAge dashboard, from the snapshot already on the phone. Summary (average of the 8 capacities) on a scale between typical at 65 and peak at 33; "As entered" and "No supplements"; one card per capacity with the dashboard's three bars and what this app has measured or the v08 test that would measure it. Always labelled "Dashboard estimate", with a short "Why estimate" panel. Tap a capacity for its detail: the three bars, your measurement (VO₂max placed on the dashboard's age ranges), the systems behind it with the dashboard's scores and what measures each (same wording as Markers › Systems), and the dashboard's explanation, marked as its own text.
- **The dashboard's scoring, ported line for line** (`src/engine/capacity.ts`): 20 system scores and 8 capacities. "No supplements" re-runs it with every dose at 0. An old dashboard estimate (its DXA values) is never counted as a measurement.
- **Dark look:** Withings-style (ground #111111, cards #2A2A2A, links #8FA0FF, buttons #25368A) replaces Evening; Coastal stays the light look; Light, Dark or Auto as before. In the dark look the dock floats as a pill and cards have 24 px corners and no borders.
- **Header:** your photo or initial (to Profile), a + for the morning check-in, the weekly review and Data; the date and the greeting below.

## Checks of the data

- On the real BioAge page, the port gives the dashboard's own numbers: the page's calculateScores and renderAgingPerformance were run in the test (never in the app) and compared on its saved inputs and on 400 varied copies, both views: identical for all 20 systems and 8 capacities (`tests/real/real-health.test.ts`). On your file that is 91 % as entered and 85 % with no supplements, as on board 40.
- Cross-screen: the Health Score's numbers are the same on the tab, the capacity detail and the My focus card, and follow the As entered / No supplements choice on all three; a system's measured signal reads the same on the detail and in Markers › Systems; the card choice survives a reload and a backup restore.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 240 pass (10 real-file checks skipped without the files); real-file parity run separately: pass |
| Playwright, Chromium, phone size | 134 pass, axe in light and dark included (new: every Today tab, the picker, the Health Score with data and a capacity, My focus with every card) |
| Cross-screen and new-feature specs under load (4 workers, each test twice) | 52 pass (`focus`, `regression`, `import`, `stack`) |
| Lighthouse CI (7 runs), splash playing | performance best 88 (88, 85, 83, 78, 87, 80, 86); accessibility 100; best practices 100. Control: v1.6.1 measured in the same container at the same time scored 77–82, so the container was slower than at v1.6.1's release. Layout shift 0.017 (a first build without the card copy on the device scored 0.43; fixed) |
| Bundle budget (gzip) | shell JS 147.5 KB of 150, CSS 12.7 of 15, import worker 17.9, data pack 100.8, service worker 5.9. The picker and the Health Score load on first use (precached, so offline too) |

## Upload

`mi-pwa-v1.7.0-staging.zip` to staging first (new layout), then `mi-pwa-v1.7.0.zip`: folder 1, then folder 2.

## Results (to fill in)

- [ ] Today: the seven tabs; My focus shows the six default cards.
- [ ] Edit: untick one, add Health Score, move a card, Confirm; reopen the app: the same cards in the same order.
- [ ] Health Score: about 91 % as entered and 85 % with no supplements (your dashboard). If it says to import the dashboard, the snapshot on the phone predates the Performance Impact data: import the BioAge page again in Markers › Import.
- [ ] Dark look on the phone (Today › Data › Dark), then Auto.
- [ ] The v1.0.0 after-upload checks.
