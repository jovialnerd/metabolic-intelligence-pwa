import { signal } from '@preact/signals';
import { getSetting, setSetting, touch } from '../data/settings';
import type { Setup } from '../setup/rules';

/**
 * Edit Today › Your First Week (Nova, 24 December; 1.10.0-alpha.66): during the seven days after setup, two switches
 * for the first week's cards on Today, both on to start. `steps`: Your First Week (on day one, Your Blueprint, which
 * holds its place). `test`: the setup's daily test card (the Quick Jump Test, or the one the setup chose). The test
 * can still be logged from the check-in when its card is off. After the week the group goes; the week's screens stay
 * in You › Your First Week.
 */
export interface FirstWeekPrefs {
  steps: boolean;
  test: boolean;
}

export const FIRST_WEEK_KEY = 'today.firstweek';
export const FIRST_WEEK_DEFAULT: FirstWeekPrefs = { steps: true, test: true };

export const cleanFirstWeek = (v: unknown): FirstWeekPrefs => {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof FirstWeekPrefs, unknown>>;
  const b = (k: keyof FirstWeekPrefs) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : FIRST_WEEK_DEFAULT[k]);
  return { steps: b('steps'), test: b('test') };
};

export const firstWeekPrefs = signal<FirstWeekPrefs>(FIRST_WEEK_DEFAULT);

export async function loadFirstWeekPrefs(): Promise<FirstWeekPrefs> {
  const v = cleanFirstWeek(await getSetting<unknown>(FIRST_WEEK_KEY, null));
  firstWeekPrefs.value = v;
  return v;
}

export async function saveFirstWeekPrefs(v: FirstWeekPrefs): Promise<void> {
  await setSetting(FIRST_WEEK_KEY, v);
  firstWeekPrefs.value = v;
  touch();
}

/** A setup made only for coaching has no first-week test card and keeps its blueprint (board 82). */
export const coachOnlySetup = (s: Setup | null): boolean => !!s && s.picks.length > 0 && s.picks.every((g) => g === 'coach');
