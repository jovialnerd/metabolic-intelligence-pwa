import { getSetting, setSetting, touch } from '../data/settings';
import { FOCUS_DEFAULT, FOCUS_KEY, saveFocus, type FocusCard } from '../today/focus';
import type { DayAnchors } from '../today/dayplan';
import { loadPlanSettings, savePlan } from '../today/plan-store';
import { loadWeek, saveWeek } from '../train/store';
import type { WeekPattern } from '../train/plan';
import type { Setup } from './rules';
import { SCIENCE_KEY, SETUP_KEY, saveSetup, setScience } from './setup';

/**
 * The setup you had before you last ran onboarding again (1.10.0-alpha.25): what it set and nothing else, so Settings ›
 * Your setup can go back to it. Your values, workouts, check-ins, doses, stack and imports are never part of a setup:
 * running onboarding again or going back leaves them as they are. Profile facts (birth date, sex) are yours, not the
 * setup's, and stay too. A backup carries it like any setting.
 */
export const PREVIOUS_KEY = 'setup.previous';

export interface PreviousSetup {
  v: 1;
  setup: Setup;
  /** null: My Focus had never been changed, so it showed the app's default cards. */
  focus: FocusCard[] | null;
  week: WeekPattern;
  anchors: DayAnchors;
  science: boolean;
  /** When this was put aside (ISO). */
  savedAt: string;
}

/** What onboarding sets, as it is now. null before any setup exists. */
export async function currentSetup(): Promise<PreviousSetup | null> {
  const s = await getSetting<Setup | null>(SETUP_KEY, null);
  if (!s) return null;
  const [focus, week, plan, science] = await Promise.all([
    getSetting<FocusCard[] | null>(FOCUS_KEY, null),
    loadWeek(),
    loadPlanSettings(),
    getSetting<boolean | null>(SCIENCE_KEY, null)
  ]);
  return { v: 1, setup: s, focus, week, anchors: plan.anchors, science: science ?? true, savedAt: new Date().toISOString() };
}

export const loadPrevious = () => getSetting<PreviousSetup | null>(PREVIOUS_KEY, null);

/** Puts the setup as it is now aside, before onboarding runs again. */
export async function keepPrevious(): Promise<void> {
  const now = await currentSetup();
  if (now) await setSetting(PREVIOUS_KEY, now);
}

/**
 * Goes back to the previous setup, and keeps the one you leave as the previous, so a second tap returns to it.
 * Writes only what a setup holds.
 */
export async function goBack(): Promise<PreviousSetup | null> {
  const prev = await loadPrevious();
  if (!prev) return null;
  const now = await currentSetup();
  await saveWeek(prev.week);
  await savePlan('anchors', prev.anchors);
  await saveFocus(prev.focus ?? FOCUS_DEFAULT.slice());
  await setScience(prev.science);
  await saveSetup(prev.setup);
  if (now) await setSetting(PREVIOUS_KEY, now);
  touch();
  return prev;
}
