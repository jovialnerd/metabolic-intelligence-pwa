import type { MarkerLog } from '../data/db';
import { isProduct, verdictRank } from '../content/verdicts';
import type { Category, DataPack, Grade, Ingredient, Tier, Validity } from '../data/pack-types';
import { ageRefs, refFor, YOUNG_AGE, type AgeRefs, type Science, type ScienceRef } from '../content/science';
import type { Goal } from '../setup/rules';
import type { LimitFlag } from '../stack/active';
import { isUndated } from './dates';
import { SYSTEM_CATEGORY } from './network';

/**
 * Markers › Metabolism (1.10.0-alpha.28): the 32 marker categories of data pack v08, each with your readings beside
 * the published values at 25 and at your age, what to measure, and what moves it. Design: the science doc's
 * "Longevity marker categories" tab and its "Nutrients and supplements (v08)" sub-tab; boards 61–65.
 *
 * Rules kept here (the doc's decisions):
 * - One value for all adults: the science pack's references stay gender agnostic.
 * - A category's headline is a count of markers, never a 0–100 score.
 * - A "reads like" age only where the published values move one way across ages, and only for a real, dated reading.
 * - Estimates and undated readings show their bars but are not counted.
 */

export type CategoryStatus = 'scored' | 'range' | 'needs' | 'learn';

/** What each category can show today (the doc's Feasibility table). */
export const STATUS: Record<number, CategoryStatus> = {
  1: 'scored', 5: 'scored', 7: 'scored', 13: 'scored', 22: 'scored', 23: 'scored', 24: 'scored', 25: 'scored', 27: 'scored', 28: 'scored',
  11: 'range', 12: 'range', 14: 'range', 15: 'range', 16: 'range', 18: 'range', 2: 'range', 3: 'range',
  8: 'needs', 19: 'needs', 21: 'needs'
};

export const statusOf = (id: number): CategoryStatus => STATUS[id] ?? 'learn';

// 1.10.0-alpha.57: "needs" was "Needs data first", which read wrong once its test was measured; what these categories
// lack, measured or not, is a reference by age.
export const STATUS_LABEL: Record<CategoryStatus, string> = { scored: 'Scored', range: 'Range', needs: 'No age reference', learn: 'Learn' };
export const STATUS_LONG: Record<CategoryStatus, string> = { scored: 'Scored by age', range: 'Healthy range', needs: 'No age reference yet', learn: 'Learn' };

/** Watch-list only, with no test a person can get routinely: not listed (decision: hide 20). */
export const HIDDEN: readonly number[] = [20];

/** The categories that come first for each setup goal (the doc's Four Perspectives). Coach sees all in v08 order. */
export const GOAL_FIRST: Record<Goal, number[]> = {
  athlete: [22, 23, 25, 24, 27, 18],
  longevity: [1, 28, 13, 7, 3, 5],
  everyday: [25, 8, 1, 23, 12],
  coach: []
};

export const GOAL_NAME: Record<Goal, string> = { athlete: 'Sport', longevity: 'Biomarkers & ageing', everyday: 'Energy & fitness', coach: 'Coach' };

/**
 * The app's metrics for each v08 marker of a category, in the pack's order (an empty list: the app has no metric for it).
 * Explicit ids replace the name matching coverage.ts used; a unit test checks the lengths against the data pack, so a
 * new pack that changes a category's markers fails until this map follows it.
 */
