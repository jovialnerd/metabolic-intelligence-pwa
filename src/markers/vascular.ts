import type { MarkerLog } from '../data/db';
import { daysBetween } from './dates';
import { addDays } from '../train/plan';

/**
 * Vascular age: the age at which healthy people whose blood pressure is like yours have your pulse wave velocity.
 *
 * Reference: the Reference Values for Arterial Stiffness' Collaboration, Eur Heart J 2010;31:2338–50,
 * doi:10.1093/eurheartj/ehq165, Table 6: carotid–femoral PWV against age in each 2007 ESH/ESC blood pressure
 * group of the reference population (no cardiovascular disease, no diabetes, no blood pressure or lipid drugs),
 * PWV = a2·age² + a1·age + a0. Coefficients checked against the paper's table on 2026-12-12.
 *
 * The Withings scale times the pulse from heart to feet, standing. Against carotid–femoral PWV the SD of the
 * difference was 1.39 m/s (Campo 2017, Am J Hypertens, doi:10.1093/ajh/hpx059): that is the range shown.
 * An estimate from a home device: it never feeds PhenoAge, KDM or DEXA age.
 */

export type BpGroupId = 'optimal' | 'normal' | 'highNormal' | 'raised' | 'high';
export interface BpGroup { id: BpGroupId; label: string; range: string; a2: number; a1: number; a0: number }

/** The 2007 ESH/ESC groups RVAS used, lowest first. The last two are named without diagnosis words. */
export const BP_GROUPS: BpGroup[] = [
  { id: 'optimal', label: 'Optimal', range: 'under 120/80', a2: 0.83e-3, a1: 0, a0: 5.55 },
  { id: 'normal', label: 'Normal', range: '120–129 / 80–84', a2: 0.99e-3, a1: 0, a0: 5.69 },
  { id: 'highNormal', label: 'High normal', range: '130–139 / 85–89', a2: 1.05e-3, a1: 0, a0: 5.91 },
  { id: 'raised', label: 'Raised', range: '140–159 / 90–99', a2: 1.18e-3, a1: 0, a0: 6.17 },
  { id: 'high', label: 'High', range: '160/100 or more', a2: 0.85e-3, a1: 0.044, a0: 5.73 }
];

export const VASC = {
  /** SD of the scale's difference from carotid–femoral PWV, m/s (Campo 2017). */
  scaleSd: 1.39,
  /** The estimate: readings in the 4 weeks to your latest one (pick). */
  windowDays: 28,
  minReadings: 2,
  /** Older than this, the card turns grey (pick). */
  staleDays: 90,
  /** Your blood pressure group: the home average over 12 months, at least 3 readings (pick). */
  bpDays: 365,
  bpRecentDays: 90,
  bpMin: 3,
  /** Your usual range: estimates over 12 months, before the latest 4 weeks (pick). */
  bandDays: 365,
  bandMin: 6,
  /** The ages the reference curves cover. */
  ageMin: 20,
  ageMax: 90
} as const;

export const bpGroup = (id: BpGroupId): BpGroup => BP_GROUPS.find((g) => g.id === id)!;

/** The group of a blood pressure, on whole numbers as they are shown; the higher of the two readings decides. */
export function groupOf(sys: number, dia: number): BpGroupId {
  const s = Math.round(sys);
  const d = Math.round(dia);
  if (s >= 160 || d >= 100) return 'high';
  if (s >= 140 || d >= 90) return 'raised';
  if (s >= 130 || d >= 85) return 'highNormal';
  if (s >= 120 || d >= 80) return 'normal';
  return 'optimal';
}

/** The reference PWV of a group at an age, m/s. */
export function pwvAt(id: BpGroupId, age: number): number {
  const g = bpGroup(id);
  return g.a2 * age * age + g.a1 * age + g.a0;
}

/** An age read off a curve; `clamp` is −1 below the curve's youngest age, 1 above its oldest. */
export interface Est { age: number; clamp: -1 | 0 | 1 }

/** The age at which the group's reference PWV equals `pwv`. */
export function ageFor(id: BpGroupId, pwv: number): Est {
  const g = bpGroup(id);
  if (pwv <= pwvAt(id, VASC.ageMin)) return { age: VASC.ageMin, clamp: -1 };
  if (pwv >= pwvAt(id, VASC.ageMax)) return { age: VASC.ageMax, clamp: 1 };
  const age = (-g.a1 + Math.sqrt(g.a1 * g.a1 - 4 * g.a2 * (g.a0 - pwv))) / (2 * g.a2);
  return { age, clamp: 0 };
}

