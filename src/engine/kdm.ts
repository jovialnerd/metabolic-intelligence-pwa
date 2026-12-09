/**
 * Klemera–Doubal method (KDM) biological age.
 *
 * Klemera P, Doubal S. A new approach to the concept and computation of biological
 * age. Mech Ageing Dev 2006;127(3):240-248. doi:10.1016/j.mad.2005.10.004
 *
 *   BA = [ Σ q_j (x_j − k_j) / s_j²  +  CA / s_BA² ] / [ Σ q_j² / s_j²  +  1 / s_BA² ]
 *
 * where, per biomarker j, k_j and q_j are the intercept and slope of its regression
 * on chronological age in a reference population and s_j its residual SD.
 *
 * The formula is standard; the parameters are not. They must come from a reference
 * population with a traceable source. The app uses CALERIE_MEN (below). The old
 * dashboard's set cites no source; it is kept only so results can be compared, and
 * marked validated: false so the app never shows a KDM age from it.
 */

export interface KdmParameter {
  id: string;
  unit: string;
  intercept: number;
  slope: number;
  sd: number;
  /** The regression was fitted on ln(1 + x) of the value in `unit`. */
  transform?: 'ln1p';
}

export interface KdmParameterSet {
  name: string;
  source: string;
  validated: boolean;
  sBA: number;
  minMarkers: number;
  parameters: KdmParameter[];
}

export const OLD_DASHBOARD_KDM: KdmParameterSet = {
  name: 'Old dashboard (Personalized_BioAge_CellHomeostasis.html)',
  source: 'Labelled "NHANES III NHW males (Levine 2013, Belsky 2015)" in the old code, but no table or values in those papers were cited; not traceable.',
  validated: false,
  sBA: 7.75,
  minMarkers: 3,
  parameters: [
    { id: 'albumin_gdl', unit: 'g/dL', slope: -0.018, intercept: 5.07, sd: 0.33 },
    { id: 'creatinine_mgdl', unit: 'mg/dL', slope: 0.0035, intercept: 0.82, sd: 0.19 },
    { id: 'glucose_mgdl', unit: 'mg/dL', slope: 0.52, intercept: 75.0, sd: 18.5 },
    { id: 'crp_mgdl', unit: 'mg/dL', slope: 0.004, intercept: -0.05, sd: 0.42 },
    { id: 'lymphocyte_pct', unit: '%', slope: -0.12, intercept: 36.5, sd: 7.2 },
    { id: 'mcv', unit: 'fL', slope: 0.06, intercept: 85.5, sd: 4.5 },
    { id: 'rdw', unit: '%', slope: 0.022, intercept: 12.0, sd: 0.9 },
    { id: 'alp', unit: 'U/L', slope: 0.35, intercept: 47.0, sd: 16.0 },
    { id: 'wbc', unit: '10^9/L', slope: -0.01, intercept: 7.2, sd: 1.8 },
    { id: 'sbp', unit: 'mmHg', slope: 0.58, intercept: 98.0, sd: 14.5 },
    { id: 'hba1c', unit: '%', slope: 0.012, intercept: 4.72, sd: 0.55 },
    { id: 'total_cholesterol', unit: 'mmol/L', slope: 0.02, intercept: 4.5, sd: 1.1 },
    { id: 'urea', unit: 'mmol/L', slope: 0.055, intercept: 3.2, sd: 1.5 }
  ]
};

export type KdmResult = { status: 'computed'; age: number; markersUsed: number } | { status: 'too-few-markers'; markersUsed: number };