export const MARKER_METRICS: Record<number, string[][]> = {
  1: [['glucose'], ['insulin'], [], ['lactate_threshold_hr'], [], [], []],
  2: [['testosterone', 'free_testosterone', 'bioavailable_testosterone', 'shbg'], [], [], [], ['tsh', 'free_t4'], ['igf1'], []],
  3: [['crp'], ['il6'], [], []],
  4: [['calprotectin'], [], []],
  5: [[], ['weight'], ['grip_strength'], ['dexa_alm', 'dexa_fmi', 'dexa_ag_ratio', 'dexa_vat'], ['dexa_bmd_spine', 'dexa_bmd_hip', 'dexa_t_score', 'dexa_z_score']],
  6: [[], [], []],
  7: [['bp_systolic', 'bp_diastolic'], ['bp_heart_rate'], ['pwv'], ['homocysteine'], [], [], []],
  8: [[], ['sleep_duration', 'sleep_efficiency'], [], [], []],
  9: [['nad_blood'], [], []],
  10: [['il6'], []],
  11: [['omega3_index'], ['uric_acid'], [], [], []],
  12: [['ferritin', 'transferrin_sat'], ['b12'], ['folate'], ['homocysteine'], ['vitamin_d_25oh'], ['zinc_plasma'], [], [], []],
  13: [['apob'], ['ldl', 'non_hdl'], ['triglycerides'], ['hdl'], ['lpa_nmol', 'lpa_mgdl']],
  14: [['egfr', 'creatinine', 'cystatin_c'], [], ['urea'], []],
  15: [['alt', 'ast', 'ggt', 'alp', 'albumin'], [], []],
  16: [['platelets', 'inr'], []],
  17: [['spo2'], [], ['bicarbonate'], []],
  18: [['sodium', 'potassium'], [], [], [], []],
  19: [['dunedinpace', 'grimage2'], [], [], []],
  20: [['psa'], []],
  21: [[], ['igf1'], [], [], []],
  22: [['cmj_height'], ['grip_strength'], [], [], [], [], []],
  23: [['vo2max_fitness_test'], ['lactate_threshold_hr'], [], [], []],
  24: [[], [], [], [], [], []],
  25: [['rmssd_supine', 'hrv_rmssd_night'], ['hr_supine'], ['hrr_1min'], [], []],
  27: [['dexa_alm'], ['isometric_pull'], [], []],
  28: [['hba1c'], ['insulin'], [], [], []],
  29: [['bp_systolic', 'bp_diastolic'], [], [], [], []],
  30: [['gsh_gssg'], [], [], [], []],
  31: [['gdf15', 'il6'], [], []],
  33: [['visual_acuity'], ['iop'], [], [], []],
  35: [[], []]
};

/**
 * Schema 2 (pack v10, workbook v03; 1.10.0-alpha.61): the app's metrics by marker name, since v03 lists 368 markers and
 * splits several v09 rows ("ALT, AST, GGT…" is five markers now). Each metric sits where v09 had it; a split row's
 * metrics go to their own markers, and the Polar fitness test to "Wearable or estimated VO₂max". Whole-blood NAD+ left
 * the workbook ("does not track age or lifestyle"), so nad_blood has no marker in this pack. A unit test checks every
 * name against the data pack.
 */
