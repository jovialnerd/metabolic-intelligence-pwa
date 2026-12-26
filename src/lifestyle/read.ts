/**
 * Reads what the input adapter needs from this phone's personal database (DB 2). Nothing leaves the phone.
 * Kept apart from inputs.ts so the adapter stays pure and testable without a database.
 */
import { liveRows } from '../import/pipeline';
import { personalDb } from '../data/personal';
import { getSetting } from '../data/settings';
import { PROFILE_KEY, type Profile } from '../markers/profile';
import { planOf } from '../setup/polar';
import type { Setup } from '../setup/rules';
import { SETUP_KEY } from '../setup/setup';
import { defaultGoals, type AdapterData } from './inputs';
import { GOALS_KEY } from './playbook';

/** Older rows than this are never read: the longest window (DEXA, 2 years) plus room for the visceral-fat change. */
const LOOKBACK_DAYS = 3 * 365;

export async function readAdapterData(today: string): Promise<AdapterData> {
  const db = personalDb();
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10);
  const [logs, sessions, answers, height, profile, setup, goals] = await Promise.all([
    db.markerLogs.where('date').aboveOrEqual(from).toArray(),
    db.sessions.where('start').aboveOrEqual(from).toArray(),
    db.lifestyleAnswers.toArray(),
    // Height is typed once and may be older than the window.
    db.markerLogs.where('metric').equals('height').toArray(),
    getSetting<Profile>(PROFILE_KEY, {}),
    getSetting<Setup | null>(SETUP_KEY, null),
    getSetting<[string, string] | null>(GOALS_KEY, null)
  ]);
  const live = liveRows([...logs, ...height.filter((h) => h.date < from)]);
  return {
    today,
    birthDate: profile.birthDate ?? null,
    ageAt: profile.ageAt ?? null,
    // Your two goals (board 142) once chosen; until then the pair onboarding gives.
    goals: goals ?? defaultGoals(setup?.picks ?? [], setup ? planOf(setup).kind : null),
    logs: live.map((l) => ({ metric: l.metric, date: l.date, value: l.value, source: l.source, ...(l.id !== undefined ? { id: l.id } : {}) })),
    sessions: liveRows(sessions),
    answers
  };
}
