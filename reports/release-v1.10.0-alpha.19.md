# Release v1.10.0-alpha.19 (staging only): go-to-market milestone 2, the science foundation

Date: 2026-12-15. Production stays on v1.8.0. Android app: 1.0.3. Includes everything in alpha.18 (the built-in
reference content), which was not uploaded on its own.

## Why

Second milestone of the PWA go-to-market plan: the science foundation. The content comes from the doc
"Metabolic Intelligence: science foundation" and follows its decisions (Dec 2026):

- Two references for every marker: about **25**, and the **user's own age band** from their birth date. No fixed
  older age (the dashboard's 33 and 65 are gone from these screens).
- **One value for all adults.** Where a source reports two groups, the app holds their midpoint. No sex-specific
  text or values.
- Three levels per topic: **Simply** first, **For you** with the user's own markers, **The science** one tap
  away, each claim with its sources, an A–D grade and who was studied.
- Nothing projected: the app shows trends since the first entry, never a predicted number.

## Review before you upload: what the build adds to the public site

`src/content/science-v1.json` (9.5 KB gz, loaded only when a screen that shows it opens, kept for offline use):

| Part | Holds | Shown in |
| --- | --- | --- |
| Sources | 35 papers and the Statistics Canada tables: short citation, link (DOI), whether read in full | Every science list |
| Reference values by age | 26 references: VO₂max, grip, ALMI, fat mass index, android/gynoid ratio, blood pressure, resting heart rate, pulse wave velocity, HRV and heart rate lying down, 13 blood markers, HbA1c, and testosterone ("no single adult reference") | Markers, Markers › Systems, Train › RFD, system pages, the goal path |
| 20 system pages | 8 sourced (NAD⁺, inflammaging, mitochondria, hormones, mTOR, AMPK, autophagy, sirtuins); 12 labelled "The dashboard's account, not yet sourced" | Library › Biology › Systems, a page each |
| Power goal path | Why it matters, what drives it, what to do (4 graded actions), what to measure (5 measures) | Train › RFD › Power goal |
| Cold-water rule | Simply, 3 graded findings, the heart-risk caution | Train › Recovery |

Nothing personal is in the file; a unit test fails if "my", "Nova", form inputs, the protocol or any
sex-specific word gets into it.

**Flagged for checking before production:** the 16 Statistics Canada rows (blood pressure, resting heart rate,
13 blood markers) came through an automated summary of their PDF. The app shows "being checked" beside them,
and labels the 13 blood markers "Typical at…" because they describe typical Canadians, not a healthy range.
Compare with `https://www150.statcan.gc.ca/n1/pub/82-626-x/82-626-x2013001-eng.pdf`, tables 1, 2, 3, 33, 34, 35,
37, 38, 40, 41, 43, 44, 45, 48, 55, 56 (both sexes, ages 20–39, 40–59, 60–79).

## What changed

- **Markers:** each marker with a published reference shows a line under its name, for example
  "Age 25 · 39 · your age, at 55 · 37.5 kg". Without a birth date it shows the age-25 value and asks for the
  birth date. Outside a source's ages it uses the nearest band and says "nearest band".
- **Markers › Systems:** each system name opens its page; the measured marker shows its references.
- **Library › Biology › Systems:** the 20 systems are pages now. The dashboard's "decline from 33 to 65"
  percentages are gone. The view is kept in the address, so a page's back link returns to the list.
- **Library › Biology › Timeline:** starts with "25 · The young reference age" and marks your age's band
  ("your band, you are 56"). The bands are still the dashboard's account, labelled.
- **Train › RFD:** a link to the power goal path; the capacities show their references; a **30-second chair
  rise** test (new metric `sts_power_rel`, W/kg, Alcazar 2021's equation; your own trend, no age reference).
  The chair height is remembered; your height is asked for once if no height is on record.
- **Train › RFD › Power goal:** why power fades, what drives it (links to the mTOR and hormone pages), what to
  do with grades and "studied in", what to measure with your last value, what has moved since your first entry,
  and your strength sessions in the last 30 days. A study whose ages exclude you says so
  ("You are 56, outside the ages studied").
- **Train › Recovery:** "Cold water after matches, not after lifting", with any day in the last 30 days that had
  both a cold-water and a strength session, and the heart-risk caution.
- Budget: new line "science content", 9.5 of 30 KB gz. App shell JS 134.8 of 150 (alpha.18: 133.4); CSS
  14.9 of 15 (the unused system-grid styles were removed to make room).

## Not changed in this release, for your decision

- **Today › Health Score** (only on a phone that imported the BioAge dashboard) still shows the dashboard's own
  "Peak at 33 · You · Typical at 65" model. Replacing it with the age-25 and your-age references is the next step.
- The **timeline's band text** is the dashboard's, and its last band still says "relative to 33" twice.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 409 pass, 10 skipped (new: 20 science tests: shape, sources, nothing personal, gender agnostic, no fixed older age, band lookup, chair-rise power, ALMI, cold on strength days) |
| Playwright, Chromium (Pixel 7), production build | 199 pass (new: e2e/science.spec.ts, 6 tests: system pages at three levels; your age sets the second reference and it reads the same on Markers, the mTOR page and the goal path; the Statistics Canada flags; the chair rise and what has moved; cold on a strength day; offline cache; plus 8 new axe checks) |
| Playwright, Chromium, staging build | 4 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment (as for alpha.18); check on the iPhone |
| Accessibility (axe, light and dark) | in the Playwright run; 4 new routes: Biology › Systems, the mTOR and p53 pages, the power goal |
| Bundle budget | shell JS 134.8 KB gz of 150; CSS 14.9 of 15; reference content 12.4 of 30; science content 9.5 of 30 |
| Lighthouse CI, 3 runs | assertions passed |

## Build checks

- The science pack's sources are plain outbound links (doi.org, statcan.gc.ca) that open only when tapped; the app
  fetches nothing from outside its own origin, as before.
- Zip: `release/mi-pwa-v1.10.0-alpha.19-staging.zip`, 38 files in batch 1, 3 in batch 2, SHA-256 begins 53abf21f01acaa8d.

## Upload

`release/mi-pwa-v1.10.0-alpha.19-staging.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Settings › App version: 1.10.0-alpha.19 · staging (close every window of the app first).
- [ ] Markers: your grip, blood pressure and labs show "Age 25 · … · your age, … · …"; blood markers say
      "Typical at" and "being checked".
- [ ] Library › Biology › Systems: 20 pages, 8 marked sourced; open mTOR, then Show the science.
- [ ] Train › RFD › Power goal: log a chair rise; Grip shows the same references as on Markers.
- [ ] Train › Recovery: the cold-water card; log Cold water on a day with a Strength session and see it listed.
- [ ] Airplane mode: a system page and the power goal still open.
