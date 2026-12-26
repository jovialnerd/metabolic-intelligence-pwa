import { shift } from './baseline';

/**
 * Day pairs (design Phase 2, boards 79–81, 1.10.0-alpha.47): each morning's measure beside what came before it,
 * yesterday's doses, training and ticks and the night's sleep. After 14 mornings, one line says what came before your
 * best days: "lined up, not proven". Its action is a two-week test (Phase 5's "Patterns and tests"), which never
 * concludes before day 14 and never says "caused".
 *
 * Decided with Nova (2026-12-20):
 * - the rule is Phase 2's: the last 14 mornings, the best 5 against the other 9 (not Phase 5's 7 with and 7 without);
 * - a daily measure leads: morning HRV with a watch, otherwise energy. Jump height, on Monday and Thursday since Phase
 *   6, is a switch at the top for profiles that test it;
 * - one engine: Today, Day pairs and Today › Week show the same pattern.
 */

export type Measure = 'hrv' | 'energy' | 'jump';
export type CondId = 'sleep' | 'doses' | 'rest' | 'lights' | 'carbs' | 'protein';

/** Mornings in a pattern, the best of them, and the most "best" can stretch to when days tie. */
export const PAIR_N = 14;
export const BEST_N = 5;
export const BEST_MAX = 7;
/** Sleep the night before that counts as long enough (board 80's gold chip); 8 h under 18 (board 115: 8 to 10 hours). */
export const SLEEP_LONG = 7.5 * 3600;
export const SLEEP_LONG_YOUTH = 8 * 3600;
/** How far back mornings are looked for. */
export const LOOK_BACK = 90;
export const TEST_DAYS = 14;

/** One morning and what came before it. A value is undefined when it was not recorded. */
export interface Morning {
  day: string;
  /** The measure this morning. */
  v: number;
  /** Sleep the night before, in seconds. */
  sleep?: number;
  /** Doses yesterday: taken of those Plan showed. */
  doses?: { taken: number; planned: number };
  /** A hard session yesterday (effort 7 or more). */
  hard?: boolean;
  /** Today's three actions yesterday: shown and done, by family. */
  lights?: boolean;
  carbs?: boolean;
  protein?: boolean;
  /** HRV this morning against your range: shown beside, never a pattern (a state, not something you did). */
  hrvBand?: 'in' | 'below';
}

export const MEASURE_WORD: Record<Measure, { name: string; days: string; unit: string }> = {
  hrv: { name: 'HRV', days: 'HRV mornings', unit: 'ms' },
  energy: { name: 'Energy', days: 'mornings', unit: 'of 5' },
  jump: { name: 'Jump', days: 'jump days', unit: 'cm' }
};

/**
 * The rules a pattern is read by. Under 18 (board 115) sleep counts from 8 hours, and food and supplements are left
 * out: no doses, carbohydrate or protein patterns or tests, as there are no food or supplement streaks.
 */
export interface Rules { sleepLong: number; conds: readonly CondId[] }

/** Whether a morning had the condition; undefined when it was not recorded. */
export function condOf(m: Morning, c: CondId, r: Pick<Rules, 'sleepLong'> = ADULT): boolean | undefined {
  switch (c) {
    case 'sleep': return m.sleep === undefined ? undefined : m.sleep >= r.sleepLong;
    case 'doses': return m.doses && m.doses.planned > 0 ? m.doses.taken >= m.doses.planned : undefined;
    case 'rest': return m.hard === undefined ? undefined : !m.hard;
    case 'lights': return m.lights;
    case 'carbs': return m.carbs;
    case 'protein': return m.protein;
  }
}

/** In the order a tie between equal patterns is broken. */
export const CONDS: readonly CondId[] = ['sleep', 'doses', 'rest', 'lights', 'carbs', 'protein'];
export const ADULT: Rules = { sleepLong: SLEEP_LONG, conds: CONDS };
export const YOUTH: Rules = { sleepLong: SLEEP_LONG_YOUTH, conds: ['sleep', 'rest', 'lights'] };
export const rulesFor = (youth: boolean): Rules => (youth ? YOUTH : ADULT);
/** Conditions a two-week test can hold to; a rest day before every morning is no test. */
export const TESTABLE: ReadonlySet<CondId> = new Set(['sleep', 'doses', 'lights', 'carbs', 'protein']);

const sleepWords = (r: Pick<Rules, 'sleepLong'>) => (r.sleepLong === SLEEP_LONG_YOUTH ? '8 h' : '7 h 30');

