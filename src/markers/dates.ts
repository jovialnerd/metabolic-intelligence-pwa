/**
 * Values that came in without a date (the old dashboard's saved inputs) are stored on
 * this sentinel day. It sorts before every real date, so any dated value of the same
 * metric becomes current, and the undated ones still count together as one "draw".
 */
export const UNDATED = '0000-01-01';

export const isUndated = (date: string) => date.startsWith('0000');

/**
 * A real calendar day written YYYY-MM-DD. The shape alone let "2026-15-12" (day and month swapped) through, and every
 * screen then got an impossible date (1.10.0-alpha.24).
 */
export function isRealDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** A stored date the screens can use: undated (the old dashboard's inputs) or a real day. */
export const usableDate = (date: string) => isUndated(date) || isRealDay(date.slice(0, 10));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "11 Mar 2026", or "undated". */
export function formatDay(date: string): string {
  if (isUndated(date)) return 'undated';
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  // A date that is not a real day (stored before 1.10.0-alpha.24 checked them) shows as written, not "undefined".
  if (!m || m < 1 || m > 12 || !d || !Number.isFinite(y)) return date.slice(0, 10);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(from.slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(to.slice(0, 10) + 'T00:00:00Z');
  return Math.round((b - a) / 86_400_000);
}

/** Minutes from midnight of `night` (YYYY-MM-DD) to a local date-time; before midnight is negative. */
export function minutesFromNight(local: string, night: string): number | null {
  const t = Date.parse(`${local.slice(0, 19)}Z`);
  const m = Date.parse(`${night}T00:00:00Z`);
  return Number.isNaN(t) || Number.isNaN(m) ? null : Math.round((t - m) / 60_000);
}

/** Minutes from midnight as a 24-hour clock time ("23:05"). */
export function clockText(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
