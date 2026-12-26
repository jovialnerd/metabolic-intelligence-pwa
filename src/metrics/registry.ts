import type { Tier } from '../data/db';
import { DEXA_DEFS, DIET_DEFS, FIELD_DEFS, LAB_DEFS } from './labs';

/**
 * Metric registry: one entry per metric the app stores in markerLogs.
 *
 * `unit` is the canonical unit every stored value is normalised to: SI where that is
 * how the measure is read (kg, m, s, m/s), the clinical convention where it is not
 * (mmHg, bpm, kcal/d). `units` lists the other units an import or form may carry,
 * with the factor that converts one of them into the canonical unit.
 *
 * `range` is a plausibility check, not a reference interval: a value outside it is
 * held for the user to keep or skip, never dropped.
 *
 * `category` is the marker-category id in the data pack (Markers tab grouping).
 */
export interface MetricDef {
  id: string;
  label: string;
  unit: string;
  units?: Record<string, number>;
  range: [number, number];
  tier: Tier;
  /** Device or algorithm estimate: shown, but never unlocks a bio-age method. */
  estimate?: boolean;
  category?: number;
  decimals: number;
  /** Minutes from midnight of the night's date, shown as a clock time (bedtime, wake time). */
  clock?: boolean;
  /**
   * Resolution at which two values count as the same reading, in the canonical unit.
   * Set where an app shows a rounded number that may later arrive unrounded in an
   * export (Polar shows 55 bpm, its export gives 55.05), so a value typed in the
   * morning and the same night in a later export are not reported as a change.
   */
  step?: number;
  /** Conversions that are not a plain factor: canonical = a × value + b. */
  affine?: Record<string, [number, number]>;
  /** Section on the New lab panel and in templates (PhenoAge, Lipids, Kidney…). */
  group?: string;
  /** Shown on the Markers list. */
  list?: boolean;
  /** Other names a labs.csv may use for this metric (lowercase, underscores). */
  aliases?: string[];
  /** Data-pack nutrient this diet average adds to in the Stack totals. */
  nutrient?: string;
}

/** 1 lb = 0.45359237 kg exactly (International Yard and Pound Agreement, 1959; NIST SP 811, App. B). */
export const KG_PER_LB = 0.45359237;

const MASS = { lb: KG_PER_LB, g: 0.001 };