/** KDM age from biomarker values keyed by parameter id (already in each parameter's unit). */
export function kdmAge(chronologicalAge: number, values: Record<string, number | null | undefined>, set: KdmParameterSet): KdmResult {
  let num = 0;
  let den = 0;
  let used = 0;
  for (const p of set.parameters) {
    const raw = values[p.id];
    if (raw === null || raw === undefined || !Number.isFinite(raw)) continue;
    const x = p.transform === 'ln1p' ? Math.log1p(raw) : raw;
    num += (p.slope * (x - p.intercept)) / (p.sd * p.sd);
    den += (p.slope * p.slope) / (p.sd * p.sd);
    used++;
  }
  if (used < set.minMarkers) return { status: 'too-few-markers', markersUsed: used };
  num += chronologicalAge / (set.sBA * set.sBA);
  den += 1 / (set.sBA * set.sBA);
  return { status: 'computed', age: num / den, markersUsed: used };
}

/**
 * KDM parameters for men from the CALERIE analysis:
 * Belsky DW et al. Change in the rate of biological aging in response to caloric
 * restriction: CALERIE Biobank analysis. J Gerontol A Biol Sci Med Sci 2018;73(1):4-10.
 * doi:10.1093/gerona/glx096, Supplementary Table 1 Panel A (men).
 *
 * Reference sample: NHANES 2007–08 and 2009–10, ages 30–75, not pregnant, complete
 * biomarker data; fitted separately by sex. Intercept q and RMSE s as printed; the
 * slope k is printed to 3 decimals only, so it is recovered as sign(k) × r2 × s from the
 * printed r2 = |k/s| column. s_BA² = 140.612 (printed summary row).
 *
 * Starred markers in the table are on a log scale. The footnote says "natural log of
 * the observed value", but the same group's BioAge package (github.com/dayoonkwon/BioAge,
 * data-raw/nhanes_all.R) builds them as log(1 + x), with CRP in mg/dL, and only
 * log(1 + x) gives plausible averages (creatinine 0.99 mg/dL at 55, not 1.99).
 * The reference "HbA1c" was estimated from serum glucose as (glucose mg/dL + 46.7) / 28.7,
 * so this set takes glucose, not a measured HbA1c. See docs/research/kdm-parameters.md.
 */
export const CALERIE_MEN: KdmParameterSet = {
  name: 'CALERIE, men (Belsky et al. 2018)',
  source: 'Belsky DW et al. J Gerontol A 2018;73(1):4-10, doi:10.1093/gerona/glx096, Supplementary Table 1 Panel A',
  validated: true,
  sBA: Math.sqrt(140.612),
  minMarkers: 10,
  parameters: [
    { id: 'albumin', unit: 'g/dL', intercept: 4.659, slope: -0.0225 * 0.287, sd: 0.287 },
    { id: 'alp', unit: 'U/L', intercept: 4.154, slope: 0.00244 * 0.278, sd: 0.278, transform: 'ln1p' },
    { id: 'bun', unit: 'mg/dL', intercept: 2.331, slope: 0.0222 * 0.293, sd: 0.293, transform: 'ln1p' },
    { id: 'creatinine', unit: 'mg/dL', intercept: 0.607, slope: 0.0137 * 0.105, sd: 0.105, transform: 'ln1p' },
    { id: 'crp', unit: 'mg/dL', intercept: 0.14, slope: 0.00664 * 0.283, sd: 0.283, transform: 'ln1p' },
    { id: 'hba1c_from_glucose', unit: '%', intercept: 1.77, slope: 0.0218 * 0.116, sd: 0.116, transform: 'ln1p' },
    { id: 'sbp', unit: 'mmHg', intercept: 108.511, slope: 0.0204 * 15.08, sd: 15.08 },
    { id: 'total_cholesterol', unit: 'mg/dL', intercept: 218.716, slope: -0.00949 * 41.164, sd: 41.164 },
    // Slope printed as 0.000; its sign is not printed. |k| = 0.000183, so either sign moves the result by under 0.01 y.
    { id: 'uric_acid', unit: 'mg/dL', intercept: 1.941, slope: 0.00103 * 0.178, sd: 0.178, transform: 'ln1p' },
    { id: 'wbc', unit: '10³/µL', intercept: 7.551, slope: -0.00389 * 2.016, sd: 2.016 }
  ]
};