/** "followed …" in a pattern line. */
export const followed = (c: CondId, r: Pick<Rules, 'sleepLong'> = ADULT) => (c === 'sleep' ? `nights of ${sleepWords(r)} or more` : FOLLOWED[c]);
export const testText = (c: CondId, r: Pick<Rules, 'sleepLong'> = ADULT) => (c === 'sleep' ? `Sleep ${sleepWords(r)} or more` : TEST_TEXT[c]);

const FOLLOWED: Record<CondId, string> = {
  sleep: 'nights of 7 h 30 or more',
  doses: 'a day with every dose taken',
  rest: 'a rest or light day',
  lights: 'evenings you ticked Lights out',
  carbs: 'a day with carbohydrate timed',
  protein: 'a day with protein at four meals'
};

/** The two-week test's own words (testText() gives sleep's for your age). */
const TEST_TEXT: Record<CondId, string> = {
  sleep: 'Sleep 7 h 30 or more',
  doses: 'Every dose taken',
  rest: 'A rest or light day',
  lights: 'Lights out on time',
  carbs: 'Carbohydrate timed',
  protein: 'Protein at four meals'
};

/** The last 14 mornings, newest first (fewer when there are not 14 yet). */
export function lastMornings(ms: readonly Morning[], n = PAIR_N): Morning[] {
  return [...ms].sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, n);
}

/**
 * The best mornings and the others. The best are the 5 highest; a tie at the fifth brings its equals in. When that
 * makes more than 7, the mornings were too alike to pick best ones (energy on a 1–5 scale can do this): null.
 */
export function bestOf(ms: readonly Morning[]): { best: Morning[]; rest: Morning[] } | null {
  if (ms.length < BEST_N + 1) return null;
  const sorted = [...ms].sort((a, b) => b.v - a.v || (a.day < b.day ? 1 : -1));
  const cut = sorted[BEST_N - 1]!.v;
  const best = sorted.filter((m) => m.v >= cut);
  if (best.length > BEST_MAX || best.length === ms.length) return null;
  return { best, rest: sorted.filter((m) => m.v < cut) };
}

export interface PatternLine {
  cond: CondId;
  measure: Measure;
  /** The sleep that counted as long enough when the line was read. */
  sleepLong: number;
  /** Best mornings and how many had the condition (all of them for the main line). */
  best: number;
  bestWith: number;
  /** The other mornings with the condition recorded, and how many had it. */
  other: number;
  otherWith: number;
  /** A second condition that came before all but one of the best, if any. */
  also?: { cond: CondId; with: number };
}

/**
 * The pattern, once there are 14 mornings: a condition that came before every one of the best mornings and before
 * fewer than half of the others with it recorded (at least 5 of them). The widest gap wins; ties go by CONDS.
 */
export function patternOf(ms: readonly Morning[], measure: Measure, r: Rules = ADULT): PatternLine | null {
  const last = lastMornings(ms);
  if (last.length < PAIR_N) return null;
  const split = bestOf(last);
  if (!split) return null;
  const { best, rest } = split;
  const stats = r.conds.map((cond) => {
    const b = best.map((m) => condOf(m, cond, r));
    const o = rest.map((m) => condOf(m, cond, r)).filter((x): x is boolean => x !== undefined);
    return { cond, bDefined: b.every((x) => x !== undefined), bWith: b.filter((x) => x === true).length, o: o.length, oWith: o.filter(Boolean).length };
  });
  const share = (n: number, of: number) => (of ? n / of : 0);
  const main = stats
    .filter((x) => x.bDefined && x.bWith === best.length && x.o >= 5 && share(x.oWith, x.o) < 0.5)
    .sort((a, b) => share(a.oWith, a.o) - share(b.oWith, b.o) || CONDS.indexOf(a.cond) - CONDS.indexOf(b.cond))[0];
  if (!main) return null;
  const also = stats.find((x) => x.cond !== main.cond && x.bDefined && x.bWith === best.length - 1 && x.bWith >= 4 && x.o >= 5 && share(x.oWith, x.o) < share(x.bWith, best.length));
  return {
    cond: main.cond,
    measure,
    sleepLong: r.sleepLong,
    best: best.length,
    bestWith: main.bWith,
    other: main.o,
    otherWith: main.oWith,
    ...(also ? { also: { cond: also.cond, with: also.bWith } } : {})
  };
}

/** Board 80's words: "Your 5 best jump days all followed nights of 7 h 30 or more. So did 1 of the other 9." */
export function patternWords(p: PatternLine): { main: string; so: string; also: string | null } {
  return {
    main: `Your ${p.best} best ${MEASURE_WORD[p.measure].days} all followed ${followed(p.cond, p)}.`,
    so: `So did ${p.otherWith} of the other ${p.other}.`,
    also: p.also ? `${p.also.with} of the ${p.best} also followed ${followed(p.also.cond, p)}.` : null
  };
}

