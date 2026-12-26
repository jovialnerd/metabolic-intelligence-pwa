import type { Goal, Setup } from './rules';
import { sportsOf, type DataHave } from './polar';

/**
 * Sample profiles for See It As (design board 91, 1.10.0-alpha.45): the design's presets, so a coach can preview how
 * the app sets itself up for each kind of person. They are examples, not people, and only ever read: a preview never
 * writes a setup or any data.
 */

export interface Sample {
  id: string;
  label: string;
  age: number;
  s: Setup;
}

const sample = (id: string, label: string, age: number, picks: Goal[], polar: string[], has: DataHave[]): Sample => ({
  id,
  label,
  age,
  s: { v: 1, picks, tags: {}, polar, sports: sportsOf(polar), has, matchSport: {}, science: true, at: '' }
});

export const SAMPLES: readonly Sample[] = [
  sample('court', 'Volleyball, 55 · watch', 55, ['athlete', 'longevity'], ['beach-volley', 'strength-training', 'walking'], ['watch']),
  sample('runner', 'Runner, 42 · watch', 42, ['athlete'], ['running', 'strength-training'], ['watch']),
  sample('padel', 'Padel and gym, 36 · scale', 36, ['athlete', 'everyday'], ['padel', 'strength-training', 'high-intensity-interval-training'], ['scale']),
  sample('longevity', 'Longevity, 62 · labs and watch', 62, ['longevity'], ['walking', 'yoga'], ['labs', 'watch']),
  sample('everyday', 'Everyday energy, 55 · no device', 55, ['everyday'], ['walking'], []),
  sample('yoga', 'Yoga, 47 · no device', 47, ['everyday', 'longevity'], ['yoga', 'walking'], [])
];

export const sampleById = (id: string): Sample | undefined => SAMPLES.find((x) => x.id === id);

/** The first sample whose main goal is this one: Playbooks by Profile's rows open it. */
export const sampleFor = (g: Goal): Sample | undefined => SAMPLES.find((x) => x.s.picks[0] === g);
