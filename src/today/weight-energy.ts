import type { MarkerLog } from '../data/db';
import { dayValues } from './baseline';

/**
 * Weight and energy dropping together for 2 weeks (1.10.0-alpha.40; the Phase 6 red flag, a design default): the
 * latest weight of the last 7 days 2% or more under the middle weight of 2 to 4 weeks ago, while energy over the last
 * 14 days sits 1 or more under the 4 weeks before (5 check-ins in each, at least). While it holds, weight and body
 * composition stay off Today and Profile (Mountjoy 2023), as they do under 18.
 */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export function weightEnergyDrop(rows: readonly MarkerLog[], today: string): { pct: number } | null {
  const w = rows.filter((r) => r.metric === 'weight' && !r.date.startsWith('0000') && r.date.slice(0, 10) <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const now = w.filter((r) => daysBetween(r.date.slice(0, 10), today) <= 6);
  const then = w.filter((r) => { const k = daysBetween(r.date.slice(0, 10), today); return k >= 14 && k <= 28; }).map((r) => r.value).sort((a, b) => a - b);
  if (!now.length || !then.length) return null;
  const energy = dayValues(rows.filter((r) => r.metric === 'energy' && r.source === 'self' && r.date.slice(0, 10) <= today));
  const avg = (a: number, b: number) => {
    const xs = [...energy].filter(([d]) => { const k = daysBetween(d, today); return k >= a && k <= b; }).map(([, v]) => v);
    return xs.length >= 5 ? xs.reduce((x, y) => x + y, 0) / xs.length : null;
  };
  const latest = now[now.length - 1]!.value, mid = then[Math.floor(then.length / 2)]!;
  const e14 = avg(0, 13), e28 = avg(14, 41);
  return latest <= mid * 0.98 && e14 !== null && e28 !== null && e14 <= e28 - 1 ? { pct: ((latest - mid) / mid) * 100 } : null;
}

/** Weight and body composition kept off the app's own screens: under 18, or while weight and energy drop together. */
export function bodyHidden(rows: readonly MarkerLog[] | null, today: string, age: number | null): 'youth' | 'flag' | null {
  if (age !== null && age >= 0 && age < 18) return 'youth';
  return rows && weightEnergyDrop(rows, today) ? 'flag' : null;
}

export const BODY_HIDDEN_TEXT = {
  youth: 'Under 18, weight and body composition stay off your screens (Youth Mode). New readings still save for your staff.',
  flag: 'While weight and energy are dropping together, weight and body composition stay off your screens. Talk to your staff or doctor; readings still save.'
} as const;