export const MARKER_METRICS_BY_NAME: Record<number, Record<string, string[]>> = {
  1: { 'Fasting glucose': ['glucose'], 'Fasting insulin and HOMA-IR': ['insulin'], 'Blood lactate and lactate threshold': ['lactate_threshold_hr'] },
  2: {
    'Total testosterone': ['testosterone'],
    'Free testosterone (calculated)': ['free_testosterone', 'bioavailable_testosterone'],
    'SHBG (sex hormone-binding globulin)': ['shbg'],
    TSH: ['tsh'],
    'Free T4': ['free_t4'],
    'IGF-1': ['igf1']
  },
  3: { hsCRP: ['crp'], 'IL-6': ['il6'] },
  4: { 'Faecal calprotectin': ['calprotectin'] },
  5: {
    BMI: ['weight'],
    'Grip strength': ['grip_strength'],
    'DXA fat mass and body fat percentage': ['dexa_fmi', 'dexa_ag_ratio', 'dexa_vat'],
    'Appendicular lean mass index (arm and leg lean mass ÷ height²)': ['dexa_alm'],
    'DXA bone mineral density (T-score or Z-score)': ['dexa_bmd_spine', 'dexa_bmd_hip', 'dexa_t_score', 'dexa_z_score']
  },
  7: {
    'Blood pressure (clinic, home, 24-hour ambulatory)': ['bp_systolic', 'bp_diastolic'],
    'Resting heart rate': ['bp_heart_rate'],
    'Carotid-femoral pulse wave velocity': ['pwv'],
    Homocysteine: ['homocysteine']
  },
  8: { 'Sleep duration and regularity (actigraphy)': ['sleep_duration', 'sleep_efficiency'] },
  10: { 'IL-6': ['il6'] },
  11: { 'Omega-3 Index (red-cell EPA + DHA)': ['omega3_index'], 'Uric acid (serum urate)': ['uric_acid'] },
  12: {
    Ferritin: ['ferritin'],
    'Transferrin saturation': ['transferrin_sat'],
    'Vitamin B12 (total)': ['b12'],
    'Folate (serum, red-cell)': ['folate'],
    Homocysteine: ['homocysteine'],
    '25-hydroxyvitamin D': ['vitamin_d_25oh'],
    'Plasma or serum zinc': ['zinc_plasma']
  },
  13: {
    'Apolipoprotein B (apoB)': ['apob'],
    'LDL cholesterol': ['ldl'],
    'Non-HDL cholesterol': ['non_hdl'],
    Triglycerides: ['triglycerides'],
    'HDL cholesterol': ['hdl'],
    'Lipoprotein(a), once in a lifetime': ['lpa_nmol', 'lpa_mgdl']
  },
  14: {
    'eGFR from creatinine': ['egfr'],
    'eGFR from creatinine and cystatin C together': ['cystatin_c'],
    'Serum creatinine (raw value)': ['creatinine'],
    'Urea (BUN)': ['urea']
  },
  15: { ALT: ['alt'], AST: ['ast'], GGT: ['ggt'], 'ALP (alkaline phosphatase)': ['alp'], Albumin: ['albumin'] },
  16: { 'Platelet count': ['platelets'], 'Prothrombin time / INR': ['inr'] },
  17: { 'Pulse oximetry (SpO₂)': ['spo2'], 'Serum or venous bicarbonate (total CO₂)': ['bicarbonate'] },
  18: { 'Serum sodium': ['sodium'], 'Serum potassium': ['potassium'] },
  19: { 'Second- and third-generation methylation clocks (GrimAge2, DunedinPACE)': ['dunedinpace', 'grimage2'] },
  20: { 'PSA (prostate-specific antigen)': ['psa'] },
  21: { 'IGF-1': ['igf1'] },
  22: { 'Countermovement jump (force plate)': ['cmj_height'], 'Grip strength': ['grip_strength'], 'Sit-to-stand power (30-second or 5-times chair stand)': ['sts_30s', 'sts_power_rel'] },
  23: { 'Wearable or estimated VO₂max': ['vo2max_fitness_test'], 'Lactate threshold': ['lactate_threshold_hr'] },
  25: { 'RMSSD (heart-rate variability, morning or overnight)': ['rmssd_supine', 'hrv_rmssd_night'], 'Resting heart rate': ['hr_supine'], 'Heart-rate recovery at 1 minute': ['hrr_1min'] },
  27: { 'Lean mass (DXA)': ['dexa_alm'], 'Strength (one-repetition maximum, isometric test or grip)': ['isometric_pull'] },
  28: { HbA1c: ['hba1c'], 'Fasting insulin and HOMA-IR': ['insulin'] },
  29: { 'Blood pressure': ['bp_systolic', 'bp_diastolic'] },
  30: { 'Whole-blood glutathione, reduced and oxidised (GSH, GSSG)': ['gsh_gssg'] },
  31: { 'GDF-15': ['gdf15'], 'IL-6 (as a SASP protein)': ['il6'] },
  33: { 'Visual acuity (distance and near, best corrected)': ['visual_acuity'], 'Intraocular pressure': ['iop'] }
};

