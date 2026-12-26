import { shift } from './baseline';
import type { DayStatus } from './status';

/**
 * What each morning's Three for Today was, and what you did with it (Phase 6, build D, 1.10.0-alpha.39). Written by
 * Today as you tap; read by the payoff card, Week, Month, a shared summary and the usage counts. It stays on this phone
 * and goes into a backup with the other settings.
 */

export const ACTION_LOG_KEY = 'today.actions.log';
/** Days kept: Month needs 28, the payoff's "how often before" a few months more. */
export const KEEP_DAYS = 180;
/** Days on plan a week for "Goal reached": the design's default, staff can change it. */
export const WEEK_GOAL = 5;

export interface LoggedAction {
  id: string;
  tag: string;
  title: string;
}

export interface ActionDayLog {
  day: string;
  status: DayStatus | null;
  acts: LoggedAction[];
  done: string[];
  not: string[];
  /** The guardrail shown that morning, if any, and whether "Not today" was tapped on it. */
  guard: string | null;
  guardPassed?: boolean;
  /** A missed day made up later in its week (its 10-minute walk): the day it was made up. */
  repaired?: string;
}

export type ActionLog = Record<string, ActionDayLog>;

/** The log with one morning written; a repair already made is kept, and days past KEEP_DAYS go. */
export function recordDay(log: ActionLog, entry: ActionDayLog, today: string): ActionLog {
  const old = log[entry.day];
  const next: ActionLog = {};
  const from = shift(today, -KEEP_DAYS);
  for (const [d, e] of Object.entries(log)) if (d >= from) next[d] = e;
  next[entry.day] = { ...entry, ...(old?.repaired && !entry.repaired ? { repaired: old.repaired } : {}) };
  return next;
}

/** Under 18 the week counts training and sleep only: no food or supplement streaks (board 115). */
const YOUTH_FAMILIES = new Set(['train', 'rest', 'sleep']);

/** A day counts as on plan when one of its actions was done, or it was made up later in its week. */
export const onPlan = (e: ActionDayLog | undefined, youth = false): boolean =>
  !!e && ((youth ? e.done.some((id) => YOUTH_FAMILIES.has(familyOf(id) ?? '')) : e.done.length > 0) || !!e.repaired);

export type MarkKind = 'primed' | 'on' | 'recover' | 'fix' | 'missed' | 'today' | 'none' | 'ahead';

export interface WeekMark {
  day: string;
  kind: MarkKind;
}

/**
 * The day that can still count: the latest missed day of this week before today that had actions, while no other day
 * this week has been made up (one a week, a design default).
 */
export function repairable(log: ActionLog, mon: string, today: string, youth = false): string | null {
  const days = Array.from({ length: 7 }, (_, i) => shift(mon, i)).filter((d) => d <= today);
  if (days.some((d) => log[d]?.repaired)) return null;
  const missed = days.filter((d) => d < today && log[d] && log[d]!.acts.length > 0 && !onPlan(log[d], youth));
  return missed[missed.length - 1] ?? null;
}

/** Monday to Sunday: on plan (Primed and recovery days marked), the day that can still count, missed, today, ahead. */
export function weekMarks(log: ActionLog, mon: string, today: string, youth = false): { marks: WeekMark[]; onPlan: number; fix: string | null } {
  const fix = repairable(log, mon, today, youth);
  let n = 0;
  const marks = Array.from({ length: 7 }, (_, i): WeekMark => {
    const day = shift(mon, i);
    const e = log[day];
    if (day > today) return { day, kind: 'ahead' };
    if (onPlan(e, youth)) {
      n++;
      return { day, kind: e!.status === 'primed' ? 'primed' : e!.status === 'recover' ? 'recover' : 'on' };
    }
    if (day === today) return { day, kind: 'today' };
    if (day === fix) return { day, kind: 'fix' };
    return { day, kind: e && e.acts.length ? 'missed' : 'none' };
  });
  return { marks, onPlan: n, fix };
}

