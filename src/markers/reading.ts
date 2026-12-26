import type { MarkerLog } from '../data/db';
import { metric } from '../metrics/registry';
import { clockText, formatDay, isUndated } from './dates';

/**
 * One reading as every screen shows it (1.10.0-alpha.27): Markers, Profile, Health Score, the Systems pages,
 * the Today tiles and the My Focus cards all format a stored value here, so the same reading never shows
 * two ways (blood pressure, HRV, sleep time, lean mass, visceral fat, PWV…).
 */

/** Durations stored in seconds, shown as hours and minutes. */
export const DURATION = new Set(['sleep_duration', 'sleep_deep', 'sleep_rem', 'sleep_light', 'sleep_wake']);

/** Seconds as "7 h 05 min": whole minutes, two digits. */
export function hoursMinutesText(seconds: number): string {
  const total = Math.round(seconds / 60);
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')} min`;
}

/** Appendicular lean mass index, kg/m², from DXA lean mass (kg) and height (m). */
export const almiOf = (almKg: number, heightM: number) => almKg / heightM ** 2;

/**
 * A stored value's number and unit: rounded to the metric's step where it has one (HRV, heart rate, sleep),
 * else to its decimals, with trailing zeros dropped. Jump height is shown in cm, durations in hours and
 * minutes, clock values as a time.
 */
export function readingParts(id: string, value: number): { value: string; unit: string } {
  if (DURATION.has(id)) return { value: hoursMinutesText(value), unit: '' };
  const m = metric(id);
  if (m.clock) return { value: clockText(value), unit: '' };
  if (id === 'cmj_height') return { value: String(Number((value * 100).toFixed(1))), unit: 'cm' };
  const step = m.step && m.step >= 10 ** -m.decimals ? m.step : 0;
  const v = step ? Math.round(value / step) * step : value;
  return { value: String(Number(v.toFixed(m.decimals))), unit: m.unit };
}

/** "49 ms", "7 h 05 min", "8.5" (an index or score needs no unit after its name). */
export function readingText(id: string, value: number): string {
  const p = readingParts(id, value);
  return p.unit && p.unit !== 'index' && !p.unit.startsWith('score') ? `${p.value} ${p.unit}` : p.value;
}

/** ALMI as every screen shows it: two decimals. */
export const almiText = (almKg: number, heightM: number) => `${almiOf(almKg, heightM).toFixed(2)} kg/m²`;

/** A reading's day: "14 Dec 2026", or "undated" for a value brought in from the old dashboard. */
export const readingDay = (date: string) => (isUndated(date) ? 'undated' : formatDay(date));

/** Blood pressure as one reading: the diastolic taken with the latest systolic (same time, else same day); `rows` live. */
export function bpPair(sys: MarkerLog | undefined, rows: MarkerLog[]): { sys: MarkerLog; dia: MarkerLog } | null {
  if (!sys) return null;
  const dia = rows.filter((r) => r.metric === 'bp_diastolic');
  const same = dia.find((r) => r.date === sys.date) ?? dia.filter((r) => r.date.slice(0, 10) === sys.date.slice(0, 10)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return same ? { sys, dia: same } : null;
}

export const bpText = (p: { sys: MarkerLog; dia: MarkerLog }) => `${Math.round(p.sys.value)}/${Math.round(p.dia.value)} mmHg`;
