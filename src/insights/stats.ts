import type { MarkerLog } from '../data/db';
import { hoursMinutesText } from '../markers/reading';
import { addDays } from '../train/plan';

/** One value per local day: the newest row of each date (rows already live), up to `today`. */
export function daily(rows: MarkerLog[], metric: string, today: string): Map<string, number> {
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

/** Every reading of a metric (several a day allowed) dated from..to inclusive. */
export function readings(rows: MarkerLog[], metric: string, from: string, to: string): MarkerLog[] {
  return rows.filter((r) => r.metric === metric && r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= to);
}

/** Values whose date is in from..to inclusive. */
export function between(days: Map<string, number>, from: string, to: string): number[] {
  const out: number[] = [];
  for (const [d, v] of days) if (d >= from && d <= to) out.push(v);
  return out;
}

export function lastDate(days: Map<string, number>): string | undefined {
  let last: string | undefined;
  for (const d of days.keys()) last = d;
  return last;
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Sample standard deviation; 0 for fewer than 2 values. */
export function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export interface Band { lo: number; hi: number; mean: number; sd: number; n: number }

/** Mean ± 1 SD of the values dated in the `days` days before `end` (exclusive); null below `minValues`. */
export function band(values: Map<string, number>, end: string, days: number, minValues: number, f: (v: number) => number = (v) => v, k = 1): Band | null {
  const xs = between(values, addDays(end, -days), addDays(end, -1)).map(f);
  if (xs.length < minValues) return null;
  const m = mean(xs);
  const s = sd(xs);
  return { lo: m - k * s, hi: m + k * s, mean: m, sd: s, n: xs.length };
}

/** Mean of the values in the `n` days ending on `date`, when at least `min` exist. */
export function rolling(values: Map<string, number>, date: string, n: number, min: number, f: (v: number) => number = (v) => v): number | null {
  const xs = between(values, addDays(date, -(n - 1)), date).map(f);
  return xs.length >= min ? mean(xs) : null;
}

/** Pearson's r; null for fewer than 3 pairs or no spread. */
export function pearson(pairs: [number, number][]): number | null {
  if (pairs.length < 3) return null;
  const mx = mean(pairs.map((p) => p[0]));
  const my = mean(pairs.map((p) => p[1]));
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [x, y] of pairs) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "9 Dec". */
export function shortDay(date: string): string {
  const [, m, d] = date.slice(0, 10).split('-').map(Number);
  return m && m >= 1 && m <= 12 ? `${d} ${MONTHS[m - 1]}` : date.slice(5, 10);
}

/** Seconds as "7 h 05 min". */
export function hm(seconds: number): string {
  return hoursMinutesText(seconds);
}

export const round1 = (v: number) => Math.round(v * 10) / 10;
