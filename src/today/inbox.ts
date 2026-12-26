import type { Alert, AlertId } from './alerts';

/**
 * Inbox (navigation build 4, 1.10.0-alpha.44; design board 100): warnings and reminders only, grouped by time scale.
 * Warnings (a value to talk to someone about, a nutrient over its upper limit) always light the bell. Reminders light
 * it for at most two a day, and not during quiet hours; the ones held back still wait in Inbox, so nothing is lost.
 */

export type InboxGroup = 'warn' | 'today' | 'week' | 'long';

export const GROUP_OF: Record<AlertId, InboxGroup> = {
  health: 'warn',
  limits: 'warn',
  update: 'today',
  review: 'week',
  playbook: 'week',
  inputs: 'week',
  backup: 'long',
  persist: 'long',
  pack: 'long'
};

export const GROUP_TITLE: Record<InboxGroup, string> = { warn: 'Warnings', today: 'Today', week: 'This Week', long: 'Long Term' };
export const GROUP_ORDER: readonly InboxGroup[] = ['warn', 'today', 'week', 'long'];

export const REMINDERS_A_DAY = 2;

export interface Quiet {
  on: boolean;
  /** "22:00" */
  from: string;
  to: string;
}

export const QUIET_DEFAULT: Quiet = { on: true, from: '22:00', to: '07:00' };

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Whether a moment falls in the quiet hours; they may run past midnight (22:00–07:00). */
export function inQuiet(q: Quiet, now: Date): boolean {
  if (!q.on) return false;
  const m = now.getHours() * 60 + now.getMinutes();
  const a = minutes(q.from);
  const b = minutes(q.to);
  if (a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
}

export interface Bell {
  /** What lights the bell now: every warning, then today's reminders. */
  lit: Alert[];
  /** Reminders that wait: over today's two, or in quiet hours. */
  held: Alert[];
  /** The reminders that have lit the bell today, to keep for the rest of the day. */
  litToday: string[];
  quiet: boolean;
}

/**
 * Which alerts light the bell. A reminder that lit it earlier today stays lit while it applies; a new one lights it
 * only while fewer than two have today; in quiet hours none does.
 */
export function bellOf(alerts: readonly Alert[], q: Quiet, now: Date, litToday: readonly string[]): Bell {
  const isQuietNow = inQuiet(q, now);
  const warn = alerts.filter((a) => GROUP_OF[a.id] === 'warn');
  const reminders = alerts.filter((a) => GROUP_OF[a.id] !== 'warn');
  const ids = [...litToday];
  const lit: Alert[] = [];
  const held: Alert[] = [];
  for (const r of reminders) {
    if (isQuietNow) held.push(r);
    else if (ids.includes(r.id)) lit.push(r);
    else if (ids.length < REMINDERS_A_DAY) {
      ids.push(r.id);
      lit.push(r);
    } else held.push(r);
  }
  return { lit: [...warn, ...lit], held, litToday: ids, quiet: isQuietNow };
}
