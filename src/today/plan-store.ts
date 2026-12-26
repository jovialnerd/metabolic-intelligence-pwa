import { useEffect, useState } from 'preact/hooks';
import { dataVersion, getSetting, setSetting, shared, touch } from '../data/settings';
import type { DayType, Weekday } from '../train/plan';
import { DEFAULT_ANCHORS, DEFAULT_FAST, DEFAULT_SESSION, type DayAnchors, type DayOverrides, type FastWindow, type SessionTime, type SlotId } from './dayplan';

/**
 * Day-plan settings, kept in the personal database (backed up with Export backup):
 * your day's anchors, session times per weekday, the optional rest-day eating window,
 * whether dashboard items show, your usual-meal notes and your per-day-type choices.
 * (Day types and match days are Train's: src/train/store.ts.)
 */
export interface PlanSettings {
  anchors: DayAnchors;
  sessions: Partial<Record<Weekday, SessionTime>>;
  fast: FastWindow;
  dashboard: boolean;
  meals: Partial<Record<DayType, Partial<Record<SlotId, string>>>>;
  overrides: Partial<Record<DayType, DayOverrides>>;
}

export const PLAN_DEFAULTS: PlanSettings = { anchors: DEFAULT_ANCHORS, sessions: {}, fast: DEFAULT_FAST, dashboard: true, meals: {}, overrides: {} };

const K: Record<keyof PlanSettings, string> = {
  anchors: 'plan.anchors',
  sessions: 'plan.sessions',
  fast: 'plan.fast',
  dashboard: 'plan.dashboard',
  meals: 'plan.meals',
  overrides: 'plan.overrides'
};

export async function loadPlanSettings(): Promise<PlanSettings> {
  const keys = Object.keys(K) as (keyof PlanSettings)[];
  const vals = await Promise.all(keys.map((k) => getSetting(K[k], PLAN_DEFAULTS[k])));
  return Object.fromEntries(keys.map((k, i) => [k, vals[i]])) as unknown as PlanSettings;
}

export async function savePlan<K2 extends keyof PlanSettings>(key: K2, value: PlanSettings[K2]): Promise<void> {
  await setSetting(K[key], value);
  touch();
}

export function sessionFor(s: PlanSettings, day: Weekday): SessionTime {
  return s.sessions[day] ?? DEFAULT_SESSION;
}

export function usePlanSettings(): PlanSettings & { ready: boolean } {
  const [s, setS] = useState<PlanSettings & { ready: boolean }>({ ...PLAN_DEFAULTS, ready: false });
  useEffect(() => {
    void shared('plan', loadPlanSettings).then((v) => setS({ ...v, ready: true }));
  }, [dataVersion.value]);
  return s;
}
