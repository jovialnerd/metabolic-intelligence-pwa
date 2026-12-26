import type { MarkerLog } from '../data/db';
import { formatDay } from '../markers/dates';
import { METRICS } from '../metrics/registry';
import { daysOnPlan, familiesIn, familyDays, familyShown, type ActionLog, type Family } from './action-log';
import { shift } from './baseline';
import { hm, type Briefing } from './status';

/**
 * Today › Month (Phase 6, build D, 1.10.0-alpha.39; board 111): four weeks of actions next to what moved, and lab
 * values against the lab's own printed range. "After, not proof". Below or above the range: "a professional may help",
 * with the share button. The app shows the lab's range and never starts a supplement from a value.
 */

export interface MonthWeek {
  mon: string;
  plan: number;
  fams: Partial<Record<Family, number>>;
}

export interface MonthStory {
  label: string;
  headline: string;
  pills: string[];
  weeks: MonthWeek[];
  /** The two action families shown most, for the week-by-week bars. */
  fams: Family[];
}

const short = (d: string) => formatDay(d).split(' ').slice(0, 2).join(' ');

const ACTION_PHRASE: Partial<Record<Family | 'plan', (a: number, b: number) => string>> = {
  plan: (a, b) => `Days on plan went from ${a} to ${b} a week`,
  sleep: (a, b) => `Lights out on time went from ${a} to ${b} nights a week`,
  protein: (a, b) => `Protein at four meals went from ${a} to ${b} days a week`,
  carbs: (a, b) => `Carbohydrate timed went from ${a} to ${b} days a week`,
  iron: (a, b) => `Iron-rich meals went from ${a} to ${b} days a week`,
  rest: (a, b) => `Rest or easy as briefed went from ${a} to ${b} days a week`,
  train: (a, b) => `The session as briefed went from ${a} to ${b} days a week`
};

/**
 * The four weeks to this one's Sunday, and the line on top: the action that grew most (by 2 days or more), and a
 * signal that moved by more than your normal spread (7-day HRV by more than 1 SD of your range, else mornings with
 * energy 4 or 5).
 */
