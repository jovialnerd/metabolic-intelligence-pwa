# Release v0.3.0 (milestone 1 of 4: Today & Stack)

Data pack: v08 (unchanged).

## What changed

- **Stack tab** (mockups 4, 7, 16, 25):
  - Builder: Core (Keep) or Full (+ Conditional), NSF gate on or off, item count and grams a day, daily totals against the strictest upper limit (full gated stack: magnesium 279 / 250 mg, above), grades, items the gate leaves out. The choice is kept.
  - Change a dose: a dated dose, window or stop for any item, with the key nutrient and its total from all supplements against the upper limit; history; Undo.
  - Timing: spacing and cycling rules marked v08, v08 adds, dashboard (shown, never blocking) or unsupported.
  - Audit: the BioAge dashboard's 63 supplement doses against v08: 7 Keep, 16 Conditional, 1 Drop, 39 not enough evidence; dose flags against the v08 dose and upper limits (minerals read both as product weight and as elemental, with "check the label"); not-supported list; Keeps.
- **Today** (mockup 1): readiness from the design's rule (HRV inside its 7-day band, overnight heart rate no more than 5 bpm over its 28-night baseline; two red mornings in a row suggest a deload), with HRV, heart rate and sleep; dose windows from the active stack (breakfast to wind-down, beta-alanine split) with a checklist saved per day; the limit-flag chip; a backup reminder.
- **Morning check-in** (mockup 2): muscle soreness, knees/shoulders/Achilles and energy, 1–5, replace the readiness score (v0.2 readiness values and CSV columns are still read); Paste CSV and Weigh-in links. The `polar_daily.csv` template has the three new columns.
- **Data & backup** (mockup 8): pack details and a check for a newer pack; counts of your data by table; export to one `.json` file and restore from it (replaces the personal data, never the data pack); last backup date and a 30-day reminder; app version.
- **Old dashboards** (import once, on the device): the BioAge dashboard (133 saved inputs, 63-item protocol, cell systems, biology text) and the June Metabolic Intelligence dashboard (day plans, RFD protocols, timing rules) are kept as dated snapshots. Their scripts are read as data by a literal parser and never run. Undo removes a snapshot.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 104 pass (new: stack engine, audit, literal parser, dashboard import, readiness rule, backup round trip), 3 skipped (real-file tests) |
| Real files, local only | BioAge dashboard: 133 inputs, 63 protocol items, all reference data read, no warnings; June dashboard: all 8 reference constants read; audit counts 7 / 16 / 1 / 39 as in the mockup |
| Playwright, Chromium, Pixel 7 size | 16 pass (new: builder mode and gate, limit chip and dose checklist kept after reload, dated dose change, audit after a dashboard import, backup export and restore) |
| WebKit | runs in GitHub Actions after the push |
| Not built yet | pack swap, axe-core, Lighthouse, bundle budget (milestone 4) |

## Staging upload and phone checks

Result: the phone check found that Import old dashboard could not pick `.html` files, and that the Import step bar wrapped. Both fixed in v0.3.1, whose phone check passed (see `release-v0.3.1.md`). v0.3.0 was not tagged.


- [ ] Upload `mi-pwa-v0.3.0-staging.zip` (folder 1, then folder 2); Update offered; Data & backup shows 0.3.0.
- [ ] Today: readiness from your imported Polar nights; dose windows tick and stay ticked; 1 limit flag.
- [ ] Stack: builder, change a magnesium dose, timing rules.
- [ ] Data › Import old dashboard: the BioAge HTML file, then Stack › Audit shows 7 / 16 / 1 / 39; the June dashboard imports too.
- [ ] Data › Export .json, then Restore from it: counts match.
