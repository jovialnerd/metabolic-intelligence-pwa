import { signal } from '@preact/signals';
import type { Guard } from './status';

/**
 * The guardrail budget (Phase 6, build C, 1.10.0-alpha.38; board 112): at most one guardrail a morning; a repeat waits
 * 72 hours unless it gets worse; passed over twice ("Not today"), it steps back until it gets worse. Feeling unwell
 * always shows: it is this morning's own report. Staff cards and red flags are not guardrails and always show.
 * The flag budget is a design hypothesis: no study says how many flags a week athletes accept (Ancker 2017 found each
 * extra alert lowered acceptance).
 */

export const GUARD_LOG_KEY = 'today.guards';
export const GUARD_DAY_KEY = 'today.guard';
export const REPEAT_DAYS = 3;
export const STEP_BACK_AFTER = 2;

export interface GuardMemo {
  /** The last morning it showed. */
  shown: string;
  /** Its value then. */
  value: number;
  /** Times "Not today" was tapped since it last got worse. */
  passed: number;
  /** The morning "Not today" was last tapped (one tap a morning counts). */
  passedOn?: string;
}
export type GuardLog = Record<string, GuardMemo>;

/** Today's pick, remembered for the day so the card does not change under you. */
export interface GuardDay {
  day: string;
  id: string | null;
}

/** This morning's guardrail as Three for Today shows it, for Today's Priorities (board 155: it shows first). */
export const guardShown = signal<GuardDay | null>(null);

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const worse = (g: Guard, m: GuardMemo) => g.value > m.value * 1.001 + 1e-9;

/** The one guardrail to show this morning, or null. */
export function pickGuard(active: readonly Guard[], log: GuardLog, today: string, todays?: GuardDay | null): Guard | null {
  if (todays?.day === today) {
    const kept = active.find((g) => g.id === todays.id);
    if (kept) return kept;
  }
  const unwell = active.find((g) => g.id === 'unwell');
  if (unwell) return unwell;
  for (const g of active) {
    const m = log[g.id];
    if (!m) return g;
    if (m.passed >= STEP_BACK_AFTER && !worse(g, m)) continue;
    if (daysBetween(m.shown, today) < REPEAT_DAYS && m.shown !== today && !worse(g, m)) continue;
    return g;
  }
  return null;
}

/** The log after a guardrail shows today (a worse value resets the passes). */
export function noteShown(log: GuardLog, g: Guard, today: string): GuardLog {
  const m = log[g.id];
  return { ...log, [g.id]: { shown: today, value: g.value, passed: m && !worse(g, m) ? m.passed : 0 } };
}

/** The log after "Not today": one tap a morning counts. */
export function notePassed(log: GuardLog, g: Guard, today: string): GuardLog {
  const m = log[g.id] ?? { shown: today, value: g.value, passed: 0 };
  if (m.passedOn === today) return log;
  return { ...log, [g.id]: { ...m, passed: m.passed + 1, passedOn: today } };
}

/** Whether "Not today" was tapped this morning. */
export const passedToday = (log: GuardLog, id: string, today: string) => log[id]?.passedOn === today;

/** Whether "Not today" has made it step back. */
export const steppedBack = (log: GuardLog, id: string) => (log[id]?.passed ?? 0) >= STEP_BACK_AFTER;