const defs: MetricDef[] = [
  // Body composition (Withings Body Scan)
  { id: 'weight', label: 'Weight', unit: 'kg', units: MASS, range: [30, 250], tier: 'F', category: 5, decimals: 2 },
  { id: 'height', label: 'Height', unit: 'm', units: { cm: 0.01 }, range: [1.2, 2.3], tier: 'F', category: 5, decimals: 3 },
  { id: 'fat_mass', label: 'Fat mass', unit: 'kg', units: MASS, range: [1, 120], tier: 'F', category: 5, decimals: 2 },
  { id: 'fat_pct', label: 'Body fat', unit: '%', range: [2, 70], tier: 'F', category: 5, decimals: 1 },
  { id: 'muscle_mass', label: 'Muscle mass', unit: 'kg', units: MASS, range: [10, 130], tier: 'F', category: 5, decimals: 2 },
  // Withings writes it to Health Connect as lean body mass: weight minus fat mass (decided 2026-12-10).
  { id: 'fat_free_mass', label: 'Fat-free mass', unit: 'kg', units: MASS, range: [20, 160], tier: 'F', category: 5, decimals: 2 },
  { id: 'bone_mass', label: 'Bone mass', unit: 'kg', units: MASS, range: [0.5, 8], tier: 'F', category: 5, decimals: 2 },
  { id: 'body_water', label: 'Body water', unit: 'kg', units: MASS, range: [10, 100], tier: 'F', category: 5, decimals: 2 },
  { id: 'ecw', label: 'Extracellular water', unit: 'kg', units: MASS, range: [5, 60], tier: 'F', category: 5, decimals: 1 },
  { id: 'icw', label: 'Intracellular water', unit: 'kg', units: MASS, range: [5, 70], tier: 'F', category: 5, decimals: 1 },
  { id: 'visceral_fat', label: 'Visceral fat index', unit: 'index', range: [1, 60], tier: 'F', category: 5, decimals: 1 },
  { id: 'bmr', label: 'Basal metabolic rate', unit: 'kcal/d', range: [800, 4500], tier: 'F', estimate: true, category: 5, decimals: 0 },
  { id: 'metabolic_age', label: 'Metabolic age', unit: 'y', range: [15, 110], tier: 'F', estimate: true, category: 5, decimals: 0 },
  ...(['torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'] as const).flatMap((seg) => {
    const name = seg.replace('_', ' ');
    return [
      { id: `muscle_mass_${seg}`, label: `Muscle mass, ${name}`, unit: 'kg', units: MASS, range: [0.5, 70] as [number, number], tier: 'F' as Tier, category: 5, decimals: 1 },
      { id: `fat_mass_${seg}`, label: `Fat mass, ${name}`, unit: 'kg', units: MASS, range: [0.1, 60] as [number, number], tier: 'F' as Tier, category: 5, decimals: 1 }
    ];
  }),

  // Cardiovascular (Withings)
  // 1 mmHg = 133.322 Pa (NIST SP 811, App. B), so 1 kPa = 7.50062 mmHg.
  { id: 'bp_systolic', label: 'Systolic blood pressure', unit: 'mmHg', units: { kPa: 7.50062 }, range: [70, 250], tier: 'F', category: 7, decimals: 0 },
  { id: 'bp_diastolic', label: 'Diastolic blood pressure', unit: 'mmHg', units: { kPa: 7.50062 }, range: [35, 150], tier: 'F', category: 7, decimals: 0 },
  { id: 'bp_heart_rate', label: 'Heart rate at BP reading', unit: 'bpm', range: [30, 200], tier: 'F', category: 7, decimals: 0 },
  { id: 'hr_scale', label: 'Standing heart rate (scale)', unit: 'bpm', range: [30, 200], tier: 'F', category: 7, decimals: 0 },
  { id: 'pwv', label: 'Pulse wave velocity', unit: 'm/s', range: [3, 20], tier: 'F', category: 7, decimals: 1 },
  // Skin AGE reading, AGE Reader on the inner forearm (1.10.0-alpha.75, board 177): the average of three readings, in
  // arbitrary units. The plausible range is the workbook's own (Profile Input row 124, 0.5–8 AU). A clinic device: tier S.
  { id: 'skin_af', label: 'Skin AGE reading', unit: 'AU', range: [0.5, 8], tier: 'S', category: 28, decimals: 2, list: true },
  { id: 'vascular_age', label: 'Vascular age', unit: 'y', range: [15, 110], tier: 'F', estimate: true, category: 7, decimals: 0 },
  { id: 'nerve_health_feet', label: 'Nerve health score, feet', unit: 'score', range: [0, 100], tier: 'F', decimals: 0 },
  { id: 'nerve_health_left_foot', label: 'Nerve health score, left foot', unit: 'score', range: [0, 100], tier: 'F', decimals: 0 },
  { id: 'nerve_health_right_foot', label: 'Nerve health score, right foot', unit: 'score', range: [0, 100], tier: 'F', decimals: 0 },

  // Autonomic and recovery (Polar Nightly Recharge, orthostatic test)
  { id: 'hrv_rmssd_night', label: 'Overnight HRV (RMSSD)', unit: 'ms', range: [5, 250], tier: 'F', category: 25, decimals: 0, step: 1 },
  { id: 'hr_night', label: 'Overnight heart rate', unit: 'bpm', range: [30, 110], tier: 'F', category: 25, decimals: 1, step: 1 },
  { id: 'breathing_rate_night', label: 'Overnight breathing rate', unit: '/min', range: [6, 30], tier: 'F', category: 25, decimals: 1, step: 0.1 },
  { id: 'ans_charge', label: 'ANS charge', unit: 'score', range: [-10, 10], tier: 'F', category: 25, decimals: 1, step: 0.1 },
  { id: 'nightly_recharge_status', label: 'Nightly Recharge status', unit: 'level 1–6', range: [1, 6], tier: 'F', category: 25, decimals: 0 },
  { id: 'hr_supine', label: 'Heart rate lying (orthostatic test)', unit: 'bpm', range: [30, 120], tier: 'F', category: 25, decimals: 0 },
  { id: 'hr_standing', label: 'Heart rate standing (orthostatic test)', unit: 'bpm', range: [35, 160], tier: 'F', category: 25, decimals: 0 },
  { id: 'rmssd_supine', label: 'HRV lying (orthostatic test)', unit: 'ms', range: [3, 250], tier: 'F', category: 25, decimals: 0 },
  { id: 'rmssd_standing', label: 'HRV standing (orthostatic test)', unit: 'ms', range: [2, 250], tier: 'F', category: 25, decimals: 0 },

  // Steps: read only by staging 1.10.0-alpha.50 and no longer (alpha.51). Kept so steps stored then still show.
  { id: 'steps', label: 'Steps', unit: 'steps', range: [0, 150_000], tier: 'F', decimals: 0 },

  // Sleep (Polar)
  { id: 'sleep_duration', label: 'Sleep time', unit: 's', units: { min: 60, h: 3600 }, range: [0, 16 * 3600], tier: 'F', category: 8, decimals: 0, step: 60 },
  { id: 'sleep_deep', label: 'Deep sleep', unit: 's', units: { min: 60, h: 3600 }, range: [0, 8 * 3600], tier: 'F', category: 8, decimals: 0, step: 60 },
  { id: 'sleep_rem', label: 'REM sleep', unit: 's', units: { min: 60, h: 3600 }, range: [0, 8 * 3600], tier: 'F', category: 8, decimals: 0, step: 60 },
  { id: 'sleep_light', label: 'Light sleep', unit: 's', units: { min: 60, h: 3600 }, range: [0, 14 * 3600], tier: 'F', category: 8, decimals: 0, step: 60 },
  { id: 'sleep_wake', label: 'Awake in bed', unit: 's', units: { min: 60, h: 3600 }, range: [0, 10 * 3600], tier: 'F', category: 8, decimals: 0, step: 60 },
  { id: 'sleep_efficiency', label: 'Sleep efficiency', unit: '%', range: [0, 100], tier: 'F', category: 8, decimals: 1 },
  { id: 'sleep_continuity', label: 'Sleep continuity', unit: 'index 1–5', range: [0, 5], tier: 'F', category: 8, decimals: 1 },
  { id: 'sleep_score', label: 'Sleep score', unit: 'score', range: [0, 100], tier: 'F', category: 8, decimals: 1, step: 1 },
  // Bedtime and wake time: minutes from midnight of the night's date (the morning you woke); bedtime before midnight is negative.
  { id: 'sleep_start', label: 'Bedtime (fell asleep)', unit: 'min', range: [-720, 720], tier: 'F', category: 8, decimals: 0, clock: true },
  { id: 'sleep_end', label: 'Wake time', unit: 'min', range: [-360, 1080], tier: 'F', category: 8, decimals: 0, clock: true },

  // How you feel (morning check-in)
  { id: 'readiness', label: 'Readiness (how ready you feel)', unit: 'score 1–5', range: [1, 5], tier: 'F', category: 25, decimals: 0 },
  { id: 'soreness', label: 'Muscle soreness', unit: 'score 1–5', range: [1, 5], tier: 'F', category: 25, decimals: 0 },
  { id: 'joints', label: 'Knees, shoulders, Achilles', unit: 'score 1–5', range: [1, 5], tier: 'F', category: 24, decimals: 0 },
  { id: 'energy', label: 'Energy', unit: 'score 1–5', range: [1, 5], tier: 'F', category: 25, decimals: 0 },
  // 1.10.0-alpha.36 (Phase 6, build A): stress in the check-in, how hard a workout was, and the quick test's average.
  { id: 'stress', label: 'Stress', unit: 'score 1–5', range: [1, 5], tier: 'F', category: 25, decimals: 0 },
  /** Your rating of a workout, 0–10 (Borg CR-10), dated with the workout's start; Perceived Load is it × minutes. */
  { id: 'session_rpe', label: 'Workout effort (0–10)', unit: 'CR-10', range: [0, 10], tier: 'F', decimals: 0 },
  { id: 'session_minutes', label: 'Workout minutes, as you rated it', unit: 'min', range: [1, 600], tier: 'F', decimals: 0 },
  // 1.10.0-alpha.40: a match or competition, tagged with the effort (1) or not (0); kept apart in the week's load.
  { id: 'session_match', label: 'Match or competition', unit: 'yes/no', range: [0, 1], tier: 'F', decimals: 0 },
  { id: 'cmj_height_avg', label: 'Countermovement jump, average of the tries', unit: 'm', units: { cm: 0.01 }, range: [0.03, 1.2], tier: 'F', decimals: 3 },
  { id: 'single_leg_stance_ec_avg', label: 'Single-leg balance, eyes closed, average of the tries', unit: 's', range: [0, 120], tier: 'F', decimals: 1 },

  // Fitness and neuromuscular (Polar tests)
  { id: 'vo2max_fitness_test', label: 'VO₂max (Polar fitness test)', unit: 'mL/kg/min', range: [10, 95], tier: 'F', estimate: true, category: 23, decimals: 0 },
  { id: 'cmj_height', label: 'Countermovement jump height', unit: 'm', units: { cm: 0.01 }, range: [0.03, 1.2], tier: 'F', category: 22, decimals: 3 },
  ...LAB_DEFS,
  ...DEXA_DEFS,
  ...DIET_DEFS,
  ...FIELD_DEFS
];