/** Field tests the app scores for a category that v08 does not list by name (the Health Score capacities use them). */
export const EXTRA_METRICS: Record<number, { label: string; metrics: string[]; tier: Tier }[]> = {
  22: [
    { label: 'Chair stands in 30 s', metrics: ['sts_30s'], tier: 'F' },
    { label: 'Fastest walk over 10 m', metrics: ['gait_speed_max'], tier: 'F' }
  ],
  24: [{ label: 'Single-leg balance, eyes closed', metrics: ['single_leg_stance_ec'], tier: 'F' }]
};

/**
 * Why a "needs" category has no age reading (Phase 3): before its first reading, and once measured (1.10.0-alpha.57:
 * a measured category no longer says it needs the test it has).
 */
export const NEEDS_NOTE: Record<number, { waiting: string; measured: string }> = {
  8: { waiting: 'waits for a sleep reference by age', measured: 'no sleep reference by age yet: your own trend' },
  19: { waiting: 'needs a test: an epigenetic clock result', measured: 'shown as the clock reports it; no reference by age' },
  21: { waiting: 'needs a test: IGF-1', measured: 'IGF-1 against your lab’s printed range; no reference by age' }
};

/** One marker of a category: a v08 marker, or a field test the app adds. */
export interface Slot {
  name: string;
  tier: Tier | null;
  metrics: string[];
  /** Added by the app (not in v08's list). */
  extra?: boolean;
  /** Schema 2. */
  validity?: Validity;
  tells?: string;
  howToRead?: string;
}

export function slots(c: Category): Slot[] {
  // A schema-2 pack's markers carry their clinical validity and are mapped by name.
  const byName = c.markers.some((m) => m.validity) ? (MARKER_METRICS_BY_NAME[c.id] ?? {}) : null;
  const map = MARKER_METRICS[c.id] ?? [];
  const listed: Slot[] = c.markers.map((m, i) => ({
    name: m.name,
    tier: m.tier,
    metrics: byName ? (byName[m.name] ?? []) : (map[i] ?? []),
    ...(m.validity ? { validity: m.validity } : {}),
    ...(m.tells ? { tells: m.tells } : {}),
    ...(m.howToRead ? { howToRead: m.howToRead } : {})
  }));
  const have = new Set(listed.flatMap((x) => x.metrics));
  return [
    ...listed,
    ...(EXTRA_METRICS[c.id] ?? []).filter((x) => !x.metrics.every((m) => have.has(m))).map((x) => ({ name: x.label, tier: x.tier, metrics: x.metrics, extra: true }))
  ];
}

/** Clinical validity, best first (schema 2); a slot without one (schema 1, or added by the app) sorts with the first. */
export const VALIDITY_ORDER: readonly Validity[] = ['Established', 'Useful with limits', 'Research only', 'Not recommended'];
export const validityRank = (v: Validity | undefined): number => (v ? VALIDITY_ORDER.indexOf(v) : 0);
/** Research only and Not recommended are listed last and greyed (Nova, 1.10.0-alpha.61). */
export const isMinor = (v: Validity | undefined): boolean => v === 'Research only' || v === 'Not recommended';

/**
 * Measured: the row is not an estimate or a default (the rule Markers, Health Score and the weekly review use).
 * Real: also dated, and not a device estimate (Polar's VO₂max): only these get a verdict or a "reads like" age.
 */
export const isMeasured = (r: MarkerLog): boolean => !r.estimate;
export const isReal = (r: MarkerLog, estimateMetric = false): boolean => !r.estimate && !estimateMetric && !isUndated(r.date);

export type ReadsLike =
  | { kind: 'age'; age: number }
  /** Better than the youngest band: "25 or younger". */
  | { kind: 'younger'; age: number }
  /** Worse than the oldest band. */
  | { kind: 'older'; age: number; label: string }
  /** The values do not move one way with age: the best band is named instead. */
  | { kind: 'peak'; label: string };

