import { watchRow } from '../markers/inputs';
import type { PersonalDB } from '../data/db';
import { readingParts } from '../markers/reading';
import { MORNING_FIELDS, RECHARGE_LEVELS } from './morning';
import { liveRows } from './pipeline';

export interface MorningValues {
  /** metric id → current value (canonical unit) for that morning. */
  values: Record<string, number>;
  note?: string;
  /** "Feeling unwell?" and what was ticked, from the latest check-in of that morning (1.10.0-alpha.36). */
  unwell?: boolean;
  symptoms?: string[];
  /** True when anything was stored for that morning (typed, CSV or a Polar export). */
  exists: boolean;
}

/** What is stored for one morning: the morning fields from their own source, and the latest note. */
export async function loadMorning(db: PersonalDB, date: string): Promise<MorningValues> {
  const values: Record<string, number> = {};
  for (const f of MORNING_FIELDS) {
    const rows = liveRows(await db.markerLogs.where('[metric+date]').equals([f.metric, date]).toArray()).filter((r) => r.source === f.source || (f.source === 'polar' && watchRow(r)));
    const latest = rows.sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
    if (latest) values[f.metric] = latest.value;
  }
  // The weekly health check is stored as a check-in of its own (source 'weekly', 1.10.0-alpha.36); it is not the morning's.
  const checkIns = liveRows(await db.checkIns.where('date').equals(date).toArray()).filter((c) => c.source !== 'weekly').sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
  const note = checkIns[0]?.note;
  const c = checkIns[0];
  return {
    values,
    ...(note ? { note } : {}),
    ...(c?.unwell !== undefined ? { unwell: c.unwell } : {}),
    ...(c?.symptoms?.length ? { symptoms: c.symptoms } : {}),
    exists: Object.keys(values).length > 0 || checkIns.length > 0
  };
}

/** Sleep seconds as hours and whole minutes. */
export function hoursMinutes(seconds: number): { h: number; m: number } {
  const total = Math.round(seconds / 60);
  return { h: Math.floor(total / 60), m: total % 60 };
}

/** A morning value as the Polar app shows it. */
export function formatMorning(metricId: string, v: number): string {
  if (metricId === 'nightly_recharge_status') return RECHARGE_LEVELS[Math.round(v) - 1] ?? String(v);
  if (['readiness', 'soreness', 'joints', 'energy', 'stress'].includes(metricId)) return `${v} of 5`;
  if (metricId === 'ans_charge') return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
  // Sleep time and every other value as the rest of the app shows it (1.10.0-alpha.27).
  const p = readingParts(metricId, v);
  return p.unit ? `${p.value} ${p.unit}` : p.value;
}
