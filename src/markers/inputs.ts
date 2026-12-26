import type { MarkerLog, Session, StackItem } from '../data/db';
import { daysBetween, isUndated } from './dates';

export type InputStatus = 'fresh' | 'due' | 'overdue' | 'undated' | 'estimates' | 'none' | 'defaults';

export interface InputSource {
  id: string;
  name: string;
  what: string;
  /** Days after the last update when a new one is due. */
  dueDays: number;
  enter: [label: string, href: string];
  /** The file it can come from; none for a reading typed from a device's screen (the skin AGE reading). */
  csv?: [label: string, href: string];
}

/** The input sources of the Inputs hub (design board "Sources"; the skin AGE reading from 1.10.0-alpha.75, board 177). */
export const INPUT_SOURCES: InputSource[] = [
  { id: 'polar', name: 'Polar watch · daily', what: 'HRV, resting HR, sleep, workouts', dueDays: 2, enter: ['Morning check-in', '#/today/checkin'], csv: ['Polar export', '#/markers/import'] },
  { id: 'withings', name: 'Withings Body Scan · weekly', what: 'Weight, fat, muscle, bone, PWV, BP', dueDays: 10, enter: ['New reading', '#/markers/profile/body'], csv: ['Withings export', '#/markers/import'] },
  { id: 'labs', name: 'Lab results · each blood draw', what: 'PhenoAge 9, KDM 10, lipids, kidney, hormones', dueDays: 122, enter: ['New lab panel', '#/markers/lab'], csv: ['labs.csv', '#/markers/import'] },
  { id: 'dexa', name: 'DEXA · each scan', what: 'BMD, T-score, lean mass, VAT, height', dueDays: 365, enter: ['New scan', '#/markers/profile/dexa'], csv: ['dexa.csv', '#/markers/import'] },
  { id: 'nutrition', name: 'Nutrition · 7-day average', what: 'kcal, macros, fibre, omega-3, Mg, Zn, C, Se', dueDays: 14, enter: ['Edit averages', '#/markers/profile/diet'], csv: ['nutrition.csv', '#/markers/import'] },
  { id: 'supplements', name: 'Supplements · on every change', what: 'Dose, window, start and stop dates', dueDays: 30, enter: ['Stack', '#/stack/builder'], csv: ['stack.csv', '#/markers/import'] },
  { id: 'skinage', name: 'Skin AGE reading · once a year', what: 'AGE Reader on the inner forearm, three readings', dueDays: 365, enter: ['New reading', '#/markers/skinage'] }
];

/**
 * A row another app wrote to Health Connect (1.10.0-alpha.21: one source for each kind). Its watch data counts with
 * the watch, its body readings with the scale, so every screen counts them the same way.
 */
const otherApp = (r: { source: string; externalId?: string }) => !!r.externalId?.startsWith('hc:') && r.source !== 'polar' && r.source !== 'withings';
const BODY_METRICS = new Set(['weight', 'bone_mass', 'body_water', 'fat_free_mass', 'fat_pct', 'bmr', 'hr_scale', 'bp_systolic', 'bp_diastolic']);

/** Body readings from a scale: Withings', or another app's chosen in Health Connect. */
export const scaleRow = (r: MarkerLog): boolean => r.source === 'withings' || (otherApp(r) && BODY_METRICS.has(r.metric));

/** Readings from the watch: Polar's, or another app's chosen in Health Connect. */
export const watchRow = (r: MarkerLog): boolean => r.source === 'polar' || (otherApp(r) && !BODY_METRICS.has(r.metric));

/** Workouts from the watch: Polar's, or another app's chosen in Health Connect. */
export const watchSession = (s: Session): boolean => s.source === 'polar' || otherApp(s);

/** Which stored rows belong to which input source. */
function belongs(id: string, r: MarkerLog): boolean {
  switch (id) {
    case 'polar': return watchRow(r);
    case 'withings': return r.source === 'withings' || (otherApp(r) && BODY_METRICS.has(r.metric)) || (r.source === 'dashboard' && r.tier === 'F' && !r.metric.startsWith('diet_'));
    case 'labs': return r.source === 'lab' || (r.source === 'dashboard' && r.tier === 'R');
    case 'dexa': return r.metric.startsWith('dexa_');
    case 'nutrition': return r.metric.startsWith('diet_');
    case 'skinage': return r.metric === 'skin_af';
    default: return false;
  }
}

/** The Inputs hub source a stored row counts with, or null (field tests, check-ins and effort are typed in the app). */
export function inputSourceOf(r: MarkerLog): InputSource | null {
  return INPUT_SOURCES.find((s) => s.id !== 'supplements' && belongs(s.id, r)) ?? null;
}

export interface SourceState { status: InputStatus; last: string | null; count: number }

export function sourceState(src: InputSource, rows: MarkerLog[], sessions: Session[], stack: StackItem[], today: string): SourceState {
  let dates: string[];
  let estimatesOnly = false;
  if (src.id === 'supplements') dates = stack.map((s) => s.effectiveDate);
  else {
    const mine = rows.filter((r) => belongs(src.id, r));
    estimatesOnly = mine.length > 0 && mine.every((r) => r.estimate);
    dates = mine.map((r) => r.date);
    if (src.id === 'polar') dates.push(...sessions.filter(watchSession).map((s) => s.start));
  }
  const count = dates.length;
  if (!count) return { status: src.id === 'supplements' ? 'defaults' : 'none', last: null, count };
  if (estimatesOnly) return { status: 'estimates', last: null, count };
  const dated = dates.filter((d) => !isUndated(d));
  if (!dated.length) return { status: 'undated', last: null, count };
  const last = dated.reduce((a, d) => (d > a ? d : a)).slice(0, 10);
  const age = daysBetween(last, today);
  return { status: age <= src.dueDays ? 'fresh' : age <= 2 * src.dueDays ? 'due' : 'overdue', last, count };
}

export const STATUS_LABEL: Record<InputStatus, [string, string]> = {
  fresh: ['FRESH', 'pill--ok'],
  due: ['CHECK', 'pill--warn'],
  overdue: ['OVERDUE', 'pill--alert'],
  undated: ['UNDATED', 'pill--warn'],
  estimates: ['ESTIMATES ONLY', 'pill--warn'],
  none: ['NONE YET', 'pill--grey'],
  defaults: ['V08 DOSES', 'pill--info']
};