/** Home-device metrics also shown on the Markers list. */
const LISTED = new Set(['weight', 'fat_pct', 'visceral_fat', 'muscle_mass', 'bp_systolic', 'bp_diastolic', 'pwv', 'hrv_rmssd_night', 'hr_night', 'vo2max_fitness_test', 'cmj_height']);
for (const d of defs) if (LISTED.has(d.id)) d.list = true;

export const METRICS: Readonly<Record<string, MetricDef>> = Object.freeze(
  Object.fromEntries(defs.map((d) => [d.id, d]))
);

export function metric(id: string): MetricDef {
  const m = METRICS[id];
  if (!m) throw new Error(`Unknown metric: ${id}`);
  return m;
}

/** Convert a value in `unit` to the metric's canonical unit. Throws on an unknown unit. */
export function toCanonical(id: string, value: number, unit: string): number {
  const m = metric(id);
  if (unit === m.unit) return value;
  const a = m.affine?.[unit];
  if (a) return a[0] * value + a[1];
  const f = m.units?.[unit];
  if (f === undefined) throw new Error(`${m.label}: unit "${unit}" is not accepted (use ${unitsOf(id).join(', ')})`);
  return value * f;
}

/** The canonical unit first, then every other unit an import or form may use. */
export function unitsOf(id: string): string[] {
  const m = metric(id);
  return [m.unit, ...Object.keys(m.affine ?? {}), ...Object.keys(m.units ?? {})];
}

