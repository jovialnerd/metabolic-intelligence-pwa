/**
 * How hard a workout was (Phase 6, build A, 1.10.0-alpha.36): your rating on the 0–10 scale (Foster's session RPE,
 * CR-10 words; Foster C et al., J Strength Cond Res 2001;15:109–115), times its minutes, is Perceived Load, as in Polar's
 * Training Load Pro. Polar Flow's own rating counts until you rate the workout here; in its export, perceived load is
 * the rating's number times the minutes (checked on 7 rated workouts), so the number is read back from the two.
 */

export const RPE_METRIC = 'session_rpe';
export const MINUTES_METRIC = 'session_minutes';
/** A match or competition (1.10.0-alpha.40): 1 tagged, 0 not; the latest at the workout's start counts. */
export const MATCH_METRIC = 'session_match';
export const isMatch = (s: { start: string }, logs: readonly { metric: string; date: string; value: number; id?: number }[]) =>
  (logs.filter((r) => r.metric === MATCH_METRIC && r.date === s.start).sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0]?.value ?? 0) === 1;
/** Ratings can be changed for this long after the workout ends. */
export const EDIT_HOURS = 24;

/** The scale's words; blank where the scale has none. */
export const EFFORT_WORDS = ['Rest', 'Very easy', 'Easy', 'Moderate', 'Somewhat hard', 'Hard', '', 'Very hard', '', '', 'Maximal'] as const;

export interface Rating {
  rpe: number;
  minutes: number;
  from: 'self' | 'polar';
}

export const perceivedLoad = (r: Rating) => Math.round(r.rpe * r.minutes);

export interface RatedSession {
  start: string;
  end?: string;
  durationMin?: number;
  perceivedLoad?: number;
}

/** Polar Flow's rating, from its perceived load and the minutes; null when the two do not give a whole 0–10 number. */
export function polarRating(s: RatedSession): Rating | null {
  if (s.perceivedLoad === undefined || !s.durationMin || s.durationMin <= 0) return null;
  const minutes = Math.round(s.durationMin);
  const rpe = s.perceivedLoad / s.durationMin;
  const n = Math.round(rpe);
  if (n < 0 || n > 10 || Math.abs(rpe - n) > 0.05) return null;
  return { rpe: n, minutes, from: 'polar' };
}

/** The workout's rating: typed here first (the latest at its start), else Polar Flow's. */
export function ratingOf(s: RatedSession, logs: readonly { metric: string; date: string; value: number; id?: number }[]): Rating | null {
  const latest = (m: string) => logs.filter((r) => r.metric === m && r.date === s.start).sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
  const rpe = latest(RPE_METRIC);
  const min = latest(MINUTES_METRIC);
  if (rpe) return { rpe: rpe.value, minutes: min?.value ?? Math.round(s.durationMin ?? 0), from: 'self' };
  return polarRating(s);
}

/** When the workout ended, in ms. */
export function endMs(s: RatedSession): number {
  if (s.end) return Date.parse(s.end);
  return Date.parse(s.start) + (s.durationMin ?? 0) * 60_000;
}

/** Whether a rating can still be typed or changed. */
export const editable = (s: RatedSession, now = Date.now()) => now - endMs(s) <= EDIT_HOURS * 3_600_000;

const mondayOf = (day: string): string => {
  const t = new Date(`${day}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
};
const plus = (day: string, n: number): string => {
  const t = new Date(`${day}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

export interface WeekLoads {
  thisWeek: number;
  lastWeek: number;
  /** The mean of the 4 weeks before this one; null without a rated workout in them. */
  avg4: number | null;
  /** Rated workouts this week. */
  rated: number;
  /** Mean daily load over the last 7 days divided by its standard deviation (Foster 1998); null when every day is alike or none rated. */
  monotony: number | null;
  /** This week's load from workouts tagged as a match or competition. */
  matches: number;
}

/** Perceived Load by week (Monday to Sunday) up to `today`, from rated workouts only. */
export function weekLoads(rated: readonly { start: string; load: number; match?: boolean }[], today: string): WeekLoads {
  const mon = mondayOf(today);
  const sum = (from: string, to: string) => rated.filter((r) => r.start.slice(0, 10) >= from && r.start.slice(0, 10) <= to).reduce((a, r) => a + r.load, 0);
  const thisWeek = sum(mon, today);
  const lastWeek = sum(plus(mon, -7), plus(mon, -1));
  const four = [1, 2, 3, 4].map((k) => sum(plus(mon, -7 * k), plus(mon, -7 * k + 6)));
  const any4 = rated.some((r) => r.start.slice(0, 10) >= plus(mon, -28) && r.start.slice(0, 10) < mon);
  const days = [0, 1, 2, 3, 4, 5, 6].map((k) => sum(plus(today, -k), plus(today, -k)));
  const mean = days.reduce((a, b) => a + b, 0) / 7;
  const sd = Math.sqrt(days.reduce((a, b) => a + (b - mean) ** 2, 0) / 6);
  return {
    thisWeek: Math.round(thisWeek),
    lastWeek: Math.round(lastWeek),
    avg4: any4 ? Math.round(four.reduce((a, b) => a + b, 0) / 4) : null,
    rated: rated.filter((r) => r.start.slice(0, 10) >= mon && r.start.slice(0, 10) <= today).length,
    matches: Math.round(rated.filter((r) => r.match && r.start.slice(0, 10) >= mon && r.start.slice(0, 10) <= today).reduce((a, r) => a + r.load, 0)),
    monotony: mean > 0 && sd > 0 ? Math.round((mean / sd) * 10) / 10 : null
  };
}
