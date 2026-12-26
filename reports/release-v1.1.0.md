# Release v1.1.0 (DEXA age from a real scan)

Replaces v1.0.1, which was checked in staging but not uploaded to production. Data pack: v08. Personal data: no change; DEXA rows already typed are read as they are.

## What changed

- **DEXA age is calculated.** Biological age › DEXA now shows the BioAge dashboard's 3-pillar age (bone 35 %, muscle 40 %, adipose 25 %, then pulled 15–35 % toward calendar age), with the three pillar ages under it.
- **Ported from the dashboard's code, not its formula card.** The card shows simpler numbers (0.010 g/cm²/yr, 0.06 kg/m²/yr, VAT 0.50 kg) than the code computed (0.008, 0.05, VAT 0.40 kg, log curves above peak, pillar limits 25–90, hip BMD and low-ALMI adjustments, the pull toward calendar age). The app uses the code, so it gives the number the dashboard gave. Checked against the dashboard's own function on 50,000 random inputs: the same age and pillar ages every time.
- **The dashboard's osteoporosis branch never ran** (`T < −2.5 → +10` sits after `T < −1.0`), so it is left out here too; a comment in `src/engine/dexa.ts` says so.
- **Unlock rule, as for PhenoAge and KDM:** all nine inputs from one scan date (spine and hip BMD, T-score, TBS, ALM, lean symmetry, VAT, A/G ratio, FMI; the Z-score is not used) plus a measured height for ALMI, and a birth date. Estimates from the dashboard never count. Until then the pill says LOCKED · n/10 and lists what is missing.
- **Height on the DEXA form and in dexa.csv** (`height_cm`), since the scan report states it and ALMI needs it.
- **Wording:** labelled as the dashboard's heuristic with no published validation, to read as a trend between your own scans, not as a measured biological age. The WHO T-score category stays beside it.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 184 pass (17 new: dashboard parity on 10 branch cases, unlock rules) |
| Playwright, Chromium, Pixel 7 size | 64 pass (1 new: type a scan, locked without height, 45.9 y with it) |
| Accessibility | axe-core 4.14: no serious or critical issues, also on the DEXA form and on Biological age with a scan |
| Lighthouse CI (3 runs, best run) | performance 92 (runs 85, 92, 87); accessibility 100; best practices 100; SEO 100; CLS 0.02 |
| Bundle budget (gzip) | shell JS 130.3 KB of 150, CSS 7.3 of 15, others unchanged |

## Upload

Staging first: `mi-pwa-v1.1.0-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.1.0.zip` into the root, with the after-upload checks in `release-v1.0.0.md`.

## Results (to fill in)

- [ ] Staging on the phone: Profile › DEXA › New scan with height; Biological age shows the DEXA age and its three pillars.
- [ ] Production: the v1.0.0 after-upload checks.
