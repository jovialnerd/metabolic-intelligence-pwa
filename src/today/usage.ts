import type { MarkerLog } from '../data/db';
import type { ActionLog } from './action-log';
import { shift } from './baseline';

/**
 * How the briefing is being used (Phase 6, build D, 1.10.0-alpha.39; the design's "Measure"): check-ins on day 7 and
 * day 30, actions done, "not today" and passed-over guardrails. Counted on this phone from your own data and shown only
 * to you; the app sends nothing anywhere.
 */
export interface Usage {
  first: string | null;
  day7: 'yes' | 'no' | 'not yet';
  day30: 'yes' | 'no' | 'not yet';
  checkInDays: number;
  shown: number;
  done: number;
  not: number;
  guards: number;
  passed: number;
}

const FEEL = new Set(['energy', 'soreness', 'joints', 'stress']);

export function usageOf(rows: readonly MarkerLog[], log: ActionLog, today: string): Usage {
  const days = new Set(rows.filter((r) => FEEL.has(r.metric) && r.source === 'self').map((r) => r.date.slice(0, 10)));
  const sorted = [...days].sort();
  const first = sorted[0] ?? null;
  const on = (k: number): Usage['day7'] => {
    if (!first) return 'not yet';
    const d = shift(first, k - 1);
    return d > today ? 'not yet' : days.has(d) ? 'yes' : 'no';
  };
  const es = Object.values(log);
  return {
    first,
    day7: on(7),
    day30: on(30),
    checkInDays: days.size,
    shown: es.reduce((a, e) => a + e.acts.length, 0),
    done: es.reduce((a, e) => a + e.done.length, 0),
    not: es.reduce((a, e) => a + e.not.length, 0),
    guards: es.filter((e) => e.guard).length,
    passed: es.filter((e) => e.guard && e.guardPassed).length
  };
}

export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');

/**
 * How the app is used (navigation build 4, 1.10.0-alpha.44; the design's "Measure against today's build"): time to a
 * first check-in, taps to log a lab panel, Map opens each week, and whether the app was opened on day 7 and day 30.
 * Kept by src/app/usage-log.ts on this phone only.
 */
export interface AppLog {
  /** Local date and time, "2026-12-19T08:41". */
  firstOpen: string | null;
  openDays: string[];
  /** Map opens by the Monday of their week. */
  mapWeeks: Record<string, number>;
  /** Taps from opening a lab panel's form to saving it, the last 10 panels. */
  labTaps: number[];
}

export const APP_LOG_EMPTY: AppLog = { firstOpen: null, openDays: [], mapWeeks: {}, labTaps: [] };

export interface AppUsage {
  firstOpen: string | null;
  /** "Same day", "3 days", "None yet", "Before this was counted". */
  toCheckIn: string;
  open7: 'yes' | 'no' | 'not yet';
  open30: 'yes' | 'no' | 'not yet';
  mapThisWeek: number;
  mapLastWeek: number;
  labTaps: number | null;
  labTapsMedian: number | null;
  panels: number;
}

const monday = (d: string) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export function appUsageOf(l: AppLog, firstCheckIn: string | null, today: string): AppUsage {
  const first = l.firstOpen?.slice(0, 10) ?? null;
  const toCheckIn = !first ? 'Not counted yet' : !firstCheckIn ? 'None yet' : firstCheckIn < first ? 'Before this was counted' : ((n) => (n === 0 ? 'Same day' : `${n} day${n === 1 ? '' : 's'}`))(days(first, firstCheckIn));
  const opened = (k: number): AppUsage['open7'] => {
    if (!first) return 'not yet';
    const d = shift(first, k - 1);
    return d > today ? 'not yet' : l.openDays.includes(d) ? 'yes' : 'no';
  };
  const mon = monday(today);
  const sorted = [...l.labTaps].sort((a, b) => a - b);
  return {
    firstOpen: l.firstOpen,
    toCheckIn,
    open7: opened(7),
    open30: opened(30),
    mapThisWeek: l.mapWeeks[mon] ?? 0,
    mapLastWeek: l.mapWeeks[shift(mon, -7)] ?? 0,
    labTaps: l.labTaps.at(-1) ?? null,
    labTapsMedian: sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)]! : null,
    panels: l.labTaps.length
  };
}
