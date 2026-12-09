# Release v0.5.0 (milestone 3 of 4: Train and Library)

Data pack: v08 (unchanged). Personal data: no schema change.

## What changed

- **Train tab** (design boards MatchDay, Performance, Lifestyle):
  - **Week:** this week's days with their type (Match, Training, Rest) and sessions logged; your usual week, set once. A match date set in Match day overrides the pattern.
  - **RFD & tests:** what each capacity is measured by (aerobic capacity, strength, power, recovery, protein synthesis, metabolic flexibility, injury resistance, neuromuscular), with your latest value or how to test it. Monthly field tests: countermovement jump (cm), grip, isometric pull, heart-rate recovery at 1 min, heart rate at lactate threshold; baseline from the first three entries and the latest change. The June dashboard's RFD protocols, read from its snapshot on the phone, marked with the dashboard's own grades. The dashboard's "% of an age-33 peak" model is not carried over.
  - **Match day:** next match date and first serve; the plan is timed from the serve (meal and beetroot T − 3 h, caffeine T − 60 min, warm-up and jump T − 25 min, weigh-in T − 5 min, fluids between matches, whey and a meal after). Supplement steps appear only for items in your active stack, with v08's dose, grade and timing text. Caffeine counter for today against EFSA's 400 mg a day and 200 mg at once (EFSA Journal 2015;13(5):4102, doi:10.2903/j.efsa.2015.4102). Jump check.
  - **Recovery:** your own protocols (sauna, cold water, contrast, strength, mobility, massage) with a weekly target; Log adds a dated session; your HRV trend and latest testosterone and hemoglobin in place of the old dashboard's targets. The dashboard's Lifestyle text is not built into the app.
- **Library tab** (boards Ingredient, EvidenceMap, Biology):
  - **Ingredients:** all 75 v08 ingredients with search and a verdict filter; items in your stack first.
  - **Ingredient detail:** verdict, grade, NSF status; the 2024–26 evidence ledger (counted and not counted, with links); dose, timing, roles by marker category, products; upper limit, safety, interactions, monitoring; your stack dose with a link to change it.
  - **Evidence map:** the 82 graded category-by-ingredient rows by category, best grade first; dashed when no NSF product.
  - **Biology:** your BioAge dashboard's vicious cycles, decline timeline (your age band highlighted) and system decline estimates, read from its snapshot and marked unsourced, with chips for what you can measure and your values where real.
- **Today:** a plan line with the day's type; on a match day, the next timed step; the next match within a week.
- Fixes found while testing: a second field test on the same day was taken for a correction (each attempt now carries its time); the Today checklist test reloaded before the tick was saved.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 151 pass (new: day types and weeks, match plan times and stack-only steps, next step, EFSA caffeine limits, field-test baseline), real-file tests skipped |
| Real files, local only | both dashboards: RFD protocols and all 6 cycles, 7 timeline bands and 20 systems read from the snapshots |
| Playwright, Chromium, Pixel 7 size | 29 pass (new: week pattern and Today plan line, match plan following the serve time, caffeine over 400 mg, field tests and baseline, recovery log, ingredient search and detail, evidence map, biology after import) |
| WebKit | runs in GitHub Actions after the push |
| Not built yet | stack.csv, Weekly review and Network wide views, pack swap, axe-core, Lighthouse, bundle budget (milestone 4) |

## Staging upload and phone checks

Result: passed on the phone, 2026-12-09 (reported by the user). Found while writing the steps: a jump, field test or recovery log has no Undo on screen yet (to add in milestone 4).


- [x] Upload `mi-pwa-v0.5.0-staging.zip` (folder 1, then folder 2); Update offered; Data & backup shows 0.5.0.
- [x] Train › Week: set your usual week; Today shows the plan line.
- [x] Train › Match day: set the next match and first serve; the plan times move; add caffeine.
- [x] Train › RFD: log a jump in cm; the June dashboard's RFD protocols appear.
- [x] Train › Recovery: add a protocol and log a session.
- [x] Library: search an ingredient, open its ledger; open a category on the Evidence map; Biology shows the cycles.
