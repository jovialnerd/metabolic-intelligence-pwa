import type { CheckIn } from '../data/db';
import { familiesIn, familyDays, onPlan, FAMILY_LABEL, type ActionLog, type Family } from './action-log';
import { shift } from './baseline';
import { hm } from './status';
import { levelText, type WeeklyRecord } from './weekly';

/**
 * Today › Week (Phase 6, build D, 1.10.0-alpha.39; board 110): days on plan out of 7 with recovery days counted and
 * Primed days marked, the Primed days, load and health, one pattern with its count, and one target for next week that
 * steps up from this one. Patterns line up; they don't prove anything, and the card says so.
 */

const LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayName = (d: string) => LONG[new Date(`${d}T12:00:00Z`).getUTCDay()]!;
export const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** "Monday and Saturday", and what the nights before had in common when every one was 7 hours or more. */
export function primedLine(days: string[], sleep: ReadonlyMap<string, number>): { names: string; line?: string } {
  const names = joinAnd(days.map(dayName));
  const nights = days.map((d) => sleep.get(d));
  if (days.length < 2 || nights.some((v) => v === undefined)) return { names };
  const min = Math.min(...(nights as number[]));
  if (min < 7 * 3600) return { names };
  const floor = Math.floor(min / 900) * 900;
  return { names, line: `${days.length === 2 ? 'Both' : `All ${days.length}`} followed nights of ${hm(floor)} or more.` };
}

/** This week's load (effort × minutes) against the average of the weeks before it, up to 4, since your first rating. */
export function weekLoad(efforts: readonly { day: string; load?: number }[], mon: string, today: string): { thisWeek: number; lastWeek: number; avg: number | null } {
  const sum = (a: string, b: string) => efforts.reduce((s, e) => (e.day >= a && e.day <= b ? s + (e.load ?? 0) : s), 0);
  const first = efforts.reduce<string | null>((m, e) => (e.load !== undefined && (m === null || e.day < m) ? e.day : m), null);
  const weeks: number[] = [];
  for (let k = 1; k <= 4; k++) {
    const w = shift(mon, -7 * k);
    if (first === null || shift(w, 6) < first) break;
    weeks.push(sum(w, shift(w, 6)));
  }
  return { thisWeek: sum(mon, today), lastWeek: sum(shift(mon, -7), shift(mon, -1)), avg: weeks.length ? Math.round(weeks.reduce((a, b) => a + b, 0) / weeks.length) : null };
}

const KIND: Record<string, string> = { injury: 'problem', illness: 'illness', other: 'problem' };

/** "a minor knee problem, logged", from this week's weekly health check. */
export function weeklyLine(checkIns: readonly CheckIn[], mon: string): string {
  const w = checkIns.filter((c) => c.source === 'weekly' && c.weekly && c.date >= mon && c.date <= shift(mon, 6)).sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
  if (!w?.weekly) return 'Weekly health check: not done yet this week.';
  const r = w.weekly as WeeklyRecord;
  if (r.score === 0) return 'Weekly health check: no problems.';
  const level = levelText(r).toLowerCase();
  const where = r.where?.trim() ? ` ${r.where.trim()}` : '';
  return `Weekly health check: a ${level}${where} ${KIND[r.kind ?? 'other'] ?? 'problem'}, logged.`;
}

/** Guardrails shown on the days of the week. */
export const guardrailsIn = (log: ActionLog, mon: string) => Array.from({ length: 7 }, (_, i) => shift(mon, i)).filter((d) => log[d]?.guard).length;

// One pattern (board 110) comes from the day-pairs engine since 1.10.0-alpha.47: src/today/pairs.ts.

/** A target for next week: one action family, a step up from this week's days. */
export interface Target {
  fam: Family | 'plan';
  n: number;
  /** Days this week. */
  now: number;
}

const TARGET_TEXT: Record<Family | 'plan', (n: number) => string> = {
  plan: (n) => `${n} days on plan`,
  sleep: (n) => `Lights out on time on ${n} nights`,
  protein: (n) => `Protein at four meals on ${n} days`,
  carbs: (n) => `Carbohydrate timed on ${n} days`,
  iron: (n) => `Iron-rich meals on ${n} days`,
  train: (n) => `The session as briefed on ${n} days`,
  rest: (n) => `Rest or easy as briefed on ${n} days`,
  test: (n) => `The quick test on ${n} days`,
  stack: (n) => `Your stack as timed on ${n} days`
};
export const targetText = (t: Pick<Target, 'fam' | 'n'>) => TARGET_TEXT[t.fam](t.n);

/** The targets on offer, the first a habit you did on some days this week but not every day it came up. */
export function targetsFor(log: ActionLog, mon: string, today: string, youth = false): Target[] {
  const sun = shift(mon, 6);
  const end = today < sun ? today : sun;
  // Under 18: training and sleep targets only, no food or supplement streaks (board 115).
  const fams = familiesIn(log, mon, end).filter((f) => f !== 'test' && (!youth || f === 'train' || f === 'rest' || f === 'sleep'));
  const plan = Array.from({ length: 7 }, (_, i) => shift(mon, i)).filter((d) => onPlan(log[d], youth)).length;
  const out: Target[] = fams.map((fam) => {
    const now = familyDays(log, mon, end, fam);
    return { fam, now, n: Math.min(7, now + 1) };
  });
  out.sort((a, b) => Number(b.now > 0 && b.now < 7) - Number(a.now > 0 && a.now < 7));
  out.push({ fam: 'plan', now: plan, n: Math.min(7, plan + 1) });
  return out;
}

/** Days this week the target's action was done (the target set last week for this one). */
export function targetProgress(log: ActionLog, t: Pick<Target, 'fam'>, mon: string, today: string, youth = false): number {
  const sun = shift(mon, 6);
  const end = today < sun ? today : sun;
  if (t.fam === 'plan') return Array.from({ length: 7 }, (_, i) => shift(mon, i)).filter((d) => d <= end && onPlan(log[d], youth)).length;
  return familyDays(log, mon, end, t.fam);
}

export const familyLabel = (f: Family | 'plan') => (f === 'plan' ? 'Days on plan' : FAMILY_LABEL[f]);
