# KDM biological age: a published parameter set

Status: chosen (set A, CALERIE men) and used by the app from v0.4.0: `CALERIE_MEN` in `src/engine/kdm.ts`.

## Why

`src/engine/kdm.ts` holds only the old dashboard's 13-marker set. It is labelled "NHANES III NHW males (Levine 2013, Belsky 2015)", but Levine 2013 prints no per-marker intercepts, slopes or residual SDs (its Table 1 gives only correlations with age), so those values cannot be traced. The app keeps them `validated: false` and shows no KDM age from them.

## Candidates found

| | A. CALERIE set (recommended) | B. BioAge package, NHANES III, 12 markers |
|---|---|---|
| Source | Belsky et al. 2017, *J Gerontol A* 73(1):4–10, doi:10.1093/gerona/glx096, Supplementary Table 1 Panel A | Kwon & Belsky 2021, *GeroScience* 43:2795–2808, doi:10.1007/s11357-021-00480-5; R package BioAge v0.2.1, commit 768e656 |
| Values printed? | Yes, per sex: RMSE, slope, intercept, R², and s_BA² | No: the package fits them from its NHANES III data at run time (we would compute and pin them) |
| Reference sample | NHANES 2007–08 and 2009–10, ages 30–75, not pregnant, complete data (n = 7,694 both sexes), fitted separately by sex | NHANES III, ages 30–75, not pregnant, fitted separately by sex |
| Markers | albumin, ALP*, BUN*, creatinine*, CRP*, HbA1c* (estimated from glucose), systolic BP, total cholesterol, uric acid*, WBC | albumin, ALP, CRP*, total cholesterol, creatinine*, HbA1c (measured), systolic BP, BUN, uric acid, lymphocyte %, MCV, WBC |
| Not covered from our panel | lymphocyte %, MCV, RDW, glucose (enters through the HbA1c estimate) | RDW, glucose |

\* log scale, ln(1 + x).

Not usable: Levine 2013 (no printed parameters; uses FEV1 and cytomegalovirus antibody, which we do not have).

## Set A, men (decoded)

Printed columns: s (RMSE), k (age coefficient), q (intercept), R², r1 = |k/s|·√R², r2 = |k/s|, n2 = (k/s)². The printed k is rounded to 3 decimals, so k below is recovered as sign(k) · r2 · s. Summary row (men): Σr1 0.025, Σr2 0.123, r_char 0.207, s_r 417.099, **s_BA² 140.612** (s_BA 11.86 y).

| Marker | Unit (before transform) | Scale | q | k | s |
|---|---|---|---|---|---|
| Albumin | g/dL | x | 4.659 | −0.006457 | 0.287 |
| Alkaline phosphatase | U/L | ln(1+x) | 4.154 | +0.000678 | 0.278 |
| Blood urea nitrogen | mg/dL | ln(1+x) | 2.331 | +0.006505 | 0.293 |
| Creatinine | mg/dL | ln(1+x) | 0.607 | +0.001438 | 0.105 |
| C-reactive protein | mg/dL | ln(1+x) | 0.140 | +0.001879 | 0.283 |
| HbA1c, from glucose: (glucose mg/dL + 46.7) / 28.7 | % | ln(1+x) | 1.770 | +0.002529 | 0.116 |
| Systolic BP | mmHg | x | 108.511 | +0.307632 | 15.080 |
| Total cholesterol | mg/dL | x | 218.716 | −0.390646 | 41.164 |
| Uric acid | mg/dL | ln(1+x) | 1.941 | +0.000183 (sign not printed) | 0.178 |
| White blood cells | 10³/µL | x | 7.551 | −0.007842 | 2.016 |

Checks:
- Recomputed Σr1 0.0255, Σr2 0.1241 and r_char 0.205 match the printed summary (0.025, 0.123, 0.207) within rounding; every row has n2 = r2² and r1 = r2·√R².
- Log convention: the table footnote says "natural log of the observed value", but the BioAge package (same group) builds every "ln" marker as log(1 + x), with CRP in mg/dL, and only ln(1 + x) gives plausible averages: at age 55 the set implies creatinine 0.99 mg/dL, uric acid 6.0 mg/dL, HbA1c 5.75 %, CRP 0.28 mg/dL; a plain log would give 1.99, 7.0, 6.75 and 1.28.
- With all ten markers, chronological age carries about 76 % of the weight (Σ(k/s)² = 0.00223 vs 1/s_BA² = 0.00711), so KDM age stays close to chronological age.
- Women's rows do not sum to the printed women's totals (Σr2 0.196 vs 0.174); the ALP and creatinine rows look duplicated in the extracted text. Not needed for this app; check against the PDF before using them.

## Before use

- Check the men's numbers above against the supplement PDF (they came through a text extraction whose columns had to be re-aligned).
- Use the glucose-derived HbA1c for this set, to match the reference; measured HbA1c feeds PhenoAge.
- Same minimum-marker and missing-marker rules as the engine (sums over the markers present).

## Sources

- Klemera P, Doubal S. Mech Ageing Dev 2006;127(3):240–248. doi:10.1016/j.mad.2005.10.004 (formula)
- Levine ME. J Gerontol A 2013;68(6):667–674. doi:10.1093/gerona/gls233
- Belsky DW et al. J Gerontol A 2018;73(1):4–10 (online 2017). doi:10.1093/gerona/glx096, Supplementary Table 1
- Kwon D, Belsky DW. GeroScience 2021;43:2795–2808. doi:10.1007/s11357-021-00480-5; github.com/dayoonkwon/BioAge (R/kdm_calc.R, R/kdm_nhanes.R, data-raw/nhanes_all.R, data-raw/NHANES_codebook.csv)
