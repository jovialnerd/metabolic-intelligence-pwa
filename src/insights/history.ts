import type { MarkerLog } from '../data/db';
import type { InsightCard, Point } from './engine';
import type { InsightId } from './rulepack';

/**
 * A history on every card (Phase 12, boards 169–170; Nova, 24 December: option B, the last 8 readings;
 * 1.10.0-alpha.69). The last readings of the card's own measure, from the whole history and not only the window the
 * card's rule reads, so an imported history shows on the first open. One value a day (the last stored that day).
 * Under 2 readings there is no graph.
 */
export const HIST_N = 8;

export type Hist =
  | { kind: 'line'; pts: Point[] }
  | { kind: 'bp'; pts: { date: string; sys: number; dia: number }[] }
  | { kind: 'dots'; bed: Point[]; wake: Point[] };

/** The measure behind each card's big value; where two are listed, the first one with readings (as the card picks). */
const LINE: Partial<Record<InsightId, string[]>> = {
  recovery: ['hrv_rmssd_night'],
  sleeptime: ['sleep_duration'],
  ortho: ['hr_standing'],
  fitness: ['vo2max_fitness_test'],
  jump: ['cmj_height'],
  muscle: ['dexa_alm', 'grip_strength'],
  visceral: ['dexa_vat', 'visceral_fat'],
  glucose: ['hba1c', 'glucose'],
  lipids: ['apob', 'ldl'],
  crp: ['crp'],
  pwv: ['pwv']
};

/** Which cards draw a history: the line cards above, blood pressure, sleep regularity and vascular age. */
export const HAS_HISTORY = (id: InsightId): boolean => id in LINE || id === 'bp' || id === 'sleepreg' || id === 'vascular';

function byDay(rows: readonly MarkerLog[], metric: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) if (r.metric === metric && Number.isFinite(r.value)) out.set(r.date.slice(0, 10), r.value);
  return new Map([...out.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

const lastN = <T,>(xs: T[]): T[] => xs.slice(-HIST_N);

export function history(id: InsightId, rows: readonly MarkerLog[], c?: InsightCard): Hist | null {
  if (id === 'bp') {
    const s = byDay(rows, 'bp_systolic');
    const d = byDay(rows, 'bp_diastolic');
    const pts = lastN([...s.keys()].filter((k) => d.has(k)).map((k) => ({ date: k, sys: s.get(k)!, dia: d.get(k)! })));
    return pts.length >= 2 ? { kind: 'bp', pts } : null;
  }
  if (id === 'sleepreg') {
    const s = byDay(rows, 'sleep_start');
    const e = byDay(rows, 'sleep_end');
    const days = lastN([...s.keys()].filter((k) => e.has(k)));
    return days.length >= 2 ? { kind: 'dots', bed: days.map((k) => ({ date: k, v: s.get(k)! })), wake: days.map((k) => ({ date: k, v: e.get(k)! })) } : null;
  }
  if (id === 'vascular') {
    // the estimate is worked out week by week by the card itself; its own series is the history
    const pts = lastN(c?.series ?? []);
    return pts.length >= 2 ? { kind: 'line', pts } : null;
  }
  for (const m of LINE[id] ?? []) {
    const days = byDay(rows, m);
    if (!days.size) continue;
    const pts = lastN([...days.entries()].map(([date, v]) => ({ date, v })));
    return pts.length >= 2 ? { kind: 'line', pts } : null;
  }
  return null;
}

/** One measure's last 8 days, for a summary card's row (Body Composition, 1.10.0-alpha.71). */
export function metricPoints(rows: readonly MarkerLog[], metric: string): Point[] {
  return lastN([...byDay(rows, metric).entries()].map(([date, v]) => ({ date, v })));
}

/**
 * Fat-free mass as the scale sends it; where it sends none, weight minus fat mass on the days that have both, which is
 * how Withings defines it (Nova, 24 December; src/metrics/registry.ts). `derived` says which.
 */
export function fatFreePoints(rows: readonly MarkerLog[]): { pts: Point[]; derived: boolean } {
  const own = metricPoints(rows, 'fat_free_mass');
  if (own.length) return { pts: own, derived: false };
  const w = byDay(rows, 'weight');
  const f = byDay(rows, 'fat_mass');
  const pts = lastN([...w.keys()].filter((k) => f.has(k)).map((k) => ({ date: k, v: w.get(k)! - f.get(k)! })));
  return { pts, derived: pts.length > 0 };
}
