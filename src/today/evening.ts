/**
 * When Today's top card turns from the morning briefing to Today So Far (1.10.0-alpha.41): once the day's main
 * workout has ended, or from 18:00 on a day without one (the hour the opening screen says "Good evening"). The
 * morning briefing stays on the Briefing tab all day; after midnight the next morning starts again.
 */

export const EVENING_HOUR = 18;
/** The shortest workout that counts as the day's main one (a short walk does not turn the card). */
export const MAIN_MIN = 30;
/** The shortest workout that ticks the training action in Three for Today. */
export const TICK_MIN = 20;

export interface DaySession {
  id?: number;
  start: string;
  end?: string;
  durationMin?: number;
  removed?: boolean;
}

/** When a workout ended, in ms: its end, else its start plus its minutes. */
export const endOf = (s: DaySession): number => (s.end ? Date.parse(s.end) : Date.parse(s.start) + (s.durationMin ?? 0) * 60_000);

/** A workout's minutes: as stored, else from its start and end. */
export const minutesIn = (s: DaySession): number => s.durationMin ?? (s.end ? (Date.parse(s.end) - Date.parse(s.start)) / 60_000 : 0);

/** Today's workouts (by the local day of their start), oldest first. */
export function todaysSessions<T extends DaySession>(sessions: readonly T[], today: string): T[] {
  return sessions.filter((s) => !s.removed && s.start.slice(0, 10) === today).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

/** The day's main workout: the longest of 30 minutes or more that started today. */
export function mainSession<T extends DaySession>(sessions: readonly T[], today: string): T | null {
  return todaysSessions(sessions, today).filter((s) => minutesIn(s) >= MAIN_MIN).sort((a, b) => minutesIn(b) - minutesIn(a))[0] ?? null;
}

export interface Evening<T extends DaySession = DaySession> {
  /** "session": the main workout has ended; "clock": 18:00 has passed. */
  reason: 'session' | 'clock';
  /** The main workout, once it has ended. */
  main: T | null;
  /** Today's workouts that have ended, oldest first. */
  done: T[];
}

/** Null in the morning; Today So Far once the main workout has ended or from 18:00. */
export function eveningOf<T extends DaySession>(sessions: readonly T[], today: string, now: Date): Evening<T> | null {
  const t = now.getTime();
  const done = todaysSessions(sessions, today).filter((s) => endOf(s) <= t);
  const main = mainSession(sessions, today);
  const ended = main && endOf(main) <= t ? main : null;
  if (ended) return { reason: 'session', main: ended, done };
  if (now.getHours() >= EVENING_HOUR) return { reason: 'clock', main: null, done };
  return null;
}

/** The workout that ticks the training action: the longest of 20 minutes or more that has ended today. */
export function tickSession<T extends DaySession>(sessions: readonly T[], today: string, now: Date): T | null {
  const t = now.getTime();
  return todaysSessions(sessions, today).filter((s) => minutesIn(s) >= TICK_MIN && endOf(s) <= t).sort((a, b) => minutesIn(b) - minutesIn(a))[0] ?? null;
}

/** The training actions a logged workout ticks: as planned, the key session and the match (not easy or rest). */
export const AUTO_TICK: ReadonlySet<string> = new Set(['train-planned', 'train-key', 'train-match']);