/** Ages and values the reference gives: band midpoints, or the exact ages of a points table. */
function anchors(ref: ScienceRef): { age: number; value: number; label: string }[] {
  if (ref.points?.length) return ref.points.map(([a, v]) => ({ age: a, value: v, label: String(a) }));
  return (ref.bands ?? []).map(([lo, hi, v]) => {
    const age = lo < 18 ? hi - 4.5 : hi >= 100 ? lo + 4.5 : (lo + hi) / 2;
    return { age, value: v, label: lo < 18 ? `under ${hi + 1}` : hi >= 100 ? `${lo}+` : `${lo}–${hi}` };
  });
}

/**
 * The age whose published value matches a reading, by straight-line interpolation between band midpoints (the doc's
 * worked example: VO₂max 34.0 between 36.3 at 30–39 and 32.3 at 40–49 reads like about 40). Null without a direction.
 */
export function readsLike(ref: ScienceRef, value: number): ReadsLike | null {
  if (!ref.better || ref.none) return null;
  const a = anchors(ref);
  if (a.length < 2) return null;
  const up = ref.better === 'higher';
  // Values must get worse (or stay level) from each age to the next, or the match is not one age.
  const worse = (x: number, y: number) => (up ? y <= x : y >= x);
  if (!a.every((p, i) => i === 0 || worse(a[i - 1]!.value, p.value)) || a[0]!.value === a[a.length - 1]!.value) {
    const best = a.reduce((b, p) => ((up ? p.value > b.value : p.value < b.value) ? p : b));
    const tied = a.filter((p) => p.value === best.value);
    const label = tied.length > 1 ? `${tied[0]!.label.split('–')[0]}–${tied[tied.length - 1]!.label.split('–').pop()}` : best.label;
    return { kind: 'peak', label };
  }
  const better = (x: number, y: number) => (up ? x > y : x < y);
  if (better(value, a[0]!.value)) return { kind: 'younger', age: YOUNG_AGE };
  const last = a[a.length - 1]!;
  if (better(last.value, value)) return { kind: 'older', age: Math.round(last.age), label: last.label };
  for (let i = 1; i < a.length; i++) {
    const p = a[i - 1]!;
    const q = a[i]!;
    if (p.value === q.value) {
      if (value === p.value) return { kind: 'age', age: Math.round(p.age) };
      continue;
    }
    const t = (value - p.value) / (q.value - p.value);
    if (t >= 0 && t <= 1) return { kind: 'age', age: Math.round(p.age + t * (q.age - p.age)) };
  }
  return null;
}

export type Verdict = 'better' | 'same' | 'worse';

/** A reading against your age's published value, where one direction is better. */
export function verdict(ref: ScienceRef, you: number, yours: number): Verdict | null {
  if (!ref.better) return null;
  if (you === yours) return 'same';
  return (ref.better === 'higher') === you > yours ? 'better' : 'worse';
}

/** One measured marker of a category, ready to draw. */
export interface MarkerView {
  metric: string;
  row: MarkerLog;
  ref: ScienceRef | null;
  refs: AgeRefs | null;
  /** The reading in the reference's unit (ALMI, HOMA-IR), or null when it cannot stand beside it. */
  you: number | null;
  real: boolean;
  verdict: Verdict | null;
  readsLike: ReadsLike | null;
}

export interface MetricInfo {
  estimate?: boolean;
}

/**
 * Your latest reading of every metric of a category, with its references. `comparable` turns a reading into the
 * reference's unit (src/screens/AgeRef.tsx), so a category shows the same value as Health Score and Markers.
 */
