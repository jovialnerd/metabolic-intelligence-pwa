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
 * population (for example NHANES III) with a traceable source. The only set so far is
 * the one in the old dashboard, which cites no source; it is kept here so results can
 * be compared, and marked validated: false so the app does not show a KDM age from it.
 */

export interface KdmParameter {
  id: string;
  unit: string;
  intercept: number;
  slope: number;
  sd: number;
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
    const x = values[p.id];
    if (x === null || x === undefined || !Number.isFinite(x)) continue;
    num += (p.slope * (x - p.intercept)) / (p.sd * p.sd);
    den += (p.slope * p.slope) / (p.sd * p.sd);
    used++;
  }
  if (used < set.minMarkers) return { status: 'too-few-markers', markersUsed: used };
  num += chronologicalAge / (set.sBA * set.sBA);
  den += 1 / (set.sBA * set.sBA);
  return { status: 'computed', age: num / den, markersUsed: used };
}