/** Board 79's one line on Today. */
export const patternShort = (p: PatternLine) => `Lined up with your best days: ${followed(p.cond, p)} came before all ${p.best} of them.`;

/** One row of board 81: the best mornings against the others. */
export interface CompareRow { id: CondId | 'hrv'; label: string; best: string; other: string }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const hm = (sec: number) => {
  const m = Math.round(sec / 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

/** Board 81's rows; a row shows only when some mornings recorded it. */
export function compareRows(best: readonly Morning[], rest: readonly Morning[], r: Rules = ADULT): CompareRow[] {
  const count = (ms: readonly Morning[], f: (m: Morning) => boolean | undefined) => {
    const d = ms.map(f).filter((x): x is boolean => x !== undefined);
    return d.length ? `${d.filter(Boolean).length} of ${d.length}` : '–';
  };
  const out: CompareRow[] = [];
  const sl = (ms: readonly Morning[]) => mean(ms.flatMap((m) => (m.sleep === undefined ? [] : [m.sleep])));
  if ([...best, ...rest].some((m) => m.sleep !== undefined)) {
    const b = sl(best), o = sl(rest);
    out.push({ id: 'sleep', label: 'Sleep the night before', best: b === null ? '–' : hm(b), other: o === null ? '–' : hm(o) });
  }
  const rows: [CondId | 'hrv', string, (m: Morning) => boolean | undefined][] = [
    ['doses', 'Every dose taken', (m) => condOf(m, 'doses')],
    ['hrv', 'HRV inside your band', (m) => (m.hrvBand === undefined ? undefined : m.hrvBand === 'in')],
    ['rest', 'Hard session the day before', (m) => m.hard],
    ['lights', 'Lights out ticked', (m) => m.lights],
    ['carbs', 'Carbohydrate timed', (m) => m.carbs],
    ['protein', 'Protein at four meals', (m) => m.protein]
  ];
  for (const [id, label, f] of rows) {
    if (id !== 'hrv' && !r.conds.includes(id)) continue;
    if (![...best, ...rest].some((m) => f(m) !== undefined)) continue;
    out.push({ id, label, best: count(best, f), other: count(rest, f) });
  }
  return out;
}

/** The median of a list, or null. */
export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** A two-week test: one condition held for 14 days, started from a pattern. */
export interface PairTest {
  cond: CondId;
  measure: Measure;
  /** Day 1. */
  start: string;
  /** Set when you stop it before day 14. */
  stopped?: string;
  /** Set when you have read the result and closed it. */
  closed?: string;
}

/** The test's day today: 1 to 14 while it runs; over 14 once it is done. */
export const testDay = (t: Pick<PairTest, 'start'>, today: string): number => Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${t.start}T12:00:00Z`)) / 86400000) + 1;
export const testEnd = (t: Pick<PairTest, 'start'>) => shift(t.start, TEST_DAYS - 1);

export interface TestResult {
  /** Days the condition was recorded during the test, and kept. */
  kept: number;
  recorded: number;
  /** The measure's median during the 14 days, and in the 14 mornings with it before the test. */
  during: number | null;
  nDuring: number;
  before: number | null;
  nBefore: number;
}

/**
 * The result, read only after day 14: what you kept and the measure's median during against before. It says no more
 * than that: no "worked", no cause, no threshold of our own.
 */
export function testResult(t: PairTest, ms: readonly Morning[], r: Rules = ADULT): TestResult {
  const end = testEnd(t);
  // a morning counts for the day before it: the night before day 1 is the test's first night
  const during = ms.filter((m) => m.day > t.start && m.day <= shift(end, 1));
  const before = lastMornings(ms.filter((m) => m.day <= t.start && m.day > shift(t.start, -LOOK_BACK)));
  const rec = during.map((m) => condOf(m, t.cond, r)).filter((x): x is boolean => x !== undefined);
  return {
    kept: rec.filter(Boolean).length,
    recorded: rec.length,
    during: median(during.map((m) => m.v)),
    nDuring: during.length,
    before: median(before.map((m) => m.v)),
    nBefore: before.length
  };
}

/** A measure's value for the page: energy as a whole number, HRV in ms, jump in cm with one decimal. */
export function valueText(measure: Measure, v: number): string {
  if (measure === 'energy') return `${Math.round(v * 10) / 10}`;
  if (measure === 'hrv') return `${Math.round(v)}`;
  return v.toFixed(1);
}
