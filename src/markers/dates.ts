/**
 * Values that came in without a date (the old dashboard's saved inputs) are stored on
 * this sentinel day. It sorts before every real date, so any dated value of the same
 * metric becomes current, and the undated ones still count together as one "draw".
 */
export const UNDATED = '0000-01-01';

export const isUndated = (date: string) => date.startsWith('0000');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "11 Mar 2026", or "undated". */
export function formatDay(date: string): string {
  if (isUndated(date)) return 'undated';
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(from.slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(to.slice(0, 10) + 'T00:00:00Z');
  return Math.round((b - a) / 86_400_000);
}