/** Newest value of a metric per local day, up to `today`. */
function perDay(rows: MarkerLog[], metric: string, today: string): Map<string, number> {
  const best = new Map<string, { v: number; id: number }>();
  for (const r of rows) {
    if (r.metric !== metric || r.date.startsWith('0000')) continue;
    const d = r.date.slice(0, 10);
    if (d > today) continue;
    const cur = best.get(d);
    if (!cur || (r.id ?? 0) > cur.id) best.set(d, { v: r.value, id: r.id ?? 0 });
  }
  return new Map([...best].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, x]) => [d, x.v]));
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = avg(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

export interface PwvWindow { last?: string; values: number[]; mean: number; days: Map<string, number> }

/**
 * The scale's PWV over the 4 weeks to your latest reading (one value a day). Shared by the Vascular age and
 * Arterial stiffness cards, so both show the same 4-week average.
 */
export function pwvWindow(live: MarkerLog[], today: string): PwvWindow {
  const days = perDay(live, 'pwv', today);
  let last: string | undefined;
  for (const d of days.keys()) last = d;
  if (!last) return { values: [], mean: NaN, days };
  const from = addDays(last, -(VASC.windowDays - 1));
  const values = [...days].filter(([d]) => d >= from).map(([, v]) => v);
  return { last, values, mean: avg(values), days };
}

export interface BpAverage { sys: number; dia: number; n: number; group: BpGroupId }

/** The home average of every cuff reading dated in the `days` days to `today`; null below `min` readings. */
export function bpAverage(live: MarkerLog[], today: string, days: number, min: number = VASC.bpMin): BpAverage | null {
  const from = addDays(today, -(days - 1));
  const pick = (m: string) => live.filter((r) => r.metric === m && !r.date.startsWith('0000') && r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= today).map((r) => r.value);
  const s = pick('bp_systolic');
  const d = pick('bp_diastolic');
  if (s.length < min || d.length < min) return null;
  const sys = Math.round(avg(s));
  const dia = Math.round(avg(d));
  return { sys, dia, n: s.length, group: groupOf(sys, dia) };
}

export interface VascularResult {
  last: string;
  /** Readings in the 4-week window and their mean, m/s. */
  n: number;
  pwv: number;
  est: Est;
  /** One SD of the scale's difference from the clinic test either side. */
  lo: Est;
  hi: Est;
  bp: BpAverage;
  /** The last 90 days, when they put you in another group. */
  recent?: BpAverage & { est: Est };
  /** The same PWV read against each group. */
  byGroup: { id: BpGroupId; est: Est }[];
  /** The estimate at each reading over 12 months, against your current group. */
  series: { date: string; v: number }[];
  /** Mean ± 1 SD of the estimates before the latest 4 weeks. */
  band: { lo: number; hi: number; mean: number; sd: number; n: number } | null;
  stale: boolean;
  /** A cuff reading on the morning of a weigh-in within 90 days. */
  sameDayBp: boolean;
}

export type Vascular = { kind: 'ok'; r: VascularResult } | { kind: 'noPwv' } | { kind: 'fewPwv'; last: string; n: number } | { kind: 'noBp'; last: string; bpN: number };

/** Everything the Vascular age card and its detail show, from your stored rows (already live). */
export function vascular(live: MarkerLog[], today: string): Vascular {
  const w = pwvWindow(live, today);
  if (!w.last) return { kind: 'noPwv' };
  if (w.values.length < VASC.minReadings) return { kind: 'fewPwv', last: w.last, n: w.values.length };
  const bp = bpAverage(live, today, VASC.bpDays);
  if (!bp) {
    const from = addDays(today, -(VASC.bpDays - 1));
    const bpN = live.filter((r) => r.metric === 'bp_systolic' && r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= today).length;
    return { kind: 'noBp', last: w.last, bpN };
  }
  const g = bp.group;
  const est = ageFor(g, w.mean);
  const lo = ageFor(g, w.mean - VASC.scaleSd);
  const hi = ageFor(g, w.mean + VASC.scaleSd);
  const rec = bpAverage(live, today, VASC.bpRecentDays);
  const recent = rec && rec.group !== g ? { ...rec, est: ageFor(rec.group, w.mean) } : undefined;
  const byGroup = BP_GROUPS.map((x) => ({ id: x.id, est: ageFor(x.id, w.mean) }));

  const start = addDays(today, -(VASC.bandDays - 1));
  const dates = [...w.days.keys()].filter((d) => d >= start);
  const series = dates.map((d) => {
    const from = addDays(d, -(VASC.windowDays - 1));
    const xs = [...w.days].filter(([x]) => x >= from && x <= d).map(([, v]) => v);
    return { date: d, v: ageFor(g, avg(xs)).age };
  });
  const before = addDays(w.last, -(VASC.windowDays - 1));
  const base = series.filter((p) => p.date < before);
  const spread = base.length ? daysBetween(base[0]!.date, base[base.length - 1]!.date) : 0;
  const bv = base.map((p) => p.v);
  const band = base.length >= VASC.bandMin && spread >= 60 ? { lo: avg(bv) - sd(bv), hi: avg(bv) + sd(bv), mean: avg(bv), sd: sd(bv), n: bv.length } : null;

  const bpDays = new Set(live.filter((r) => r.metric === 'bp_systolic').map((r) => r.date.slice(0, 10)));
  const near = addDays(today, -(VASC.staleDays - 1));
  const sameDayBp = [...w.days.keys()].some((d) => d >= near && bpDays.has(d));
  return {
    kind: 'ok',
    r: { last: w.last, n: w.values.length, pwv: w.mean, est, lo, hi, bp, ...(recent ? { recent } : {}), byGroup, series, band, stale: daysBetween(w.last, today) > VASC.staleDays, sameDayBp }
  };
}