export function monthStory(log: ActionLog, mon: string, today: string, briefs: { first: Briefing; now: Briefing }, energyDays: ReadonlyMap<string, number>, sleep: ReadonlyMap<string, number>, youth = false): MonthStory {
  const mons = [-21, -14, -7, 0].map((k) => shift(mon, k));
  const from = mons[0]!;
  const fams = familiesIn(log, from, shift(mon, 6)).filter((f) => f !== 'test' && f !== 'stack' && (!youth || f === 'train' || f === 'rest' || f === 'sleep')).slice(0, 2);
  const weeks: MonthWeek[] = mons.map((m) => {
    const end = shift(m, 6) < today ? shift(m, 6) : today;
    return { mon: m, plan: daysOnPlan(log, m, end, youth), fams: Object.fromEntries(fams.map((f) => [f, familyDays(log, m, end, f)])) };
  });
  const first = weeks[0]!, last = weeks[3]!;
  const logged = Object.keys(log).some((d) => d >= from && d <= today);
  let action: string | null = null;
  let grow = 1;
  // A named action wins a tie with days on plan: it says what changed.
  for (const f of [...fams, 'plan' as const]) {
    const a = f === 'plan' ? first.plan : first.fams[f] ?? 0;
    const b = f === 'plan' ? last.plan : last.fams[f] ?? 0;
    const phrase = ACTION_PHRASE[f];
    if (phrase && b - a > grow) { grow = b - a; action = phrase(a, b); }
  }
  let signal: string | null = null;
  const h0 = briefs.first.hrv, h1 = briefs.now.hrv;
  if (h0.v7 !== undefined && h1.v7 !== undefined && h1.range) {
    const sd = (h1.range.hi - h1.range.lo); // the range is mean ± 0.5 SD, so its width is 1 SD
    if (Math.abs(h1.v7 - h0.v7) > sd) signal = `your 7-day HRV went from ${Math.round(h0.v7)} to ${Math.round(h1.v7)} ms`;
  }
  if (!signal) {
    const good = (m: string) => [...energyDays].filter(([d, v]) => d >= m && d <= shift(m, 6) && d <= today && v >= 4).length;
    const a = good(first.mon), b = good(last.mon);
    if (Math.abs(b - a) >= 2) signal = `mornings with energy 4 or 5 went from ${a} to ${b} a week`;
  }
  const headline = action && signal
    ? `${action}, and ${signal}.`
    : action
      ? `${action}. Your numbers stayed inside your usual spread.`
      : signal
        ? `${signal[0]!.toUpperCase()}${signal.slice(1)}.`
        : logged
          ? 'A steady four weeks: no action or signal moved beyond your usual spread.'
          : 'Four weeks of actions and numbers line up here as you log them.';
  const sleepAvg = (m: string) => {
    const xs = [...sleep].filter(([d]) => d >= m && d <= shift(m, 6) && d <= today).map(([, v]) => v);
    return xs.length >= 3 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const s0 = sleepAvg(first.mon), s1 = sleepAvg(last.mon);
  const checks = [...energyDays.keys()].filter((d) => d >= from && d <= today).length;
  return {
    label: `Four weeks · ${short(from)} to ${short(shift(mon, 6))}`,
    headline,
    pills: ['After, not proof', s0 !== null && s1 !== null ? `Sleep ${hm(s0)} → ${hm(s1)}` : `${checks} mornings of check-ins`],
    weeks,
    fams
  };
}

export interface LabLine {
  metric: string;
  label: string;
  value: string;
  v: number;
  lo?: number;
  hi?: number;
  state: 'inside' | 'below' | 'above' | 'none';
  text: string;
}

/** The latest lab panel (routine labs you entered or imported), each value against the lab's own printed range. */
export function labPanel(rows: readonly MarkerLog[], log: ActionLog, today: string): { date: string; lines: LabLine[] } | null {
  const labs = rows.filter((r) => r.source === 'lab' && r.tier === 'R' && !r.estimate);
  if (!labs.length) return null;
  const date = labs.reduce((m, r) => (r.date.slice(0, 10) > m ? r.date.slice(0, 10) : m), '');
  const latest = new Map<string, MarkerLog>();
  for (const r of labs) if (r.date.slice(0, 10) === date && (!latest.has(r.metric) || (r.id ?? 0) > (latest.get(r.metric)!.id ?? 0))) latest.set(r.metric, r);
  const iron = familyDays(log, shift(today, -27), today, 'iron');
  const ironShown = familyShown(log, shift(today, -27), today, 'iron');
  const lines = [...latest.values()].map((r): LabLine => {
    const m = METRICS[r.metric];
    const label = m?.label ?? r.metric;
    const unit = m?.unit ?? r.unit ?? '';
    const v = m ? Number(r.value.toFixed(m.decimals)) : r.value;
    const lo = r.refLow, hi = r.refHigh;
    const rng = lo !== undefined && hi !== undefined ? `${lo}–${hi}` : lo !== undefined ? `${lo} or more` : hi !== undefined ? `up to ${hi}` : '';
    const state = lo !== undefined && r.value < lo ? 'below' : hi !== undefined && r.value > hi ? 'above' : rng ? 'inside' : 'none';
    const food = r.metric === 'ferritin' && ironShown ? ` Iron-rich meals on ${iron} of 28 days: the food actions continue.` : '';
    const text = state === 'none'
      ? 'The lab printed no range for this one.'
      : state === 'inside'
        ? `Inside the lab’s printed range, ${rng}.${food}`
        : `${state === 'below' ? 'Below' : 'Above'} the lab’s printed range, ${rng}. A professional may help: share it with your staff.`;
    return { metric: r.metric, label, value: `${v} ${unit}`.trim(), v: r.value, ...(lo !== undefined ? { lo } : {}), ...(hi !== undefined ? { hi } : {}), state, text };
  });
  lines.sort((a, b) => Number(b.state === 'below' || b.state === 'above') - Number(a.state === 'below' || a.state === 'above') || a.label.localeCompare(b.label));
  return { date, lines };
}
