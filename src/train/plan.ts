import type { DataPack } from '../data/pack-types';
import { formatDose, type ActiveItem } from '../stack/active';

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

/** A set match date wins; otherwise the weekly pattern; null when neither says. */
export function dayType(date: string, week: WeekPattern, match: MatchDay | null): DayType | null {
  if (match?.date === date.slice(0, 10)) return 'match';
  return week[weekdayOf(date)] ?? null;
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const fromMin = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};

export interface PlanStep {
  /** HH:MM, or a word for steps not tied to the clock. */
  time: string;
  rel: string;
  title: string;
  grade?: string;
  note: string;
  ingredientId?: string;
  /** Minutes from midnight, for steps tied to the clock. */
  at?: number;
}

/** v08 ingredients the match-day plan uses: creatine, whey, beetroot, caffeine. */
export const PLAN_IDS = { creatine: 'I01', whey: 'I05', beetroot: 'I10', caffeine: 'I69' } as const;

/**
 * Match-day plan, timed from the first serve. Supplement steps appear only for items in
 * the active stack, with v08's dose, grade and timing text (data pack, not the dashboard).
 * Body-mass checks follow v08 category 18 (body-mass change across exercise).
 */
export function matchPlan(pack: DataPack, active: ActiveItem[], firstServe: string): PlanStep[] {
  const t = toMin(firstServe);
  const item = (id: string) => active.find((i) => i.ingredient.id === id);
  const beet = item(PLAN_IDS.beetroot);
  const caf = item(PLAN_IDS.caffeine);
  const whey = item(PLAN_IDS.whey);
  const crea = item(PLAN_IDS.creatine);
  const name = (i: ActiveItem) => i.ingredient.name.replace(/\s*\(.*\)$/, '');
  const steps: PlanStep[] = [
    beet
      ? { at: t - 180, time: fromMin(t - 180), rel: 'T − 3 h', title: `Meal + ${name(beet)} ${formatDose(beet.doseG)}`, grade: beet.ingredient.grade ?? undefined, note: beet.ingredient.timing ?? '', ingredientId: beet.ingredient.id }
      : { at: t - 180, time: fromMin(t - 180), rel: 'T − 3 h', title: 'Last full meal', note: 'A meal that sits well before play' },
    ...(caf ? [{ at: t - 60, time: fromMin(t - 60), rel: 'T − 60 min', title: `${name(caf)} ${formatDose(caf.doseG)}`, grade: caf.ingredient.grade ?? undefined, note: caf.ingredient.timing ?? '', ingredientId: caf.ingredient.id }] : []),
    { at: t - 25, time: fromMin(t - 25), rel: 'T − 25 min', title: 'Warm-up + jump primer', note: 'Log one countermovement jump to see today’s power' },
    { at: t - 5, time: fromMin(t - 5), rel: 'T − 5 min', title: 'Weigh in', note: 'Body mass before play (v08 category 18)' },
    { time: 'Between', rel: 'matches', title: 'Fluids, salt, carbs', note: 'Weigh again after the last match: the loss shows what to drink back' },
    whey
      ? { time: 'After', rel: 'last match', title: `${name(whey)} ${formatDose(whey.doseG)} + meal`, grade: whey.ingredient.grade ?? undefined, note: `${whey.ingredient.timing ?? ''}${crea ? `. ${name(crea)} ${formatDose(crea.doseG)} any time today` : ''}`, ingredientId: whey.ingredient.id }
      : { time: 'After', rel: 'last match', title: 'Protein-rich meal', note: crea ? `${name(crea)} ${formatDose(crea.doseG)} any time today` : '' }
  ];
  void pack;
  return steps;
}

/** The next clock-tied step at or after `nowMin`, if any. */
export function nextStep(steps: PlanStep[], nowMin: number): PlanStep | undefined {
  return steps.find((s) => s.at !== undefined && s.at >= nowMin - 5);
}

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