export function markerViews(
  c: Category,
  latest: Map<string, MarkerLog>,
  science: Science | null,
  age: number | null,
  comparable: (ref: ScienceRef, r: MarkerLog) => number | null,
  info: (metric: string) => MetricInfo
): MarkerView[] {
  const seen = new Set<string>();
  const out: MarkerView[] = [];
  for (const s of slots(c)) {
    for (const m of s.metrics) {
      const row = latest.get(m);
      if (!row || seen.has(m)) continue;
      seen.add(m);
      const ref = science ? refFor(science, m) ?? null : null;
      const usable = ref && !ref.none ? ref : null;
      const refs = usable ? ageRefs(usable, age) : null;
      const you = usable ? comparable(usable, row) : null;
      const real = isReal(row, info(m).estimate);
      const v = usable && refs?.yours && you !== null && real ? verdict(usable, you, refs.yours.value) : null;
      const rl = usable && you !== null && real ? readsLike(usable, you) : null;
      out.push({ metric: m, row, ref, refs, you, real, verdict: v, readsLike: rl });
    }
  }
  return out;
}

/** Markers of a category with at least one measured reading (estimates and defaults left out), and how many it lists. */
export function measuredCount(c: Category, latest: Map<string, MarkerLog>): { measured: number; listed: number } {
  const all = slots(c);
  const measured = all.filter((s) => s.metrics.some((m) => { const r = latest.get(m); return !!r && isMeasured(r); })).length;
  return { measured, listed: all.length };
}

