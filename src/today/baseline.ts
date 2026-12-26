/**
 * Your usual range for the night signals (Phase 6, build B, 1.10.0-alpha.37), shared by the morning briefing and the
 * Recovery Status insight card so every screen gives the same range for the same nights.
 *
 * - The 7-day value: the average of the nights in the 7 days ending this morning, from 3 nights on (HRV averaged as
 *   ln RMSSD).
 * - Your usual range: the 60 days before that 7-day window, mean ± 0.5 SD of the single nights (the smallest
 *   worthwhile change used for 7-day HRV in HRV-guided training: Plews 2013; Javaloyes 2019). From 14 nights on,
 *   provisional until 28, so a recent run of low nights does not drag the range down with it.
 * - One device at a time: only rows of the source that wrote the newest reading count, so a new watch or app starts
 *   a new baseline.
 */

export const BASE = { days: 60, minNights: 14, firmNights: 28, window: 7, minWindow: 3, sd: 0.5 } as const;

/** The metrics read as night signals, one source at a time. */
export const NIGHT_METRICS: ReadonlySet<string> = new Set(['hrv_rmssd_night', 'hr_night']);

export interface Row {
  date: string;
  value: number;
  source: string;
  id?: number;
}

/** "59–61"; one decimal when both ends round to the same whole number ("59.6–60.4"). */
export const rangeText = (r: { lo: number; hi: number }): string =>
  Math.round(r.lo) === Math.round(r.hi) ? `${r.lo.toFixed(1)}–${r.hi.toFixed(1)}` : `${Math.round(r.lo)}–${Math.round(r.hi)}`;

export const shift = (day: string, n: number): string => {
  const t = new Date(`${day}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

/** The rows of the source that wrote the newest reading (up to `day`, when given). */
export function oneSource<T extends Row>(rows: readonly T[], day?: string): T[] {
  let newest: T | undefined;
  for (const r of rows) {
    if (day && r.date.slice(0, 10) > day) continue;
    if (!newest || r.date > newest.date || (r.date === newest.date && (r.id ?? 0) > (newest.id ?? 0))) newest = r;
  }
  return newest ? rows.filter((r) => r.source === newest!.source) : [];
}

/** One value a day (the latest saved), by local date. */
export function dayValues(rows: readonly Row[]): Map<string, number> {
  const m = new Map<string, { v: number; date: string; id: number }>();
  for (const r of rows) {
    if (!Number.isFinite(r.value)) continue;
    const d = r.date.slice(0, 10);
    const cur = m.get(d);
    if (!cur || r.date > cur.date || (r.date === cur.date && (r.id ?? 0) > cur.id)) m.set(d, { v: r.value, date: r.date, id: r.id ?? 0 });
  }
  return new Map([...m].map(([d, x]) => [d, x.v]));
}

const between = (days: Map<string, number>, from: string, to: string) => [...days].filter(([d]) => d >= from && d <= to).map(([, v]) => v);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(xs.length - 1, 1));
};

export interface UsualRange {
  lo: number;
  hi: number;
  mid: number;
  /** Nights it rests on. */
  n: number;
  provisional: boolean;
}

/** The 7-day value ending on `day`, in the signal's own unit; null under 3 nights. */
export function avg7(days: Map<string, number>, day: string, log: boolean): { v: number; n: number } | null {
  const xs = between(days, shift(day, -(BASE.window - 1)), day).filter((x) => !log || x > 0);
  if (xs.length < BASE.minWindow) return null;
  return { v: log ? Math.exp(mean(xs.map(Math.log))) : mean(xs), n: xs.length };
}

/** Your usual range for the 7-day value ending on `day`: the 60 days before its window. */
export function usualRange(days: Map<string, number>, day: string, log: boolean): UsualRange | null {
  const end = shift(day, -BASE.window);
  const xs = between(days, shift(end, -(BASE.days - 1)), end).filter((x) => !log || x > 0);
  if (xs.length < BASE.minNights) return null;
  const f = log ? xs.map(Math.log) : xs;
  const m = mean(f);
  const s = sd(f);
  const g = log ? Math.exp : (x: number) => x;
  return { lo: g(m - BASE.sd * s), hi: g(m + BASE.sd * s), mid: g(m), n: xs.length, provisional: xs.length < BASE.firmNights };
}

/** Nights in the baseline window before `day` (for "your range builds: 9 of 14 nights"). */
export function baselineNights(days: Map<string, number>, day: string): number {
  const end = shift(day, -BASE.window);
  return between(days, shift(end, -(BASE.days - 1)), end).length;
}
