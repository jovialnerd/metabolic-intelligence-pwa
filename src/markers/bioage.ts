import type { MarkerLog } from '../data/db';
import { dexaAge, type DexaAgeResult } from '../engine/dexa';
import { CALERIE_MEN, kdmAge } from '../engine/kdm';
import { PHENOAGE_MARKERS, phenoAgeFromLabs, type LabValue, type PhenoAgeMarker } from '../engine/phenoage';
import { liveRows } from '../import/pipeline';
import { fromCanonical, metric } from '../metrics/registry';
import { daysBetween, isUndated, usableDate } from './dates';
import { ageOn, type Profile } from './profile';

/** Lab metrics KDM (CALERIE) reads from one blood draw, besides systolic BP. */
export const KDM_LABS = ['albumin', 'alp', 'urea', 'creatinine', 'crp', 'glucose', 'total_cholesterol', 'uric_acid', 'wbc'] as const;
/** Systolic BP counts when measured within this many days of the draw (a cuff reading, home or clinic). */
export const BP_WINDOW_DAYS = 30;

export type MethodResult =
  | { status: 'measured'; age: number; drawDate: string; have: number; need: number }
  | { status: 'incomplete'; have: number; need: number; missing: string[]; drawDate: string | null }
  | { status: 'needs-profile'; why: string };

const label = (id: string) => metric(id).label;

/** Real lab values (tier R, not estimates or old defaults) grouped by draw day. */
function draws(rows: MarkerLog[]): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const r of liveRows(rows)) {
    // A row stored with an impossible date (before 1.10.0-alpha.24 checked them) is not a draw.
    if (r.tier !== 'R' || r.estimate || !Number.isFinite(r.value) || !usableDate(r.date)) continue;
    const day = r.date.slice(0, 10);
    if (!out.has(day)) out.set(day, new Map());
    out.get(day)!.set(r.metric, r.value);
  }
  return out;
}

/** Calendar age on a draw or scan day (undated dashboard rows take the dashboard's age). */
export function drawAge(p: Profile, day: string, today: string): number | null {
  if (isUndated(day)) return p.ageAt?.age ?? ageOn(p, today);
  return ageOn(p, day);
}

export function phenoAgeStatus(rows: MarkerLog[], p: Profile, today: string): MethodResult {
  const byDraw = draws(rows);
  const need = PHENOAGE_MARKERS.length;
  let best: { day: string; missing: PhenoAgeMarker[] } | null = null;
  for (const day of [...byDraw.keys()].sort().reverse()) {
    const labs: LabValue[] = [...byDraw.get(day)!].map(([m, value]) => ({ metric: m, date: day, value, tier: 'R' }));
    const age = drawAge(p, day, today);
    const r = phenoAgeFromLabs(age ?? 0, labs);
    if (r.status === 'measured') {
      if (age === null) return { status: 'needs-profile', why: 'Add your birth date in Profile to compute PhenoAge.' };
      return { status: 'measured', age: r.age, drawDate: day, have: need, need };
    }
    if (!best || r.missing.length < best.missing.length) best = { day, missing: r.missing };
  }
  const missing = best?.missing ?? [...PHENOAGE_MARKERS];
  return { status: 'incomplete', have: need - missing.length, need, missing: missing.map((m) => label(m === 'lymphocyte_pct' ? 'lymphocyte_pct' : m)), drawDate: best?.day ?? null };
}

/** KDM inputs in the CALERIE set's units, from values stored in the app's units. */
export function calerieInputs(v: Map<string, number>, sbp: number | undefined): Record<string, number | undefined> {
  const conv = (id: string, unit: string) => (v.has(id) ? fromCanonical(id, v.get(id)!, unit) : undefined);
  const glucoseMgdl = conv('glucose', 'mg/dL');
  return {
    albumin: conv('albumin', 'g/dL'),
    alp: v.get('alp'),
    bun: conv('urea', 'mg/dL BUN'),
    creatinine: conv('creatinine', 'mg/dL'),
    crp: conv('crp', 'mg/dL'),
    hba1c_from_glucose: glucoseMgdl === undefined ? undefined : (glucoseMgdl + 46.7) / 28.7,
    sbp,
    total_cholesterol: conv('total_cholesterol', 'mg/dL'),
    uric_acid: conv('uric_acid', 'mg/dL'),
    wbc: v.get('wbc')
  };
}

