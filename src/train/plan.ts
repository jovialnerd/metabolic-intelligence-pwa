
export type DayType = 'match' | 'training' | 'rest';
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type WeekPattern = Partial<Record<Weekday, DayType>>;
export interface MatchDay {
  date: string;
  /** First serve, HH:MM local time. */
  firstServe: string;
  label?: string;
}

const day = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function weekdayOf(date: string): Weekday {
  return WEEKDAYS[(day(date).getUTCDay() + 6) % 7]!;
}

export function mondayOf(date: string): string {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return iso(d);
}

export function addDays(date: string, n: number): string {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}

/** A day type set for one date from Today ("Change day type"): training or rest. Match days are saved matches. */
export interface DayFor {
  date: string;
  type: DayType;
  /** Before v1.6.1 a match set from Today kept its first serve here; it is now a saved match. */
  firstServe?: string;
}

/** Everything that decides a date's day type. Every screen asks through dayType(), so they agree. */
export interface DaySources {
  week: WeekPattern;
  matches: MatchDay[];
  dayFor?: DayFor | null;
}

export const DEFAULT_SERVE = '10:00';

/** Today's change wins, then a saved match, then the usual week; null when none says. */
export function dayType(date: string, s: DaySources): DayType | null {
  const d = date.slice(0, 10);
  if (s.dayFor?.date === d) return s.dayFor.type;
  if (s.matches.some((m) => m.date === d)) return 'match';
  return s.week[weekdayOf(d)] ?? null;
}

export function matchOn(date: string, matches: MatchDay[]): MatchDay | null {
  return matches.find((m) => m.date === date.slice(0, 10)) ?? null;
}

/** The first serve on a date: the saved match's, else the default (a match day from the usual week). */
export function firstServeOn(date: string, matches: MatchDay[]): string {
  return matchOn(date, matches)?.firstServe ?? DEFAULT_SERVE;
}

/** One match per date (the later entry wins), sorted by date. */
export function sortMatches(list: MatchDay[]): MatchDay[] {
  const by = new Map<string, MatchDay>();
  for (const m of list) if (m?.date) by.set(m.date.slice(0, 10), { ...m, date: m.date.slice(0, 10), firstServe: m.firstServe || DEFAULT_SERVE });
  return [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** A match set from Today before v1.6.1 lived in the day change; it becomes a saved match (a saved one for that date wins). */
export function normalizeDays(matches: MatchDay[], dayFor: DayFor | null): { matches: MatchDay[]; dayFor: DayFor | null } {
  if (dayFor?.type !== 'match') return { matches: sortMatches(matches), dayFor };
  const has = matches.some((m) => m.date === dayFor.date);
  return { matches: sortMatches(has ? matches : [...matches, { date: dayFor.date, firstServe: dayFor.firstServe ?? DEFAULT_SERVE }]), dayFor: null };
}

export interface MatchSlot {
  date: string;
  firstServe: string;
  /** False for a match day that comes only from the usual week (first serve not set yet). */
  saved: boolean;
}

/** Match days from `from` on: every saved match, and usual-week match days in the next `days` days. */
export function matchDaysFrom(from: string, s: DaySources, days = 14): MatchSlot[] {
  const out = new Map<string, MatchSlot>();
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (dayType(d, s) === 'match') {
      const m = matchOn(d, s.matches);
      out.set(d, { date: d, firstServe: m?.firstServe ?? DEFAULT_SERVE, saved: !!m });
    }
  }
  for (const m of s.matches) if (m.date >= from && !out.has(m.date) && dayType(m.date, s) === 'match') out.set(m.date, { date: m.date, firstServe: m.firstServe, saved: true });
  return [...out.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

export const fromMin = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};

/**
 * Caffeine: EFSA NDA Panel, Scientific Opinion on the safety of caffeine, EFSA Journal
 * 2015;13(5):4102, doi:10.2903/j.efsa.2015.4102 — up to 400 mg a day and single doses up
 * to 200 mg raise no safety concerns for healthy adults.
 */
export const CAFFEINE = { dailyMg: 400, singleMg: 200 } as const;

export function caffeineStatus(doses: number[]): { total: number; overDaily: boolean; overSingle: boolean } {
  const total = doses.reduce((a, b) => a + b, 0);
  return { total, overDaily: total > CAFFEINE.dailyMg, overSingle: doses.some((d) => d > CAFFEINE.singleMg) };
}

/** Baseline = mean of the first three entries; change of the latest against it. */
export function baseline(values: { date: string; value: number }[]): { base: number | null; latest: number | null; change: number | null } {
  const sorted = [...values].sort((a, b) => (a.date < b.date ? -1 : 1));
  const latest = sorted.length ? sorted[sorted.length - 1]!.value : null;
  if (sorted.length < 3) return { base: null, latest, change: null };
  const base = (sorted[0]!.value + sorted[1]!.value + sorted[2]!.value) / 3;
  return { base, latest, change: latest === null ? null : (latest - base) / base };
}
