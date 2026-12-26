import { signal } from '@preact/signals';
import type { Quiet } from '../today/inbox';
import { QUIET_DEFAULT } from '../today/inbox';

/**
 * Calm mode and Inbox quiet hours (navigation build 4, 1.10.0-alpha.44; boards 99 and 100): how this device shows the
 * app, kept in this browser only, like Light or Dark, so Today draws the right cards with the first frame. Neither is
 * health data, and neither changes what is stored or worked out.
 */

const CALM_KEY = `mi-${import.meta.env.MODE}-calm`;
const QUIET_KEY = `mi-${import.meta.env.MODE}-quiet`;

function read<T>(key: string, fallback: T, ok: (v: unknown) => v is T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const v: unknown = JSON.parse(raw);
    return ok(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* not kept: this visit still follows the choice */
  }
}

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isQuiet = (v: unknown): v is Quiet => {
  const q = v as Quiet;
  return !!q && typeof q === 'object' && isBool(q.on) && TIME.test(q.from) && TIME.test(q.to);
};

/** Calm mode: daily scores hidden, the four weeks shown instead. Off unless you turn it on. */
export const calm = signal<boolean>(read(CALM_KEY, false, isBool));

export function setCalm(on: boolean): void {
  write(CALM_KEY, on);
  calm.value = on;
}

/** Quiet hours for the bell: reminders wait, warnings never do. On from 22:00 to 07:00 unless changed. */
export const quiet = signal<Quiet>(read(QUIET_KEY, QUIET_DEFAULT, isQuiet));

export function setQuiet(q: Quiet): void {
  write(QUIET_KEY, q);
  quiet.value = q;
}

/** The reminders that have lit the bell today, so at most two do (see src/today/inbox.ts). */
const LIT_KEY = `mi-${import.meta.env.MODE}-bell-lit`;

export function readLit(day: string): string[] {
  const v = read<{ day: string; ids: string[] } | null>(LIT_KEY, null, (x): x is { day: string; ids: string[] } => !!x && typeof x === 'object' && Array.isArray((x as { ids: unknown }).ids));
  return v && v.day === day ? v.ids : [];
}

export function writeLit(day: string, ids: string[]): void {
  write(LIT_KEY, { day, ids });
}