/** Find a metric by its id, label or one of its aliases (case, spaces, dashes and brackets ignored). */
export function metricByName(name: string): MetricDef | undefined {
  const k = name.trim().toLowerCase().replace(/[()]/g, '').replace(/[\s\-/]+/g, '_');
  return METRICS[k] ?? defs.find((d) => d.aliases?.includes(k) || d.label.toLowerCase().replace(/[()]/g, '').replace(/[\s\-/]+/g, '_') === k);
}

/** Convert a canonical value back to `unit` (for display or round trips). */
export function fromCanonical(id: string, value: number, unit: string): number {
  const m = metric(id);
  if (unit === m.unit) return value;
  const a = m.affine?.[unit];
  if (a) return (value - a[1]) / a[0];
  const f = m.units?.[unit];
  if (f === undefined) throw new Error(`${m.label}: unit "${unit}" is not accepted`);
  return value / f;
}

export function inRange(id: string, value: number): boolean {
  const [lo, hi] = metric(id).range;
  return Number.isFinite(value) && value >= lo && value <= hi;
}

/** Round to two places past the metric's stored precision. */
export function roundFor(id: string, value: number): number {
  const p = 10 ** (metric(id).decimals + 2);
  return Math.round(value * p) / p;
}

/**
 * True when two values are the same reading: within the metric's step where it has one
 * (a typed "7 h 52 min" and an exported PT7H52M30S), else equal after roundFor.
 */
export function sameReading(id: string, a: number, b: number): boolean {
  const step = metric(id).step;
  return step ? Math.abs(a - b) < step - 1e-9 : roundFor(id, a) === roundFor(id, b);
}
