# Release v1.2.0 (biological age on Today, and large on the Bio-age screen)

Replaces v1.1.0, which was checked in staging but not uploaded to production. Data pack: v08. Personal data: no change.

## What changed

- **Today: a Biological age card**, below This week’s momentum. It shows once any method has a value, and stays hidden until then. Each method is a tile with its age in large type, how far it sits from your calendar age ("14.5 y younger", "2.1 y older", or "Same as calendar" within half a year, as the dashboard counted it), and a Details link to the Bio-age screen.
- **Bio-age screen:** the same tiles at the top under "Your results", in place of the calendar card when there is a result. The detailed method list stays below.
- **Colour signature:** a sea-green top strip and a light sea tint on the card; tiles have a left strip and chip in their method's colour (PhenoAge sea green, KDM ocean blue, DEXA gold). An "older" result shows in amber, as warnings do elsewhere.
- **Honest wording:** the headline reads "Your blood work reads younger than your years" only when every blood-based clock with a value (PhenoAge, KDM) is at least half a year younger; otherwise it reads "Your biological age". The DEXA tile is marked "heuristic" and never sets the headline. The footer names the draw and scan dates; each difference uses your age on that date, which is why the calendar age shows one decimal.
- **Fix:** going straight from one Profile form to another (Body → DEXA) showed the previous form's "Saved" screen. Each form now starts fresh.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 187 pass (3 new: the summary, its wording, the empty case) |
| Playwright, Chromium, Pixel 7 size | 65 pass (Today card and its Details link; no card without a result) |
| Accessibility | axe-core 4.14: no serious or critical issues, also on Today and Bio-age with all three results |
| Lighthouse CI (3 runs, best run) | performance 93 (runs 93, 82, 87); accessibility 100; best practices 100; SEO 100; CLS 0.02 |
| Bundle budget (gzip) | shell JS 131.1 KB of 150, CSS 7.6 of 15, others unchanged |

## Upload

Staging first: `mi-pwa-v1.2.0-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.2.0.zip` into the root, with the after-upload checks in `release-v1.0.0.md`.

## Results (to fill in)

- [ ] Staging on the phone: the Today card and the Bio-age tiles with your own results.
- [ ] Production: the v1.0.0 after-upload checks.
