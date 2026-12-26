import { onPlan, type ActionLog } from './action-log';
import { shift } from './baseline';
import { hm, type Briefing, type DayStatus } from './status';

/**
 * The payoff card (Phase 6, build D, 1.10.0-alpha.39; board 109): a day or three after a Recover morning on which you
 * did the day's actions, what you did, what moved and how often that has happened before. "Came before, not proof":
 * it names what changed beyond your usual range and says so plainly when nothing did.
 */

/** The setting that turns proof cards off (You › Your setup). */
export const PAYOFF_KEY = 'today.payoff';

export interface PayoffDid {
  title: string;
  /** Short weekday names, oldest first ("Thu", "Fri"). */
  days: string[];
}

export interface Payoff {
  /** The Recover morning it follows. */
  from: string;
  status: DayStatus;
  headline: string;
  moved: boolean;
  did: PayoffDid[];
  sleep?: string;
  /** 7-day HRV over the last 10 mornings, with your range, for the chart. */
  series?: { date: string; v: number }[];
  range?: { lo: number; hi: number };
  /** Recovery blocks with actions done, and how many were followed within 3 days by a morning that was not Recover. */
  blocks: number;
  back: number;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const wd = (d: string) => WD[new Date(`${d}T12:00:00Z`).getUTCDay()]!;
const wdLong = (d: string) => LONG[new Date(`${d}T12:00:00Z`).getUTCDay()]!;

const BACK: Record<DayStatus, string> = { steady: 'Back to Steady.', primed: 'Primed today.', recover: 'Still Recover.' };

/** What moved between the Recover morning and this one: only changes that cross your usual range. */
export function movedLines(then: Briefing, now: Briefing): string[] {
  const out: string[] = [];
  if (then.hrv.worse && !now.hrv.worse && now.hrv.range && now.hrv.v7 !== undefined) out.push(`Your 7-day HRV is inside your range again: ${Math.round(now.hrv.v7)} ms.`);
  if (then.pulse.worse && !now.pulse.worse && now.pulse.range && now.pulse.v7 !== undefined) out.push(`Your resting pulse is back inside your range: ${Math.round(now.pulse.v7)}.`);
  if (then.checkin.worse && !now.checkin.worse && now.checkin.today !== undefined) {
    const e = now.checkin.items.find((x) => x.id === 'energy');
    const s = now.checkin.items.find((x) => x.id === 'soreness');
    const parts = [...(e ? [`Energy ${e.v}`] : []), ...(s ? [`soreness ${s.v}`] : [])];
    out.push(parts.length ? `${parts.join(' and ')}: your usual again.` : 'Your check-in is back to your usual.');
  }
  return out;
}

/** Runs of Recover mornings with an action done, oldest first, before `before`. */
export function blocksOf(log: ActionLog, before: string): { first: string; last: string; days: number }[] {
  const days = Object.keys(log).filter((d) => d < before).sort();
  const out: { first: string; last: string; days: number }[] = [];
  let run: string[] = [];
  const close = () => {
    if (run.length && run.some((d) => onPlan(log[d]))) out.push({ first: run[0]!, last: run[run.length - 1]!, days: run.length });
    run = [];
  };
  for (const d of days) {
    if (log[d]!.status !== 'recover') { close(); continue; }
    if (run.length && shift(run[run.length - 1]!, 1) !== d) close();
    run.push(d);
  }
  close();
  return out;
}

/** Whether a morning that was not Recover came within 3 days after `last`. */
export const backAfter = (log: ActionLog, last: string, limit: string) => [1, 2, 3].some((k) => {
  const d = shift(last, k);
  return d < limit && !!log[d]?.status && log[d]!.status !== 'recover';
});

/**
 * The payoff for this morning, or null: today has a status that is not Recover, and one of the last 3 mornings was
 * Recover with at least one action done.
 */
export function payoffOf(log: ActionLog, now: Briefing, then: (day: string) => Briefing, sleep: ReadonlyMap<string, number>): Payoff | null {
  const today = now.day;
  if (!now.status || now.status === 'recover') return null;
  const from = [1, 2, 3].map((k) => shift(today, -k)).find((d) => log[d]?.status === 'recover' && onPlan(log[d]));
  if (!from) return null;
  const b0 = then(from);
  const lines = movedLines(b0, now);
  const did = new Map<string, string[]>();
  for (let d = from; d < today; d = shift(d, 1)) {
    const e = log[d];
    if (!e) continue;
    for (const id of e.done) {
      const t = e.acts.find((a) => a.id === id)?.title;
      if (t) did.set(t, [...(did.get(t) ?? []), wd(d)]);
    }
  }
  const nights = [1, 2].map((k) => shift(from, k)).filter((d) => d <= today && sleep.has(d));
  const sleepText = nights.length
    ? `You slept ${nights.map((d, i) => `${hm(sleep.get(d)!)} on ${i === 0 ? `${wdLong(shift(d, -1))} night` : wdLong(shift(d, -1))}`).join(' and ')}.`
    : undefined;
  const prior = blocksOf(log, from);
  const priorBack = prior.filter((x) => backAfter(log, x.last, from)).length;
  const series = now.hrv.trend.slice(-10);
  return {
    from,
    status: now.status,
    headline: `${BACK[now.status]} ${lines[0] ?? 'No clear change in your numbers yet; one night is noisy.'}`,
    moved: lines.length > 0,
    did: [...did.entries()].map(([title, days]) => ({ title, days })),
    ...(sleepText ? { sleep: sleepText } : {}),
    ...(now.watch && series.length >= 3 ? { series } : {}),
    ...(now.hrv.range ? { range: { lo: now.hrv.range.lo, hi: now.hrv.range.hi } } : {}),
    blocks: prior.length + 1,
    back: priorBack + 1
  };
}

