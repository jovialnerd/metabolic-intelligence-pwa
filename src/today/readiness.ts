import type { MarkerLog } from '../data/db';

/**
 * Retired in 1.10.0-alpha.37: the morning briefing (src/today/status.ts) replaced this Ready / Caution / Easy day rule
 * everywhere. Nothing in the app imports it; it stays, with its tests, until it is removed.
 *
 *
 * The morning readiness rule from the design (mockups 1 and 2): HRV inside its 7-day band
 * and overnight heart rate no more than 5 bpm over its baseline. Two red days in a row
 * suggest a deload week. A training guide from the app's own rule, not medical advice.
 *
 * - HRV band: mean ± 1 SD of ln(RMSSD) over the 7 nights before the morning (at least 5).
 * - Heart-rate baseline: median overnight heart rate of the 28 nights before (at least 14).
 */
export type DayStatus = 'green' | 'amber' | 'red';

export interface Readiness {
  date: string;
  hrv?: number;
  hrvBand?: [number, number];
  hrvOk?: boolean;
  hr?: number;
  hrBase?: number;
  hrOk?: boolean;
  status?: DayStatus;
  /** Two red mornings in a row (this one and the one before). */
  deload: boolean;
  /** What is missing for a verdict, if anything. */
  missing: string[];
}

function byDate(rows: MarkerLog[]): Map<string, number> {
  const m = new Map<string, { v: number; id: number }>();
  for (const r of rows) {
    const d = r.date.slice(0, 10);
    const cur = m.get(d);
    if (!cur || (r.id ?? 0) > cur.id) m.set(d, { v: r.value, id: r.id ?? 0 });
  }
  return new Map([...m].map(([d, x]) => [d, x.v]));
}

function before(days: Map<string, number>, date: string, n: number): number[] {
  return [...days.entries()]
    .filter(([d]) => d < date)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, n)
    .map(([, v]) => v);
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function assess(hrvDays: Map<string, number>, hrDays: Map<string, number>, date: string): Omit<Readiness, 'deload'> {
  const out: Omit<Readiness, 'deload'> = { date, missing: [] };
  const hrv = hrvDays.get(date);
  const hr = hrDays.get(date);
  const prevHrv = before(hrvDays, date, 7).filter((v) => v > 0);
  const prevHr = before(hrDays, date, 28);
  if (hrv !== undefined) out.hrv = hrv;
  if (hr !== undefined) out.hr = hr;
  if (prevHrv.length >= 5 && hrv !== undefined && hrv > 0) {
    const ln = prevHrv.map(Math.log);
    const mean = ln.reduce((a, b) => a + b, 0) / ln.length;
    const sd = Math.sqrt(ln.reduce((a, b) => a + (b - mean) ** 2, 0) / (ln.length - 1));
    out.hrvBand = [Math.exp(mean - sd), Math.exp(mean + sd)];
    out.hrvOk = Math.log(hrv) >= mean - sd;
  } else out.missing.push(hrv === undefined ? 'this morning’s HRV' : 'HRV from 5 of the last 7 nights');
  if (prevHr.length >= 14 && hr !== undefined) {
    out.hrBase = median(prevHr);
    out.hrOk = hr <= out.hrBase + 5;
  } else out.missing.push(hr === undefined ? 'this morning’s heart rate' : 'heart rate from 14 of the last 28 nights');
  if (out.hrvOk !== undefined && out.hrOk !== undefined) {
    const reds = Number(!out.hrvOk) + Number(!out.hrOk);
    out.status = reds === 0 ? 'green' : reds === 1 ? 'amber' : 'red';
  }
  return out;
}

export function readiness(hrvRows: MarkerLog[], hrRows: MarkerLog[], date: string, yesterday: string): Readiness {
  const hrvDays = byDate(hrvRows);
  const hrDays = byDate(hrRows);
  const today = assess(hrvDays, hrDays, date);
  const prev = assess(hrvDays, hrDays, yesterday);
  return { ...today, deload: today.status === 'red' && prev.status === 'red' };
}

export const STATUS_TEXT: Record<DayStatus, { tag: string; plan: string }> = {
  green: { tag: 'READY', plan: 'Train as planned' },
  amber: { tag: 'CAUTION', plan: 'Train, but cut volume or intensity' },
  red: { tag: 'EASY DAY', plan: 'Recovery or skills only' }
};