/** Systolic BP for a draw: the reading closest to the draw day within BP_WINDOW_DAYS (undated draws take undated readings). */
function bpFor(rows: MarkerLog[], day: string): number | undefined {
  let best: { d: number; v: number } | undefined;
  for (const r of liveRows(rows)) {
    if (r.metric !== 'bp_systolic' || r.estimate) continue;
    if (isUndated(day) !== isUndated(r.date)) continue;
    const d = isUndated(day) ? 0 : Math.abs(daysBetween(day, r.date));
    if (d <= BP_WINDOW_DAYS && (!best || d < best.d)) best = { d, v: r.value };
  }
  return best?.v;
}

export function kdmStatus(rows: MarkerLog[], p: Profile, today: string): MethodResult {
  if (!p.sex) return { status: 'needs-profile', why: 'KDM parameters are sex-specific: choose one in Profile.' };
  if (p.sex !== 'male') return { status: 'needs-profile', why: 'Only the men’s parameter set is checked so far; the published women’s rows do not add up and are not used.' };
  const set = CALERIE_MEN;
  const need = set.parameters.length;
  const byDraw = draws(rows);
  let best: { day: string; missing: string[] } | null = null;
  for (const day of [...byDraw.keys()].sort().reverse()) {
    const v = byDraw.get(day)!;
    const sbp = bpFor(rows, day);
    const missing = [...KDM_LABS.filter((m) => !v.has(m)).map(label), ...(sbp === undefined ? [label('bp_systolic')] : [])];
    if (missing.length === 0) {
      const age = drawAge(p, day, today);
      if (age === null) return { status: 'needs-profile', why: 'Add your birth date in Profile to compute KDM age.' };
      const r = kdmAge(age, calerieInputs(v, sbp), set);
      if (r.status === 'computed') return { status: 'measured', age: r.age, drawDate: day, have: need, need };
    }
    if (!best || missing.length < best.missing.length) best = { day, missing };
  }
  const missing = best?.missing ?? [...KDM_LABS.map(label), label('bp_systolic')];
  return { status: 'incomplete', have: need - missing.length, need, missing, drawDate: best?.day ?? null };
}

/** DEXA metrics the dashboard's 3-pillar model reads from one scan (the Z-score is not used). */
export const DEXA_AGE_INPUTS = ['dexa_bmd_spine', 'dexa_bmd_hip', 'dexa_t_score', 'dexa_tbs', 'dexa_alm', 'dexa_lean_sym', 'dexa_vat', 'dexa_ag_ratio', 'dexa_fmi'] as const;

export type DexaStatus =
  | { status: 'measured'; scanDate: string; almi: number; tScore: number; result: DexaAgeResult }
  | { status: 'incomplete'; have: number; need: number; missing: string[]; scanDate: string | null; tScore: number | null }
  | { status: 'no-scan' }
  | { status: 'needs-profile'; why: string };

/**
 * The dashboard's DEXA age from the latest real scan: all nine inputs typed or imported
 * on one scan date (estimates never count), plus a measured height for ALMI.
 */
