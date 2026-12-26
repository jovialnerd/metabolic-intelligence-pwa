import type { DayAnchors } from './dayplan';

/**
 * Your measured bedtime and wake time (lifestyle phase 4, board 152; 1.10.0-alpha.62). Nova, 23 December: the clock
 * times of the day follow your measured bedtime, else the bedtime set in Plan. Measured means the median sleep start
 * of the last 14 nights from your watch, with at least 7 nights; the wake time is the median sleep end of the same
 * nights, with the same minimum, else Plan's wake time. Both are rounded to 5 minutes, so the day's times read as
 * clock times.
 *
 * Values are minutes from midnight of the morning's date, as the registry stores them (sleep_start before midnight is
 * negative). Pure: the rows are read by the screens. Staging builds only (src/lifestyle/has.ts).
 */
export const MEASURED_NIGHTS = 14;
export const MEASURED_MIN = 7;

export interface Measured {
  bed: string | null;
  wake: string | null;
  /** Nights the bedtime rests on (0 when it is Plan's). */
  bedNights: number;
  wakeNights: number;
}

export interface EffectiveAnchors extends DayAnchors {
  measured: Measured;
  /** Plan's own times, which apply when a time is not measured. */
  plan: DayAnchors;
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Minutes from the morning's midnight (−720…+1080) to a clock time, rounded to 5 minutes. */
export function clockOf(min: number): string {
  const r = (((Math.round(min / 5) * 5) % 1440) + 1440) % 1440;
  return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
}

/** The nights ending on `today` (the mornings today−13 … today) that have a value. */
function lastNights(days: ReadonlyMap<string, number>, today: string): number[] {
  const from = addDays(today, -(MEASURED_NIGHTS - 1));
  return [...days].filter(([d, v]) => d >= from && d <= today && Number.isFinite(v)).map(([, v]) => v);
}

export function measuredTimes(bed: ReadonlyMap<string, number>, wake: ReadonlyMap<string, number>, today: string): Measured {
  const b = lastNights(bed, today);
  const w = lastNights(wake, today);
  return {
    bed: b.length >= MEASURED_MIN ? clockOf(median(b)) : null,
    wake: w.length >= MEASURED_MIN ? clockOf(median(w)) : null,
    bedNights: b.length >= MEASURED_MIN ? b.length : 0,
    wakeNights: w.length >= MEASURED_MIN ? w.length : 0
  };
}

/** The day's anchors: each measured time where there is one, else Plan's. */
export function effectiveAnchors(plan: DayAnchors, m: Measured | null): EffectiveAnchors {
  const measured = m ?? { bed: null, wake: null, bedNights: 0, wakeNights: 0 };
  return { bed: measured.bed ?? plan.bed, wake: measured.wake ?? plan.wake, measured, plan };
}
