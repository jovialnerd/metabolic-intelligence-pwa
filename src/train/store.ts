import { getSetting, setSetting, touch } from '../data/settings';
import type { MatchDay, WeekPattern } from './plan';

export interface RecoveryProtocol {
  id: string;
  name: string;
  /** Sessions a week you aim for. */
  perWeek: number;
  note?: string;
}

/** Recovery protocol names offered to add; targets and notes are yours to set. */
export const RECOVERY_PRESETS: { id: string; name: string }[] = [
  { id: 'sauna', name: 'Sauna' },
  { id: 'cold', name: 'Cold water' },
  { id: 'contrast', name: 'Contrast (sauna and cold)' },
  { id: 'strength', name: 'Strength' },
  { id: 'mobility', name: 'Mobility' },
  { id: 'massage', name: 'Massage or soft tissue' }
];

const K = { week: 'train.week', match: 'train.match', recovery: 'train.recovery', caffeine: (d: string) => `caffeine:${d}` };

export const loadWeek = () => getSetting<WeekPattern>(K.week, {});
export const saveWeek = async (w: WeekPattern) => { await setSetting(K.week, w); touch(); };
export const loadMatch = () => getSetting<MatchDay | null>(K.match, null);
export const saveMatch = async (m: MatchDay | null) => { await setSetting(K.match, m); touch(); };
export const loadRecovery = () => getSetting<RecoveryProtocol[]>(K.recovery, []);
export const saveRecovery = async (r: RecoveryProtocol[]) => { await setSetting(K.recovery, r); touch(); };
export const loadCaffeine = (date: string) => getSetting<number[]>(K.caffeine(date), []);
export const saveCaffeine = async (date: string, doses: number[]) => { await setSetting(K.caffeine(date), doses); touch(); };
