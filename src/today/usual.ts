/**
 * "Your usual" (Phase 6, build A, 1.10.0-alpha.36): the middle of your own values over the 28 days before a day, one
 * value a day (the latest saved), shown once there are 5 days. Against your own usual, not anyone else's.
 */

export const USUAL_DAYS = 28;
export const USUAL_MIN = 5;

const shift = (day: string, n: number): string => {
  const t = new Date(`${day}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

/** The median of one value a day over the 28 days before `day` (not `day` itself); null under 5 days. */
export function usualOf(rows: readonly { date: string; value: number; id?: number }[], day: string): number | null {
  const from = shift(day, -USUAL_DAYS);
  const byDay = new Map<string, { value: number; id: number }>();
  for (const r of rows) {
    const d = r.date.slice(0, 10);
    if (d < from || d >= day || !Number.isFinite(r.value)) continue;
    const old = byDay.get(d);
    if (!old || (r.id ?? 0) >= old.id) byDay.set(d, { value: r.value, id: r.id ?? 0 });
  }
  const v = [...byDay.values()].map((x) => x.value).sort((a, b) => a - b);
  if (v.length < USUAL_MIN) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** How many days the usual still needs (0 once it shows). */
export function daysToUsual(rows: readonly { date: string; value: number }[], day: string): number {
  const from = shift(day, -USUAL_DAYS);
  const days = new Set(rows.filter((r) => r.date.slice(0, 10) >= from && r.date.slice(0, 10) < day).map((r) => r.date.slice(0, 10)));
  return Math.max(0, USUAL_MIN - days.size);
}
