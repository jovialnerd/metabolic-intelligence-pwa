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
  csv: [label: string, href: string];
}

/** The six input sources of the Inputs hub (design board "Sources"). */
export const INPUT_SOURCES: InputSource[] = [
  { id: 'polar', name: 'Polar watch · daily', what: 'HRV, resting HR, sleep, workouts', dueDays: 2, enter: ['Morning check-in', '#/today/checkin'], csv: ['Polar export', '#/markers/import'] },
  { id: 'withings', name: 'Withings Body Scan · weekly', what: 'Weight, fat, muscle, bone, PWV, BP', dueDays: 10, enter: ['New reading', '#/markers/profile/body'], csv: ['Withings export', '#/markers/import'] },
  { id: 'labs', name: 'Lab results · each blood draw', what: 'PhenoAge 9, KDM 10, lipids, kidney, hormones', dueDays: 122, enter: ['New lab panel', '#/markers/lab'], csv: ['labs.csv', '#/markers/import'] },
  { id: 'dexa', name: 'DEXA · each scan', what: 'BMD, T-score, lean mass, VAT', dueDays: 365, enter: ['New scan', '#/markers/profile/dexa'], csv: ['dexa.csv', '#/markers/import'] },
  { id: 'nutrition', name: 'Nutrition · 7-day average', what: 'kcal, macros, fibre, omega-3, Mg, Zn, C, Se', dueDays: 14, enter: ['Edit averages', '#/markers/profile/diet'], csv: ['nutrition.csv', '#/markers/import'] },
  { id: 'supplements', name: 'Supplements · on every change', what: 'Dose, window, start and stop dates', dueDays: 30, enter: ['Stack', '#/stack'], csv: ['Old dashboard', '#/markers/import/dashboard'] }
];

/** Which stored rows belong to which input source. */
function belongs(id: string, r: MarkerLog): boolean {
  switch (id) {
    case 'polar': return r.source === 'polar';
    case 'withings': return r.source === 'withings' || (r.source === 'dashboard' && r.tier === 'F' && !r.metric.startsWith('diet_'));
    case 'labs': return r.source === 'lab' || (r.source === 'dashboard' && r.tier === 'R');
    case 'dexa': return r.metric.startsWith('dexa_');
    case 'nutrition': return r.metric.startsWith('diet_');
    default: return false;
  }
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
    if (src.id === 'polar') dates.push(...sessions.filter((s) => s.source === 'polar').map((s) => s.start));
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
