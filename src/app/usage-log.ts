import { getSetting, setSetting } from '../data/settings';
import type { AppLog } from '../today/usage';
import { APP_LOG_EMPTY } from '../today/usage';

/**
 * What navigation build 4 measures (1.10.0-alpha.44; the design page's "Measure against today's build"): when the app
 * was first opened, the days it was opened, how often Map was opened each week, and how many taps a lab panel took.
 * Counted on this phone, kept with the other settings, shown only in Data & backup. Nothing is sent anywhere.
 */
export const APP_LOG_KEY = 'usage.app';

let queue: Promise<void> = Promise.resolve();

/** One change at a time, so two quick updates never overwrite each other. */
function update(f: (l: AppLog) => AppLog): Promise<void> {
  queue = queue.then(async () => {
    const l = await getSetting<AppLog>(APP_LOG_KEY, APP_LOG_EMPTY);
    await setSetting(APP_LOG_KEY, f({ ...APP_LOG_EMPTY, ...l }));
  }).catch(() => undefined);
  return queue;
}

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The app was opened: the first time is kept, and the day joins the days it was opened (the last 400). */
export function recordOpen(now = new Date()): Promise<void> {
  const day = localDay(now);
  return update((l) => ({
    ...l,
    firstOpen: l.firstOpen ?? `${day}T${pad(now.getHours())}:${pad(now.getMinutes())}`,
    openDays: l.openDays.includes(day) ? l.openDays : [...l.openDays, day].sort().slice(-400)
  }));
}

/** Map was opened: counted by the week it falls in (the last 12 weeks kept). */
export function recordMapOpen(now = new Date()): Promise<void> {
  const mon = mondayOf(localDay(now));
  return update((l) => {
    const weeks = { ...l.mapWeeks, [mon]: (l.mapWeeks[mon] ?? 0) + 1 };
    const keep = Object.keys(weeks).sort().slice(-12);
    return { ...l, mapWeeks: Object.fromEntries(keep.map((k) => [k, weeks[k]!])) };
  });
}

let taps: number | null = null;
const onTap = () => { if (taps !== null) taps++; };

/** A lab panel's form opened: count the taps until it is saved. */
export function startTaps(): void {
  taps = 0;
  document.addEventListener('pointerdown', onTap, true);
}

/** The form closed without saving: stop counting. */
export function stopTaps(): void {
  document.removeEventListener('pointerdown', onTap, true);
  taps = null;
}

/** The panel was saved: keep how many taps it took (the last 10 panels). */
export function recordLabSaved(): Promise<void> {
  const n = taps;
  stopTaps();
  if (n === null) return Promise.resolve();
  return update((l) => ({ ...l, labTaps: [...l.labTaps, n].slice(-10) }));
}

export function readAppLog(): Promise<AppLog> {
  return getSetting<AppLog>(APP_LOG_KEY, APP_LOG_EMPTY).then((l) => ({ ...APP_LOG_EMPTY, ...l }));
}
