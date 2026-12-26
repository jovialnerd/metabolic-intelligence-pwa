import type { Goal } from './rules';
import type { DataHave, Plan } from './polar';

/**
 * What the blueprint (design board 75), My Focus's first days (board 76) and the check-in's quick test (board 78)
 * say, from the three onboarding steps (1.10.0-alpha.31). Plain functions, so the wording is tested once.
 */

/**
 * The first three bars: the metric's plain name, and how it is measured so the bars compare. The key is the
 * reference onboarding picks (its id is a science reference's id). `metrics` repeats the
 * reference's metrics so My Focus's first week can tell whether a reading exists without loading the science pack; a
 * unit test keeps the two the same (1.10.0-alpha.49).
 */
export const FIRST_BARS: Record<string, { metric: string; why: string; metrics: readonly string[] }> = {
  sts30: { metric: 'Chair stands in 30 s', why: 'A 45 cm chair without arms, arms crossed, a full stand and a full sit each time.', metrics: ['sts_30s'] },
  rmssd: { metric: 'Overnight HRV', why: 'The study measured 5 minutes lying down; a watch measures overnight, so the two are close relatives, not the same test.', metrics: ['rmssd_supine', 'hrv_rmssd_night'] },
  hrsupine: { metric: 'Resting heart rate', why: 'Take yours the same way each morning, before you get up.', metrics: ['hr_supine'] },
  glucose: { metric: 'Fasting glucose', why: 'Fasting, from your lab panel.', metrics: ['glucose'] },
  sls: { metric: 'Single-leg balance, eyes closed', why: 'Best of 3 tries, eyes closed, arms crossed.', metrics: ['single_leg_stance_ec'] }
};

/** Each goal in two or three words (board 75's "Leads My Focus"). */
export const GOAL_SHORT: Record<Goal, string> = { athlete: 'Sport', longevity: 'Biomarkers and ageing', everyday: 'Energy and fitness', coach: 'Coaching' };

/** Which of the three headlines (boards 68, 69 and 71) the hero card uses for each main goal. */
const GOAL_HEAD: Record<Goal, 'map' | 'pairs' | 'context'> = { athlete: 'pairs', longevity: 'map', everyday: 'context', coach: 'map' };

/** A capacity's name without its brackets, as the map and the hero chips show it. */
export function capShort(name: string): string {
  return name === 'Muscle Protein Synthesis' ? 'Muscle Protein' : name.replace(/\s*\(.*\)$/, '');
}

/**
 * What day pairs line up (decided 2026-12-20, 1.10.0-alpha.47): a daily measure, morning HRV with a watch, otherwise
 * energy; jump height joins on test days for a jumping sport, since Phase 6 moved the quick jump to Monday and Thursday.
 */
export function pairMeasure(plan: Plan, has: readonly DataHave[]): string {
  const lead = has.includes('watch') ? 'morning HRV' : 'energy';
  return plan.rule.test === 'jump' ? `${lead}, with jump height on test days,` : lead;
}

const andList = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''));

export interface Headline {
  kick: string;
  head: string;
  how: string;
}

/** The hero card's words: the welcome headline that fits the main goal, made specific with the answers. */
export function headline(plan: Plan, has: readonly DataHave[], age: number | null, cap: { name: string; cats: number }): Headline {
  const ageWords = age !== null ? `age ${age}` : 'your age';
  const kind = GOAL_HEAD[plan.main];
  if (kind === 'map') {
    const list = andList([has.includes('labs') && 'blood panel', has.includes('watch') && 'HRV', has.includes('scale') && 'weigh-ins', plan.test.title.toLowerCase()].filter((x): x is string => !!x));
    return {
      kick: 'Health isn’t a collection of random numbers.',
      head: 'We connect your biomarkers to your real-world physiology, translating complex cellular science into evidence-based, actionable clarity.',
      how: `Understand the interconnected biological drivers behind your energy, recovery, and long-term vitality. Your ${list} feed one map; yours starts with ${cap.name}, fed by ${cap.cats} biomarker categories.`
    };
  }
  if (kind === 'pairs') {
    return {
      kick: 'A single morning rarely tells the whole story.',
      head: `We line up yesterday’s sleep, fuel and recovery with today’s ${plan.rule.word}, hence the patterns in your own data become visible and testable.`,
      how: `Your two-minute morning check-in and ${plan.test.short} sit beside what you ate, took and slept the day before. After 14 mornings you see which conditions came before your best days: patterns to test, not proof. Every marker also stands beside its reference values for ${ageWords}.`
    };
  }
  const own = [has.includes('watch') && 'your watch through Health Connect', has.includes('scale') && 'your scale', has.includes('labs') && 'your lab panel'].filter((x): x is string => !!x);
  return {
    kick: 'A value means little without context.',
    head: 'Each value is placed beside published scientific reference data for age 25 and the corresponding age, showing where it stands along with the studies behind it.',
    how: `${own.length ? `Start with what you already have: ${own.join(', ')}.` : `No device needed to start: ${plan.test.short} is enough.`} Each value is filed into its biomarker category and shown as three bars: the reference at 25, yours, and the reference for ${ageWords}. Every reference names its study, population and method.`
  };
}

/** The best of the tries typed, as numbers; blank boxes are left out. A resting pulse has one box. */
export function bestOf(values: readonly number[], higher: boolean): number | null {
  const ok = values.filter((v) => Number.isFinite(v));
  if (!ok.length) return null;
  return higher ? Math.max(...ok) : Math.min(...ok);
}
