import type { PersonalDB } from '../data/db';
import { metric } from '../metrics/registry';
import { MORNING_FIELDS, RECHARGE_LEVELS } from './morning';
import { liveRows } from './pipeline';

export interface MorningValues {
  /** metric id → current value (canonical unit) for that morning. */
  values: Record<string, number>;
  note?: string;
  /** True when anything was stored for that morning (typed, CSV or a Polar export). */
  exists: boolean;
}

/** What is stored for one morning: the morning fields from their own source, and the latest note. */
export async function loadMorning(db: PersonalDB, date: string): Promise<MorningValues> {
  const values: Record<string, number> = {};
  for (const f of MORNING_FIELDS) {
    const rows = liveRows(await db.markerLogs.where('[metric+date]').equals([f.metric, date]).toArray()).filter((r) => r.source === f.source);
    const latest = rows.sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
    if (latest) values[f.metric] = latest.value;
  }
  const checkIns = liveRows(await db.checkIns.where('date').equals(date).toArray()).sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
  const note = checkIns[0]?.note;
  return { values, ...(note ? { note } : {}), exists: Object.keys(values).length > 0 || checkIns.length > 0 };
}

/** Sleep seconds as hours and whole minutes. */
export function hoursMinutes(seconds: number): { h: number; m: number } {
  const total = Math.round(seconds / 60);
  return { h: Math.floor(total / 60), m: total % 60 };
}

/** A morning value as the Polar app shows it. */
export function formatMorning(metricId: string, v: number): string {
  if (metricId === 'sleep_duration') {
    const { h, m } = hoursMinutes(v);
    return `${h} h ${m} min`;
  }
  if (metricId === 'nightly_recharge_status') return RECHARGE_LEVELS[Math.round(v) - 1] ?? String(v);
  if (['readiness', 'soreness', 'joints', 'energy'].includes(metricId)) return `${v} of 5`;
  if (metricId === 'ans_charge') return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
  const m = metric(metricId);
  const step = m.step ?? 10 ** -m.decimals;
  const shown = Math.round(v / step) * step;
  return `${Number(shown.toFixed(m.decimals))} ${m.unit}`;
}
