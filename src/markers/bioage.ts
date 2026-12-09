import type { MarkerLog } from '../data/db';
import { CALERIE_MEN, kdmAge } from '../engine/kdm';
import { PHENOAGE_MARKERS, phenoAgeFromLabs, type LabValue, type PhenoAgeMarker } from '../engine/phenoage';
import { liveRows } from '../import/pipeline';
import { fromCanonical, metric } from '../metrics/registry';
import { daysBetween, isUndated } from './dates';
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
    if (r.tier !== 'R' || r.estimate || !Number.isFinite(r.value)) continue;
    const day = r.date.slice(0, 10);
    if (!out.has(day)) out.set(day, new Map());
    out.get(day)!.set(r.metric, r.value);
  }
  return out;
}

function drawAge(p: Profile, day: string, today: string): number | null {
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
