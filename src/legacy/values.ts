import type { Observation } from '../import/types';
import { UNDATED } from '../markers/dates';
import { metric, toCanonical } from '../metrics/registry';
import type { LegacySnapshot } from './snapshot';

/**
 * The BioAge dashboard's saved inputs as markerLogs rows. They are undated (the file
 * gives no draw or scan date), so they are stored on UNDATED and any dated value of the
 * same metric replaces them as current.
 *
 * - The 23 lab results are real values typed from a LifeLabs report: tier R.
 * - The 5 PhenoAge fields still equal the dashboard's own data-default: estimates.
 * - DEXA fields were estimated from the body scan: estimates.
 * - Body readings come from Withings and Polar: tier F as in the registry.
 * - Diet values are the dashboard's daily averages.
 * Supplement doses stay in the snapshot (Stack › Audit); age goes to the profile.
 */
const MAP: [input: string, metric: string, unit: string, kind?: 'default' | 'estimate'][] = [
  ['in_glucose', 'glucose', 'mmol/L'],
  ['in_hba1c', 'hba1c', '%'],
  ['in_testo', 'testosterone', 'nmol/L'],
  ['in_free_t', 'free_testosterone', 'pmol/L'],
  ['in_bio_t', 'bioavailable_testosterone', 'nmol/L'],
  ['in_egfr', 'egfr', 'mL/min/1.73m²'],
  ['in_creatinine', 'creatinine', 'µmol/L'],
  ['in_hdl', 'hdl', 'mmol/L'],
  ['in_ldl', 'ldl', 'mmol/L'],
  ['in_trig', 'triglycerides', 'mmol/L'],
  ['in_hgb', 'hemoglobin', 'g/L'],
  ['in_rbc', 'rbc', '10¹²/L'],
  ['in_wbc', 'wbc', '10⁹/L'],
  ['in_lymph', 'lymphocytes_abs', '10⁹/L'],
  ['in_ggt', 'ggt', 'U/L'],
  ['in_alt', 'alt', 'U/L'],
  ['in_tsh', 'tsh', 'mU/L'],
  ['in_vitd_lab', 'vitamin_d_25oh', 'nmol/L'],
  ['in_b12', 'b12', 'pmol/L'],
  ['in_ferritin', 'ferritin', 'µg/L'],
  ['in_tchol', 'total_cholesterol', 'mmol/L'],
  ['in_bun', 'urea', 'mmol/L'],
  ['in_psa', 'psa', 'µg/L'],
  ['in_albumin', 'albumin', 'g/dL', 'default'],
  ['in_alp', 'alp', 'U/L', 'default'],
  ['in_mcv', 'mcv', 'fL', 'default'],
  ['in_rdw', 'rdw', '%', 'default'],
  ['in_crp', 'crp', 'mg/L', 'default'],
  ['in_weight', 'weight', 'kg'],
  ['in_height', 'height', 'cm'],
  ['in_bf', 'fat_pct', '%'],
  ['in_visceral', 'visceral_fat', 'index'],
  ['in_muscle', 'muscle_mass', 'kg'],
  ['in_bone', 'bone_mass', 'kg'],
  ['in_pwv', 'pwv', 'm/s'],
  ['in_vasc_age', 'vascular_age', 'y'],
  ['in_sbp', 'bp_systolic', 'mmHg'],
  ['in_dbp', 'bp_diastolic', 'mmHg'],
  ['in_vo2', 'vo2max_fitness_test', 'mL/kg/min'],
  ['in_kcal', 'diet_kcal', 'kcal'],
  ['in_protein', 'diet_protein', 'g'],
  ['in_carbs', 'diet_carbs', 'g'],
  ['in_fat', 'diet_fat', 'g'],
  ['in_fiber', 'diet_fibre', 'g'],
  ['in_omega3', 'diet_epa_dha', 'g'],
  ['in_bmd_spine', 'dexa_bmd_spine', 'g/cm²', 'estimate'],
  ['in_bmd_hip', 'dexa_bmd_hip', 'g/cm²', 'estimate'],
  ['in_tscore', 'dexa_t_score', 'SD', 'estimate'],
  ['in_zscore', 'dexa_z_score', 'SD', 'estimate'],
  ['in_tbs', 'dexa_tbs', 'index', 'estimate'],
  ['in_alm', 'dexa_alm', 'kg', 'estimate'],
  ['in_lean_sym', 'dexa_lean_sym', '%', 'estimate'],
  ['in_vat', 'dexa_vat', 'kg', 'estimate'],
  ['in_ag_ratio', 'dexa_ag_ratio', 'ratio', 'estimate'],
  ['in_fmi', 'dexa_fmi', 'kg/m²', 'estimate']
];

export const DASHBOARD_SOURCE = 'dashboard';

export function snapshotObservations(snap: LegacySnapshot): Observation[] {
  if (snap.kind !== 'bioage') return [];
  const out: Observation[] = [];
  for (const [input, id, unit, kind] of MAP) {
    const field = snap.inputs[input];
    if (!field) continue;
    const typed = Number(field.value.trim());
    if (field.value.trim() === '' || !Number.isFinite(typed)) continue;
    const m = metric(id);
    const isDefault = kind === 'default' && field.default !== undefined && field.default.trim() === field.value.trim();
    const estimate = kind === 'estimate' || isDefault || !!m.estimate;
    out.push({
      metric: id,
      date: UNDATED,
      value: toCanonical(id, typed, unit),
      unit: m.unit,
      ...(unit !== m.unit ? { originalValue: typed, originalUnit: unit } : {}),
      source: DASHBOARD_SOURCE,
      tier: m.tier,
      ...(estimate ? { estimate: true } : {})
    });
  }
  return out;
}

/** Age as entered in the dashboard, if any. */
export function snapshotAge(snap: LegacySnapshot): number | null {
  const v = Number(snap.inputs.in_age?.value);
  return Number.isFinite(v) && v > 0 ? v : null;
}
