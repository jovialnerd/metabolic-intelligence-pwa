import { signal } from '@preact/signals';
import { getSetting, setSetting, touch } from '../data/settings';
import { daysOnPlan, type ActionLog } from './action-log';
import { displayName } from './greeting';
import type { DayType } from '../train/plan';

/**
 * The morning card (Opening Today, Option A, boards 157 and 158; 1.10.0-alpha.64). Nova, 23 December: show last
 * night's numbers before the check-in, the week only (days on plan, no streak), and the first name in the greeting.
 * What the card shows is the person's choice in Edit Today.
 */
export interface MorningPrefs {
  /** The day type and the planned session. */
  session: boolean;
  /** Last night's numbers. */
  numbers: boolean;
  /** Days on plan this week. */
  week: boolean;
  /** The next thing on the day's clock. */
  next: boolean;
  /** The first name in the greeting, when Profile has one. */
  name: boolean;
}

export const MORNING_KEY = 'today.morning';
export const MORNING_DEFAULT: MorningPrefs = { session: true, numbers: true, week: true, next: true, name: true };

export const cleanMorning = (v: unknown): MorningPrefs => {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof MorningPrefs, unknown>>;
  const b = (k: keyof MorningPrefs) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : MORNING_DEFAULT[k]);
  return { session: b('session'), numbers: b('numbers'), week: b('week'), next: b('next'), name: b('name') };
};

/** "Good morning, Nova · 07:30". */
export function morningEyebrow(now: Date, name: string | null | undefined, useName: boolean): string {
  const h = now.getHours();
  const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const n = useName ? displayName(name) : null;
  return `${part}${n ? `, ${n}` : ''} · ${String(h).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** "Training day: 60 min at 17:30", "Match day: first serve 10:00", "Rest day"; null with no usual week. */
export function dayLine(type: DayType | null, session?: { time: string; min: number }, firstServe?: string, sport?: string | null): string | null {
  if (type === 'match') return firstServe ? `Match day: first serve ${firstServe}` : 'Match day';
  if (type === 'training') return session ? `Training day: ${sport ? `${sport}, ` : ''}${session.min} min at ${session.time}` : 'Training day';
  if (type === 'rest') return 'Rest day';
  return null;
}

const shift = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Monday of the week that holds `day`. */
export function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  return shift(day, -((d.getUTCDay() + 6) % 7));
}

/**
 * "4 of 5 days on plan this week": the days before today, from Monday (today is still going). A count, never a
 * streak to lose. Null on a Monday, when no day has passed yet.
 */
export function weekLine(log: ActionLog, today: string, youth = false): string | null {
  const mon = mondayOf(today);
  if (mon === today) return null;
  const yesterday = shift(today, -1);
  const passed = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${mon}T12:00:00Z`)) / 86_400_000);
  const n = daysOnPlan(log, mon, yesterday, youth);
  return `${n} of ${passed} day${passed === 1 ? '' : 's'} on plan this week`;
}

// ---------------------------------------------------------------- the person's choice, kept in the settings table

export const morningPrefs = signal<MorningPrefs>(MORNING_DEFAULT);
export async function loadMorningPrefs(): Promise<MorningPrefs> {
  const v = cleanMorning(await getSetting<unknown>(MORNING_KEY, null));
  morningPrefs.value = v;
  return v;
}
export async function saveMorningPrefs(v: MorningPrefs): Promise<void> {
  await setSetting(MORNING_KEY, v);
  morningPrefs.value = v;
  touch();
}
