# Release v0.4.0 (milestone 2 of 4: Markers)

Data pack: v08 (unchanged). Personal data: no schema change (new optional fields on stored values: lab, reference range, fasting).

## What changed

- **Markers tab** (design boards Markers, Systems, BioAge, Inputs, LabEntry, Profile, Sources):
  - **Markers:** your latest value of every lab, DEXA and key home-device measure, with its tier (R lab, S specialty, F home) and a tier filter; real values first, estimates and old defaults last and in grey. Flags are points to discuss with a clinician: a value outside the range the lab printed, and eGFR under 90 while taking creatine (creatinine-based eGFR reads low; v08 category 14 recommends cystatin C). "Core markers not measured yet" lists what would unlock PhenoAge and KDM or fill a v08 core category. TG/HDL ratio from one draw.
  - **Systems:** the dashboard's 20 cell systems by what can measure them (8 measurable now with your latest signal, 7 specialty tests named from v08, 5 with no human marker). The dashboard's 0–100 scores are not carried over.
  - **Bio-age:** PhenoAge (Levine 2018) and KDM with the **CALERIE men's parameters** (Belsky et al. 2018, Supplementary Table 1; see `docs/research/kdm-parameters.md`). Each unlocks only on real lab values from one draw (KDM also needs a systolic BP within 30 days of the draw); defaults and estimates never count. DEXA shows the WHO T-score category once a real scan is entered; no DEXA age is computed. The dashboard's composite and methylation proxy are not carried over.
  - **Inputs hub:** six sources with FRESH / CHECK / OVERDUE / UNDATED / ESTIMATES ONLY status on each source's own clock, a button to type and one to import, and all CSV templates.
  - **New lab panel:** draw date, lab, fasting; 8 sections as on a report; a unit toggle per field (mg/dL, ng/mL, mmol/mol… converted on save, typed value kept); PhenoAge and KDM progress for the draw; an implausible value asks before saving; Undo.
  - **Profile & inputs:** birth date and sex (stored on the phone); body readings; usual diet with the protein-per-kg figure, a kcal check (Atwater 4/4/9) and a double-count note for omega-3; DEXA with ALMI. Forms for a body reading, a DEXA scan and diet averages.
- **Usual diet feeds the Stack totals** for vitamin C, zinc and selenium (their upper limits cover food and supplements); magnesium and EPA+DHA limits cover supplements only, so diet is not added there.
- **Your BioAge dashboard's values** join your markers: on a new import of the page, or with "Add them" on Markers for a snapshot already kept. They are undated (the file gives no date), so any dated value replaces each as current. The 5 PhenoAge fields still on their defaults and the 10 DEXA fields count as estimates.
- **New CSV imports and templates:** `labs.csv` (one row per marker, every marker listed in the template), `dexa.csv`, `nutrition.csv`.
- **Unit conversions** for 40 lab markers, cited in code: molar masses (Young 1987, Ann Intern Med, doi:10.7326/0003-4819-106-1-114), HbA1c mmol/mol → % (Hoelzel 2004, Clin Chem, doi:10.1373/clinchem.2003.024802), insulin µIU/mL → pmol/L ×6.00 (Vølund 1993, Am J Clin Nutr, doi:10.1093/ajcn/58.5.714). Lp(a) is never converted between mg/dL and nmol/L.
- Fixes: the Today dose-window test depended on the time of day; the profile form no longer resets a choice before it is saved.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 144 pass (new: conversions both ways for every unit, KDM CALERIE reference-line check, one-draw unlocking, dashboard values, labs/dexa/nutrition importers, usual diet, input status), real-file tests skipped |
| Real files, local only | BioAge dashboard: 23 real labs, the 5 PhenoAge defaults and 10 DEXA fields as estimates; PhenoAge 4 of 9 and KDM 6 of 10 (missing albumin, ALP, hs-CRP, uric acid); both dashboards recognised; an unrelated page refused |
| Playwright, Chromium, Pixel 7 size | 22 pass (new: lab panel with unit toggle and decimal comma, implausible value then Undo, dashboard values and locked bio-age, profile, usual diet and kcal check, systems) |
| WebKit | runs in GitHub Actions after the push |
| Not built yet | stack.csv, the Weekly review and Network wide views, pack swap, axe-core, Lighthouse, bundle budget (milestones 3–4) |

## Staging upload and phone checks

Result: passed on the phone, 2026-12-09 (reported by the user).


- [x] Upload `mi-pwa-v0.4.0-staging.zip` (folder 1, then folder 2); Update offered; Data & backup shows 0.4.0.
- [x] Markers › "Add them" brings in the dashboard values; eGFR 69 flagged with the creatine note; defaults marked.
- [x] Profile: birth date and sex saved; Bio-age shows PhenoAge LOCKED 4/9, KDM LOCKED 6/10.
- [x] New lab panel: type one value with a unit toggle, see it on Markers, then Undo.
- [x] Inputs hub statuses; download labs.csv.
- [x] Stack totals unchanged until diet is entered; after Edit averages with zinc, the zinc total includes it.
