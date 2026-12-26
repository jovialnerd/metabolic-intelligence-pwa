import type { Session, WorkoutHrRow } from '../data/db';
import { liveRows } from '../import/pipeline';

/**
 * Workouts one by one (Train › Workouts, its detail, and My Focus' Latest workout): each Polar workout with its
 * heart-rate curve, and time in Polar's five heart-rate zones.
 */

/** Polar's heart-rate zones, as a share of maximum heart rate (Polar Flow's defaults and names). */
export const ZONES = [
  { n: 1, lo: 0.5, name: 'Very light', color: '#9aa4ad' },
  { n: 2, lo: 0.6, name: 'Light', color: '#4a90d9' },
  { n: 3, lo: 0.7, name: 'Moderate', color: '#3fae6a' },
  { n: 4, lo: 0.8, name: 'Hard', color: '#e0a91c' },
  { n: 5, lo: 0.9, name: 'Maximum', color: '#d9453b' }
] as const;

/** The maximum heart rate the zones and Cardio Load use, as set in Polar Flow; typed once on Train › Workouts. */
export { HRMAX_KEY } from './cardio';

export interface Workout {
  s: Session;
  hr?: WorkoutHrRow;
}

/** "Beach volley"; an export's numeric sport id is shown as it is, since its name is not in the file. */
export function sportName(kind: string): string {
  const k = kind.replace(/^(polar|hc):/, '').trim();
  if (/^\d+$/.test(k)) return `Polar sport ${k}`;
  if (/^type \d+$/.test(k)) return `Workout (${k})`;
  return k || 'Workout';
}

/** Every live workout, newest first, each with its curve: by Health Connect id, else one starting within 2 minutes. */
export function joinWorkouts(sessions: Session[], curves: WorkoutHrRow[]): Workout[] {
  const byKey = new Map(curves.map((c) => [c.key, c]));
  const byTime = curves.map((c) => ({ c, t: Date.parse(c.start) }));
  return liveRows(sessions)
    .filter((s) => !s.removed)
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))
    .map((s) => {
      const t = Date.parse(s.start);
      const hr = (s.externalId ? byKey.get(s.externalId) : undefined) ?? byTime.find((x) => Math.abs(x.t - t) <= 120_000)?.c;
      return hr ? { s, hr } : { s };
    });
}

export function minutesOf(s: Session): number | undefined {
  if (s.durationMin !== undefined) return s.durationMin;
  return s.end ? (Date.parse(s.end) - Date.parse(s.start)) / 60_000 : undefined;
}

/** Lowest, mean and highest of a curve, gaps left out. */
export function curveStats(bpm: number[]): { min: number; avg: number; max: number } | null {
  const v = bpm.filter((x) => x > 0);
  if (!v.length) return null;
  return { min: Math.min(...v), avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length), max: Math.max(...v) };
}

/** Seconds in each of the 5 zones; slots under 50% of maximum count in none, as in Polar Flow. */
export function zoneSeconds(bpm: number[], step: number, hrMax: number): number[] {
  const out = [0, 0, 0, 0, 0];
  for (const b of bpm) {
    if (!(b > 0)) continue;
    const share = b / hrMax;
    for (let z = 4; z >= 0; z--) if (share >= ZONES[z]!.lo) { out[z]! += step; break; }
  }
  return out;
}

/** Until a maximum is set: the highest heart rate in the last 12 months of workouts. */
export function hrMaxFromWorkouts(sessions: Session[], today: string): number | null {
  const from = Date.parse(`${today}T00:00:00Z`) - 365 * 86_400_000;
  const xs = liveRows(sessions).filter((s) => !s.removed && Date.parse(s.start) >= from && (s.hrMax ?? 0) > 0).map((s) => s.hrMax!);
  return xs.length ? Math.max(...xs) : null;
}

/** "2 h 04 min", "45 min". */
export function durationText(min: number): string {
  const m = Math.round(min);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}

/** "1:31:44", "18:47". */
export function clockText(sec: number): string {
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