export function dexaStatus(rows: MarkerLog[], p: Profile, today: string): DexaStatus {
  const scans = new Map<string, Map<string, number>>();
  let height: { date: string; value: number } | undefined;
  for (const r of liveRows(rows)) {
    // A scan stored with an impossible date sorted after every real one and hid it, with a NaN age (1.10.0-alpha.24).
    if (r.estimate || !Number.isFinite(r.value) || !usableDate(r.date)) continue;
    if (r.metric === 'height') {
      if (!height || r.date > height.date) height = { date: r.date, value: r.value };
      continue;
    }
    if (!r.metric.startsWith('dexa_')) continue;
    const day = r.date.slice(0, 10);
    if (!scans.has(day)) scans.set(day, new Map());
    scans.get(day)!.set(r.metric, r.value);
  }
  if (scans.size === 0) return { status: 'no-scan' };
  const need = DEXA_AGE_INPUTS.length + 1;
  let best: { day: string; missing: string[]; t: number | null } | null = null;
  for (const day of [...scans.keys()].sort().reverse()) {
    const v = scans.get(day)!;
    const missing = [...DEXA_AGE_INPUTS.filter((m) => !v.has(m)).map(label), ...(height ? [] : [label('height')])];
    if (missing.length === 0) {
      const age = drawAge(p, day, today);
      if (age === null) return { status: 'needs-profile', why: 'Add your birth date in Profile to compute the DEXA age.' };
      const g = (id: string) => v.get(id)!;
      const almi = g('dexa_alm') / (height!.value * height!.value);
      const result = dexaAge(age, {
        bmdSpine: g('dexa_bmd_spine'), bmdHip: g('dexa_bmd_hip'), tScore: g('dexa_t_score'), tbs: g('dexa_tbs'), almi,
        leanSym: g('dexa_lean_sym'), vat: g('dexa_vat'), agRatio: g('dexa_ag_ratio'), fmi: g('dexa_fmi')
      });
      return { status: 'measured', scanDate: day, almi, tScore: g('dexa_t_score'), result };
    }
    if (!best || missing.length < best.missing.length) best = { day, missing, t: v.get('dexa_t_score') ?? null };
  }
  return { status: 'incomplete', have: need - best!.missing.length, need, missing: best!.missing, scanDate: best!.day, tScore: best!.t };
}

export interface BioAgeEntry {
  id: 'phenoage' | 'kdm' | 'dexa';
  name: string;
  age: number;
  /** Method age minus calendar age on the draw or scan day; negative is younger. */
  delta: number;
  date: string;
  kind: 'blood draw' | 'scan';
  /** The dashboard's own model, not a published clock. */
  heuristic: boolean;
}

/** Every method that has a value, in screen order, with its difference from calendar age. */
export function bioAgeEntries(rows: MarkerLog[], p: Profile, today: string): BioAgeEntry[] {
  const out: BioAgeEntry[] = [];
  const add = (id: BioAgeEntry['id'], name: string, age: number, date: string, kind: BioAgeEntry['kind'], heuristic: boolean) => {
    const cal = drawAge(p, date, today);
    // An impossible date gives no age: the entry is left out rather than shown as NaN.
    if (cal !== null && Number.isFinite(cal) && Number.isFinite(age)) out.push({ id, name, age, delta: age - cal, date, kind, heuristic });
  };
  const pheno = phenoAgeStatus(rows, p, today);
  if (pheno.status === 'measured') add('phenoage', 'PhenoAge', pheno.age, pheno.drawDate, 'blood draw', false);
  const kdm = kdmStatus(rows, p, today);
  if (kdm.status === 'measured') add('kdm', 'KDM', kdm.age, kdm.drawDate, 'blood draw', false);
  const dexa = dexaStatus(rows, p, today);
  if (dexa.status === 'measured') add('dexa', 'DEXA', dexa.result.age, dexa.scanDate, 'scan', true);
  return out;
}

/** "8.4 y younger", "2.1 y older", or "Same as calendar" within half a year (as the dashboard did). */
export function deltaText(delta: number): string {
  if (Math.abs(delta) < 0.5) return 'Same as calendar';
  return `${Math.abs(delta).toFixed(1)} y ${delta < 0 ? 'younger' : 'older'}`;
}
