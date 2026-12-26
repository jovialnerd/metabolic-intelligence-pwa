/**
 * The guided first week (design Phase 3, boards 82–85; 1.10.0-alpha.49): one small step a day for the seven days after
 * onboarding. Day 1 fills a first category, day 2 gives a first age comparison, and day 7 closes the week. Plain
 * functions over facts the card gathers, so the steps and their words are tested once.
 *
 * As built, against the boards:
 * - Day 7 is the first week, not a first pattern: the pattern line needs 14 mornings (Phase 2's rule, decided with
 *   Nova on 2026-12-20), so day 7 shows the mornings so far and how many are left.
 * - The watch's steps follow the briefing's rule (src/today/baseline.ts): the 7-day HRV from 3 nights in 7, and your
 *   usual range from 14 nights. Board 82's "band set at 5 nights" predates that rule, so day 5 says the range builds.
 * - Under 18 (board 115) there is no stack step: the list has six steps and day 6 has none.
 */

import { BASE } from './baseline';

export type StepId = 'first' | 'age' | 'third' | 'diet' | 'fifth' | 'stack' | 'week';

export interface WeekFacts {
  /** Day of the first week, 1–7. */
  day: number;
  watch: boolean;
  youth: boolean;
  /** The first reading, from the watch or the quick test: its metric's name and the category it lands in. */
  first: { label: string; catId: number; catName: string } | null;
  /** The first bars' marker, in words ("Overnight HRV"), and whether a reading of it exists. */
  bars: string;
  barsHas: boolean;
  /** Mornings with a night of HRV, with an energy check-in, and with the quick test. */
  hrvNights: number;
  checkIns: number;
  testDays: number;
  testTitle: string;
  dietSet: boolean;
  stackSet: boolean;
  /** Screens seen: the day-2 age comparison and the day-7 week, each once there was something to show. */
  seen: { age?: string; week?: string };
}

export interface Step {
  id: StepId;
  day: number;
  title: string;
  sub: string;
  mins: string;
  done: boolean;
  /** Where the step is done or read; null for a step that only waits for nights. */
  href: string | null;
  cta: string | null;
}

/** The lead measure's mornings: HRV with a watch, energy without (the day pairs' lead, src/screens/pairs-data.ts). */
export const leadMornings = (f: Pick<WeekFacts, 'watch' | 'hrvNights' | 'checkIns'>): number => (f.watch ? f.hrvNights : f.checkIns);

export const PATTERN_MORNINGS = 14;

export function weekSteps(f: WeekFacts): Step[] {
  const out: Step[] = [
    f.first
      ? { id: 'first', day: 1, title: 'First category filled', sub: `${f.first.label} → ${f.first.catName}`, mins: '2 min', done: true, href: '#/today/first/1', cta: 'See My First Category ›' }
      : { id: 'first', day: 1, title: 'First category', sub: `Your first reading fills it: ${f.testTitle}${f.watch ? ', or a night with your watch' : ''}`, mins: '2 min', done: false, href: '#/today/checkin', cta: 'Take My First Reading ›' },
    { id: 'age', day: 2, title: 'First age comparison', sub: `Your ${f.bars.charAt(0).toLowerCase()}${f.bars.slice(1)} beside 25 and your age`, mins: '1 min', done: !!f.seen.age, href: '#/today/first/2', cta: 'See Where I Stand ›' },
    f.watch
      ? { id: 'third', day: 3, title: 'Third night', sub: 'Your 7-day HRV starts: 3 nights in 7', mins: '2 min', done: f.hrvNights >= 3, href: null, cta: null }
      : { id: 'third', day: 3, title: 'Third check-in', sub: 'Your energy line starts to form', mins: '2 min', done: f.checkIns >= 3, href: '#/today/checkin', cta: 'Check In ›' },
    { id: 'diet', day: 4, title: 'Your usual diet', sub: 'What you eat on most days, once', mins: '3 min', done: f.dietSet, href: '#/markers/profile/diet', cta: 'Add My Usual Diet ›' },
    f.watch
      ? { id: 'fifth', day: 5, title: 'Fifth night', sub: `Your usual range builds: ${Math.min(f.hrvNights, BASE.minNights)} of ${BASE.minNights} nights, then the briefing gives its status`, mins: '1 min', done: f.hrvNights >= 5, href: null, cta: null }
      : { id: 'fifth', day: 5, title: f.testTitle, sub: 'Second reading: see what moved', mins: '1 min', done: f.testDays >= 2, href: '#/today/checkin', cta: 'Take Today’s Reading ›' },
    { id: 'stack', day: 6, title: 'Your stack', sub: 'What you take, so doses join the day view', mins: '2 min', done: f.stackSet, href: '#/stack/builder', cta: 'Set Up My Stack ›' },
    { id: 'week', day: 7, title: 'Your first week', sub: `Day pairs so far: ${Math.min(leadMornings(f), PATTERN_MORNINGS)} of ${PATTERN_MORNINGS} mornings toward your first pattern`, mins: '1 min', done: !!f.seen.week, href: '#/today/first/7', cta: 'See My First Week ›' }
  ];
  return f.youth ? out.filter((s) => s.id !== 'stack') : out;
}

/** Today's step: the first one not done whose day has come and that has something to do. */
export function todayStep(steps: readonly Step[], day: number): Step | null {
  return steps.find((s) => !s.done && s.day <= day && s.href !== null) ?? null;
}

const num = (v: number): string => String(Number(v.toFixed(1)));

const cap = (t: string): string => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

/**
 * "17.3 ms above the value for 55–64, and 3.3 ms below the value at 25." (board 84). `same`: your age falls in the
 * band of 25, so one clause covers both. No verdict: which way is better is the category page's to say.
 */
export function vsLine(you: number, young: { value: number }, yours: { value: number; label: string } | null, unit: string, same = false): string {
  const u = unit ? ` ${unit}` : '';
  const one = (ref: number, at: string): string => {
    const d = you - ref;
    return Math.abs(d) < 0.05 ? `level with the value ${at}` : `${num(Math.abs(d))}${u} ${d > 0 ? 'above' : 'below'} the value ${at}`;
  };
  if (!yours) return `${cap(one(young.value, 'at 25'))}. Add your birth date in Profile for your age’s value.`;
  if (same) return `${cap(one(young.value, `at 25 and for your age, ${yours.label}`))}.`;
  return `${cap(one(yours.value, `for ${yours.label}`))}, and ${one(young.value, 'at 25')}.`;
}

/** Day 7's opening line: only what the week really holds. */
export function weekLine(f: WeekFacts): string {
  const parts = [`${leadMornings(f)} ${leadMornings(f) === 1 ? 'morning' : 'mornings'} logged`];
  if (f.first) parts.push('a first category filled');
  if (f.seen.age) parts.push('a first age comparison');
  const left = Math.max(PATTERN_MORNINGS - leadMornings(f), 0);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]!;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)}. ${left ? `Your first pattern line comes after ${PATTERN_MORNINGS} mornings: ${left} to go.` : 'Your first pattern line is on Day pairs.'}`;
}