/** Days on plan in the 7 days from `mon` (up to `upTo`, when given). */
export const daysOnPlan = (log: ActionLog, mon: string, upTo?: string, youth = false): number => Array.from({ length: 7 }, (_, i) => shift(mon, i)).filter((d) => (!upTo || d <= upTo) && onPlan(log[d], youth)).length;

/** Weeks in a row at the goal or more, counting this week once it gets there. */
export function weeksInARow(log: ActionLog, mon: string, youth = false): number {
  let n = daysOnPlan(log, mon, undefined, youth) >= WEEK_GOAL ? 1 : 0;
  for (let w = shift(mon, -7); daysOnPlan(log, w, undefined, youth) >= WEEK_GOAL; w = shift(w, -7)) n++;
  return n;
}

/** Action families, for counts across days ("Protein ×4 on 5 of 7 days"). */
export type Family = 'train' | 'rest' | 'protein' | 'carbs' | 'iron' | 'sleep' | 'test' | 'stack';

export function familyOf(id: string): Family | null {
  if (id === 'train-rest' || id === 'train-restday') return 'rest';
  if (id.startsWith('train-')) return 'train';
  if (id === 'fuel-protein') return 'protein';
  if (id === 'fuel-pre' || id === 'fuel-hard' || id === 'fuel-match') return 'carbs';
  if (id === 'fuel-iron') return 'iron';
  if (id === 'sleep') return 'sleep';
  if (id === 'test') return 'test';
  if (id.startsWith('stack-')) return 'stack';
  return null;
}

export const FAMILY_LABEL: Record<Family, string> = {
  train: 'Session as briefed',
  rest: 'Rest or easy',
  protein: 'Protein ×4',
  carbs: 'Carbohydrate timed',
  iron: 'Iron-rich meals',
  sleep: 'Lights out',
  test: 'Quick test',
  stack: 'Stack as timed'
};

/** Days in [from, to] when an action of the family was done. */
export function familyDays(log: ActionLog, from: string, to: string, fam: Family): number {
  return Object.values(log).filter((e) => e.day >= from && e.day <= to && e.done.some((id) => familyOf(id) === fam)).length;
}

/** Days in [from, to] when an action of the family was shown. */
export function familyShown(log: ActionLog, from: string, to: string, fam: Family): number {
  return Object.values(log).filter((e) => e.day >= from && e.day <= to && e.acts.some((a) => familyOf(a.id) === fam)).length;
}

/** The families shown in [from, to], most shown first. */
export function familiesIn(log: ActionLog, from: string, to: string): Family[] {
  const n = new Map<Family, number>();
  for (const e of Object.values(log)) {
    if (e.day < from || e.day > to) continue;
    for (const a of e.acts) {
      const f = familyOf(a.id);
      if (f) n.set(f, (n.get(f) ?? 0) + 1);
    }
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([f]) => f);
}

/** One week of the four-week view (navigation build 4, 1.10.0-alpha.44): consistency, not streaks. */
export interface WeekCount {
  mon: string;
  /** Days on plan, and the days of that week so far (7 for a past week). */
  days: number;
  of: number;
  mornings: number;
  workouts: number;
}

/**
 * The last four weeks, this one first (board 101, and Calm mode on Today): days on plan, mornings checked in and
 * workouts logged in each. Counts out of the week, never a run of weeks in a row.
 */
export function fourWeeks(log: ActionLog, checkInDays: ReadonlySet<string>, workoutDays: readonly string[], today: string, youth = false): WeekCount[] {
  const monday = (d: string) => { const x = new Date(`${d.slice(0, 10)}T00:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const mon0 = monday(today);
  return [0, 1, 2, 3].map((k) => {
    const mon = shift(mon0, -7 * k);
    const week = Array.from({ length: 7 }, (_, i) => shift(mon, i)).filter((d) => d <= today);
    return {
      mon,
      days: daysOnPlan(log, mon, today, youth),
      of: week.length,
      mornings: week.filter((d) => checkInDays.has(d)).length,
      workouts: workoutDays.filter((d) => d.slice(0, 10) >= mon && d.slice(0, 10) <= week[week.length - 1]!).length
    };
  });
}