/** The next thing to measure: the first routine lab, else the first home or field test the app records. */
export function nextStep(c: Category, latest: Map<string, MarkerLog>): string | null {
  const open = slots(c).filter((s) => !s.metrics.some((m) => { const r = latest.get(m); return !!r && isMeasured(r); }));
  const short = (n: string) => lowerFirst(n.split(/[,(]/)[0]!.trim());
  const lab = open.find((s) => s.tier === 'R' && s.metrics.length);
  if (lab) return `add ${short(lab.name)} at the next draw`;
  const field = open.find((s) => (s.tier === 'F' || s.tier === 'S') && s.metrics.length);
  if (field) return field.tier === 'S' ? `next, ${short(field.name)}` : `log ${short(field.name)}`;
  return null;
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** "Fasting glucose" → "fasting glucose" inside a sentence; acronyms (ApoB, HbA1c, EPA) keep their capitals. */
export const lowerFirst = (t: string) => (/^[A-Z][a-z]*(?=[\s,/(-]|$)/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

/** A category's one-line headline: a count, never a score. */
export interface Headline {
  /** "3 of 3", "2 of 9", or null. */
  count: string | null;
  text: string;
  /** Plain sentence with the count in it, for lists and screen readers. */
  line: string;
}

export function headline(c: Category, views: MarkerView[], latest: Map<string, MarkerLog>, age: number | null): Headline {
  const status = statusOf(c.id);
  const { measured, listed } = measuredCount(c, latest);
  const make = (count: string | null, text: string): Headline => ({ count, text, line: count ? `${count} ${text}` : cap(text) });
  if (status === 'scored') {
    const withRef = views.filter((v) => v.refs && v.you !== null);
    const counted = withRef.filter((v) => v.verdict !== null);
    if (counted.length) {
      const n = counted.filter((v) => v.verdict === 'better').length;
      return make(`${n} of ${counted.length}`, counted.length === 1 ? 'measured reads younger than your age' : 'measured read younger than your age');
    }
    if (withRef.some((v) => v.real && v.ref?.better) && age === null) return make(null, 'add your birth date in Profile to compare with your age');
    if (withRef.length) return make(null, withRef.every((v) => !v.real) ? 'estimates only: bars, no age reading' : 'measured: values by age, no verdict');
    if (measured) return make(`${measured} of ${listed}`, 'markers measured');
    const next = nextStep(c, latest);
    return make(null, next ? `not measured yet; ${next}` : 'not measured yet');
  }
  if (status === 'range') return make(`${measured} of ${listed}`, 'markers measured');
  if (status === 'needs') {
    const note = NEEDS_NOTE[c.id];
    return measured ? make(`${measured} of ${listed}`, `measured; ${note?.measured ?? 'no reference by age yet'}`) : make(null, note?.waiting ?? 'waits for a reference or a test');
  }
  if (measured) return make(`${measured} of ${listed}`, 'markers measured');
  const tiers = new Set(c.markers.map((m) => m.tier));
  return make(null, tiers.has('R') || tiers.has('F') ? 'not measured yet' : tiers.has('S') ? 'specialty and research tests only' : 'research tests only');
}

/**
 * Health Score › a capacity › Categories Behind It (board 67): the category that measures it (its metrics' categories,
 * in order), then the categories its cell systems map to. Hidden categories are left out.
 */
export function capacityCategories(metrics: string[], systems: string[], categoryOf: (metric: string) => number | undefined): { id: number; via: string | null }[] {
  const out: { id: number; via: string | null }[] = [];
  const add = (id: number | undefined, via: string | null) => {
    if (id === undefined || HIDDEN.includes(id) || out.some((x) => x.id === id)) return;
    out.push({ id, via });
  };
  for (const m of metrics) add(categoryOf(m), null);
  for (const sys of systems) add(SYSTEM_CATEGORY[sys], sys);
  return out;
}

/** The list order: the goal's first categories, then the rest grouped by v08 panel in pack order. */
export function listOrder(cats: Category[], goal: Goal | null): { first: Category[]; panels: { panel: string; cats: Category[] }[]; hidden: Category[] } {
  const shown = cats.filter((c) => !HIDDEN.includes(c.id));
  const firstIds = goal ? GOAL_FIRST[goal] : [];
  const first = firstIds.map((id) => shown.find((c) => c.id === id)).filter((c): c is Category => !!c);
  const rest = shown.filter((c) => !firstIds.includes(c.id));
  const panels: { panel: string; cats: Category[] }[] = [];
  for (const c of rest) {
    const name = c.panel ?? 'Other';
    const g = panels.find((p) => p.panel === name);
    if (g) g.cats.push(c);
    else panels.push({ panel: name, cats: [c] });
  }
  return { first, panels, hidden: cats.filter((c) => HIDDEN.includes(c.id)) };
}

/** Cell systems that map to a category (Insights › Network's map). */
export function systemsOf(categoryId: number): string[] {
  return Object.entries(SYSTEM_CATEGORY).filter(([, c]) => c === categoryId).map(([s]) => s);
}

// ── What moves it: graded supplements, the watch-list, and the nutrients they deliver ──

const GRADE_ORDER: Record<Grade, number> = { A: 0, B: 1, C: 2, D: 3 };

export interface Delivered {
  nutrientId: string;
  label: string;
  amount: number;
  unit: string;
  /** Share of the US Daily Value, where there is one. */
  dv: number | null;
}

/** Nutrients that matter whatever their Daily Value: the reason the ingredient is taken. */
const KEY_NUTRIENTS: Record<string, number> = { epa_20_5_n_3: 0.05, dha_22_6_n_3: 0.05, nitrate: 0.05, protein: 5, polyphenols: 0.04, lutein_zeaxanthin: 1, astaxanthin: 1 };

/**
 * The main nutrients a dose delivers: 20% of the Daily Value or more, and the key ones (EPA, DHA, nitrate, protein,
 * polyphenols, carotenoid actives), largest share first, at most three. Amounts are composition × dose.
 */
export function delivered(pack: DataPack, ingredientId: string, doseG: number): Delivered[] {
  const comp = pack.composition[ingredientId] ?? {};
  const all: Delivered[] = [];
  for (const [id, perG] of Object.entries(comp)) {
    const n = pack.nutrients.find((x) => x.id === id);
    if (!n || !perG) continue;
    const amount = perG * doseG;
    const dvBase = pack.limits.find((l) => l.nutrientId === id)?.dv ?? null;
    all.push({ nutrientId: id, label: n.label, amount, unit: n.unit, dv: dvBase ? amount / dvBase : null });
  }
  // The nutrient a dose supplies most of keeps its place at 5% DV or more: v09's 0.5 g of magnesium glycinate gives
  // 70.5 mg magnesium (17% DV), which is still what it is taken for.
  const top = all.filter((d) => d.dv !== null).sort((a, b) => b.dv! - a.dv!)[0];
  const out = all.filter((d) => {
    const key = KEY_NUTRIENTS[d.nutrientId];
    return (d.dv !== null && d.dv >= 0.2) || (key !== undefined && d.amount >= key) || (d === top && d.dv! >= 0.05);
  });
  return out.sort((a, b) => Number(KEY_NUTRIENTS[b.nutrientId] !== undefined) - Number(KEY_NUTRIENTS[a.nutrientId] !== undefined) || (b.dv ?? 0) - (a.dv ?? 0) || b.amount - a.amount).slice(0, 3);
}

/** Composition carried over from v04 or entered without checking: the amounts are approximate. */
export const approximate = (i: Ingredient): boolean => /v04|approximate|unverified/i.test(i.compositionSource ?? '');
/** No composition entered at all. */
export const noValues = (i: Ingredient, pack: DataPack): boolean => !Object.keys(pack.composition[i.id] ?? {}).length;

export interface SupplementView {
  ingredient: Ingredient;
  /** Grade for this category's role. */
  grade: Grade;
  mechanism: string | null;
  rationale: string | null;
  inStack: boolean;
  /** Grams a day: your dose when it is in your stack, else the v08 dose. */
  doseG: number | null;
  delivers: Delivered[];
  approximate: boolean;
}

export function supplements(pack: DataPack, categoryId: number, stack: Map<string, number>): SupplementView[] {
  const byId = new Map(pack.ingredients.map((i) => [i.id, i]));
  return pack.rows
    // Schema 2 grades foods and practices too: they are on the category's foods list, not here.
    .filter((r) => r.categoryId === categoryId && byId.has(r.ingredientId) && isProduct(byId.get(r.ingredientId)!))
    .map((r) => {
      const i = byId.get(r.ingredientId)!;
      const doseG = stack.get(i.id) ?? i.doseG;
      return {
        ingredient: i,
        grade: r.grade,
        mechanism: r.mechanism,
        rationale: r.rationale,
        inStack: stack.has(i.id),
        doseG,
        delivers: doseG ? delivered(pack, i.id, doseG) : [],
        approximate: approximate(i)
      };
    })
    .sort((a, b) => GRADE_ORDER[a.grade] - GRADE_ORDER[b.grade] || verdictRank(a.ingredient.verdict) - verdictRank(b.ingredient.verdict) || a.ingredient.name.localeCompare(b.ingredient.name));
}

export interface WatchView {
  name: string;
  grade: string;
  reason: string;
  better: string | null;
}

export function watchlist(pack: DataPack, categoryId: number): WatchView[] {
  return pack.watchlist
    .filter((w) => Number(w['categoryId']) === categoryId)
    .map((w) => ({
      name: String(w['ingredientName'] ?? w['ingredientId'] ?? ''),
      grade: w['grade'] ? String(w['grade']) : '—',
      reason: String(w['reason'] ?? ''),
      better: w['betterNsfOption'] ? String(w['betterNsfOption']) : null
    }))
    .sort((a, b) => a.grade.localeCompare(b.grade) || a.name.localeCompare(b.name));
}

/**
 * The upper-limit rows that concern a category: nutrients its graded supplements deliver, as the Stack check computes
 * them for your stack and usual diet (src/stack/active.ts), so both screens show the same numbers. EPA and DHA bring
 * their combined row.
 */
export function categoryLimits(supps: SupplementView[], flags: LimitFlag[]): LimitFlag[] {
  const ids = new Set(supps.flatMap((s) => s.delivers.map((d) => d.nutrientId)));
  if (ids.has('epa_20_5_n_3') || ids.has('dha_22_6_n_3')) ids.add('epa_dha_combined');
  return flags.filter((f) => ids.has(f.limit.nutrientId));
}
