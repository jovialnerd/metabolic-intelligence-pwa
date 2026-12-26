import type { ImportPlan } from './pipeline';
import type { ParsedImport } from './types';

/**
 * What Health Connect's export holds and what of it is new, for its Check step (board 121, 1.10.0-alpha.50).
 * Worked out on the main thread from the parsed file and the plan, so the import worker does not carry it.
 */

export interface Found {
  what: string;
  detail: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;

export function foundIn(p: ParsedImport): Found[] {
  const out: Found[] = [];
  const ws = p.sessions;
  const both = ws.filter((s) => s.kcalTotal !== undefined).length;
  const some = ws.filter((s) => s.kcal !== undefined).length;
  const far = ws.filter((s) => (s.distanceM ?? 0) > 0).length;
  if (ws.length) {
    const hr = ws.filter((s) => s.hrAvg !== undefined).length;
    out.push({ what: 'Workouts', detail: `${ws.length.toLocaleString('en-CA')}${hr ? `, ${hr === ws.length ? '' : `${hr.toLocaleString('en-CA')} `}with heart rate` : ''}` });
  }
  if (far) out.push({ what: 'Distance', detail: `for ${plural(far, 'workout')} of ${ws.length.toLocaleString('en-CA')}` });
  if (some) out.push({ what: 'Calories', detail: both === ws.length ? `for the ${plural(both, 'workout')}, in all and active` : `for ${plural(some, 'workout')} of ${ws.length.toLocaleString('en-CA')}` });
  const nights = p.observations.filter((o) => o.metric === 'sleep_duration').length;
  const staged = p.sleepStages?.length ?? 0;
  if (nights) out.push({ what: 'Sleep', detail: `${plural(nights, 'night')}${staged ? (staged >= nights ? ', with stages' : `, ${staged.toLocaleString('en-CA')} with stages`) : ''}` });
  const scans = p.observations.filter((o) => o.metric === 'weight').length;
  if (scans) out.push({ what: 'Body scans', detail: plural(scans, 'weigh-in') });
  const bp = p.observations.filter((o) => o.metric === 'bp_systolic').length;
  if (bp) out.push({ what: 'Blood pressure', detail: plural(bp, 'reading') });
  return out;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const long = (d: string) => `${DAYS[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

/** "Saturday 19 December", "13 to 19 December", "28 November to 3 December". */
export function span(a: string, b: string): string {
  if (a === b) return long(a);
  const [da, ma] = [Number(a.slice(8, 10)), MONTHS[Number(a.slice(5, 7)) - 1]];
  const [db, mb] = [Number(b.slice(8, 10)), MONTHS[Number(b.slice(5, 7)) - 1]];
  return ma === mb && a.slice(0, 4) === b.slice(0, 4) ? `${da} to ${db} ${mb}` : `${da} ${ma} to ${db} ${mb}`;
}

export interface NewPart {
  /** "2 nights and 3 workouts" */
  words: string;
  /** The days they fall on. */
  when: string | null;
}

/** What this import adds: nights and workouts, and the days they fall on. */
export function newPart(plan: ImportPlan): NewPart | null {
  const nights = plan.add.filter((o) => o.metric === 'sleep_duration');
  const parts = [nights.length ? plural(nights.length, 'night') : '', plan.addSessions.length ? plural(plan.addSessions.length, 'workout') : ''].filter(Boolean);
  if (!parts.length) return null;
  const words = parts.join(' and ');
  const dates = [...nights.map((o) => o.date.slice(0, 10)), ...plan.addSessions.map((s) => s.start.slice(0, 10))].sort();
  return { words, when: dates.length ? span(dates[0]!, dates.at(-1)!) : null };
}
