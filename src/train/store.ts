import { getSetting, setSetting, touch } from '../data/settings';
import { normalizeDays, sortMatches, type DayFor, type DayType, type MatchDay, type WeekPattern } from './plan';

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
/** Staging builds (lifestyle phase 4, board 153): altitude or low-oxygen training, the workbook's T3, joins the list. */
export const LIFESTYLE_RECOVERY_PRESETS: { id: string; name: string }[] = [{ id: 'altitude', name: 'Altitude' }];

const K = {
  week: 'train.week',
  /** Before v1.6.1: one match. Read when the list is not there yet. */
  match: 'train.match',
  matches: 'train.matches',
  /** A day type set for one date from Today (kept under its v1.6.0 key). */
  dayFor: 'plan.dayFor',
  recovery: 'train.recovery',
  caffeine: (d: string) => `caffeine:${d}`
};

export const loadWeek = () => getSetting<WeekPattern>(K.week, {});
export const saveWeek = async (w: WeekPattern) => { await setSetting(K.week, w); touch(); };
export const loadRecovery = () => getSetting<RecoveryProtocol[]>(K.recovery, []);
export const saveRecovery = async (r: RecoveryProtocol[]) => { await setSetting(K.recovery, r); touch(); };
export const loadCaffeine = (date: string) => getSetting<number[]>(K.caffeine(date), []);
export const saveCaffeine = async (date: string, doses: number[]) => { await setSetting(K.caffeine(date), doses); touch(); };

async function rawMatches(): Promise<MatchDay[]> {
  const list = await getSetting<MatchDay[] | null>(K.matches, null);
  if (list) return list;
  const one = await getSetting<MatchDay | null>(K.match, null);
  return one ? [one] : [];
}

export interface TrainSettings {
  week: WeekPattern;
  matches: MatchDay[];
  dayFor: DayFor | null;
  recovery: RecoveryProtocol[];
}

/** Everything Train keeps, as every screen reads it (one shared read per data change). */
export async function loadTrain(): Promise<TrainSettings> {
  const [week, matches, dayFor, recovery] = await Promise.all([loadWeek(), rawMatches(), getSetting<DayFor | null>(K.dayFor, null), loadRecovery()]);
  return { week, recovery, ...normalizeDays(matches, dayFor) };
}

async function writeDays(matches: MatchDay[], dayFor: DayFor | null): Promise<void> {
  await setSetting(K.matches, sortMatches(matches));
  await setSetting(K.dayFor, dayFor);
  touch();
}

/** Saves a match (replacing the one on `replaces` when its date moved); a training or rest change for that date gives way. */
export async function upsertMatch(m: MatchDay, replaces?: string): Promise<void> {
  const t = await loadTrain();
  const matches = t.matches.filter((x) => x.date !== m.date && x.date !== replaces);
  await writeDays([...matches, m], t.dayFor?.date === m.date ? null : t.dayFor);
}

export async function removeMatch(date: string): Promise<void> {
  const t = await loadTrain();
  await writeDays(t.matches.filter((x) => x.date !== date), t.dayFor);
}

/**
 * Today's "Change day type": Match saves a match for the date (keeping a first serve already set),
 * Training or Rest sets the day and removes that date's match, null goes back to the usual week.
 */
export async function setDayType(date: string, type: DayType | null): Promise<void> {
  const t = await loadTrain();
  const others = t.matches.filter((x) => x.date !== date);
  const dayFor = t.dayFor?.date === date ? null : t.dayFor;
  if (type === 'match') {
    const had = t.matches.find((x) => x.date === date);
    await writeDays([...others, had ?? { date, firstServe: '10:00' }], dayFor);
  } else await writeDays(others, type ? { date, type } : dayFor);
}

/** Once at start: a match set from Today in v1.6.0, or the single match of earlier versions, moves to the match list. */
export async function migrateDays(): Promise<void> {
  const [list, one, dayFor] = await Promise.all([getSetting<MatchDay[] | null>(K.matches, null), getSetting<MatchDay | null>(K.match, null), getSetting<DayFor | null>(K.dayFor, null)]);
  if (dayFor?.type !== 'match' && (list || !one)) return; // nothing to move
  const t = await loadTrain();
  await setSetting(K.matches, t.matches);
  await setSetting(K.dayFor, t.dayFor);
}
