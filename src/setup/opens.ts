import type { Goal, Setup } from './rules';
import type { Kind } from './polar';

/**
 * Where each screen opens (design Phase 4's "Where each screen opens", boards 86–89; 1.10.0-alpha.45): the first view
 * of Map, Map › Categories, Library, Plan › Training and Plan › Stack, by your main goal. Only the first view changes:
 * every tab stays, in the same place, one tap away, and an address that names a tab always opens that tab. Without a
 * setup (or with one kept from before onboarding) the app opens as it always did.
 *
 * The sport list (setup/polar.ts) stays out of the start-up bundle: an athlete's Training tab needs the main sport's
 * kind, which callers pass in (opensOf in setup/opens-of.ts looks it up); without it, `train` is null for an athlete.
 */

export type CatsOpen = 'direct' | 'lab' | 'home' | 'all';
export type TrainOpen = '' | 'rfd' | 'workouts' | 'recovery';
export type StackOpen = '' | 'timing' | 'audit';

export interface Opens {
  main: Goal | null;
  map: 'cap' | 'caps';
  cats: CatsOpen;
  library: 'ingredients' | 'evidence';
  /** Null for an athlete when the main sport's kind was not passed in. */
  train: TrainOpen | null;
  stack: StackOpen;
}

export const OPENS_DEFAULT: Opens = { main: null, map: 'caps', cats: 'all', library: 'ingredients', train: '', stack: '' };

/** A setup whose only pick is coach: the science view, apart from personal data (Phase 4, rule 5). */
export const coachOnly = (s: Pick<Setup, 'picks'> | null): boolean => !!s && s.picks.length > 0 && s.picks.every((g) => g === 'coach');

export function opensFor(s: Setup | null, kind?: Kind | 'longevity'): Opens {
  if (!s || s.kept || !s.picks.length) return OPENS_DEFAULT;
  const main = s.picks[0]!;
  if (main === 'coach') return { main, map: 'caps', cats: 'all', library: 'evidence', train: '', stack: 'audit' };
  if (main === 'longevity') return { main, map: 'cap', cats: 'lab', library: 'evidence', train: 'recovery', stack: 'audit' };
  if (main === 'everyday') return { main, map: 'cap', cats: 'home', library: 'ingredients', train: '', stack: '' };
  // athlete: Power, Workouts or Week, from the main sport's kind
  const train: TrainOpen | null = !kind ? null : kind === 'power' || kind === 'strength' ? 'rfd' : kind === 'endurance' ? 'workouts' : '';
  return { main, map: 'cap', cats: 'direct', library: 'ingredients', train, stack: 'timing' };
}

export const TRAIN_WORD: Record<TrainOpen, string> = { '': 'Week', rfd: 'Power', workouts: 'Workouts', recovery: 'Recovery' };
export const STACK_WORD: Record<StackOpen, string> = { '': 'Builder', timing: 'Timing', audit: 'Audit' };
export const CATS_WORD: Record<CatsOpen, string> = {
  direct: 'The categories behind your capacity, those that measure it first',
  lab: 'The categories behind your capacity, lab panels first',
  home: 'The categories behind your capacity, home tests first',
  all: 'All 32, by family'
};
