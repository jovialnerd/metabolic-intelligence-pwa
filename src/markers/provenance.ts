import type { MarkerLog } from '../data/db';
import { daysBetween, formatDay, isUndated } from './dates';
import { inputSourceOf } from './inputs';
import { history } from './latest';

/**
 * Provenance and freshness (navigation build 3, 1.10.0-alpha.43; design boards 95 and 96): where a value came from,
 * how many readings there are, when the last one was, and whether a new one is due. Due dates come from the Inputs
 * hub's "due after" days for the row's source (watch 2 days, scale 10, labs 122, DEXA 365, diet 14); field tests and
 * check-in answers have no due date, so only their age is shown.
 */

export type FreshStatus = 'fresh' | 'due' | 'overdue' | 'undated' | 'estimate' | 'any';

export interface Freshness {
  status: FreshStatus;
  /** "due again in 12 days", "due now", "overdue", "undated", "an estimate", or "" where nothing is ever due. */
  text: string;
}

export interface Provenance {
  metric: string;
  /** "Lab results, LifeLabs", "Polar watch via Health Connect", "Typed by you"… */
  source: string;
  count: number;
  last: string;
  /** "today", "yesterday", "3 days ago", or the day. */
  when: string;
  fresh: Freshness;
}

const OTHER_APP: [RegExp, string][] = [[/^com\.fitbit\./, 'Fitbit'], [/^com\.android\.healthconnect\.phone/, 'The phone’s own tracking']];

/** Where a stored row came from, in words. */
export function sourceWords(r: MarkerLog): string {
  const hc = r.externalId?.startsWith('hc:') ? ' via Health Connect' : '';
  switch (r.source) {
    case 'polar': return `Polar watch${hc}`;
    case 'withings': return `Withings scale${hc}`;
    case 'lab': return r.lab ? `Lab results, ${r.lab}` : 'Lab results';
    case 'dexa': return 'DEXA scan';
    case 'diet': return 'Your usual diet';
    case 'dashboard': return 'Your BioAge dashboard';
    case 'self': return 'Typed by you';
    case 'morning': return 'Morning check-in';
    case 'weekly': return 'Weekly check';
    case 'effort': return 'Workout effort';
    case 'health-connect':
    case 'hcexport': return 'Health Connect';
  }
  if (hc) return `${OTHER_APP.find(([re]) => re.test(r.source))?.[1] ?? 'Another app'}${hc}`;
  return r.source ? r.source.charAt(0).toUpperCase() + r.source.slice(1) : 'Unknown source';
}

/** "today", "yesterday", "3 days ago" within a week; the day after that; "undated" for the dashboard's values. */
export function whenText(date: string, today: string): string {
  if (isUndated(date)) return 'undated';
  const d = daysBetween(date, today);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  return formatDay(date);
}

/** Whether a new reading is due, from the source's "due after" days. */
export function freshness(r: MarkerLog, today: string): Freshness {
  if (r.estimate) return { status: 'estimate', text: 'an estimate' };
  if (isUndated(r.date)) return { status: 'undated', text: 'undated' };
  const src = inputSourceOf(r);
  if (!src) return { status: 'any', text: '' };
  const age = daysBetween(r.date, today);
  if (age > 2 * src.dueDays) return { status: 'overdue', text: 'overdue' };
  if (age >= src.dueDays) return { status: 'due', text: 'due now' };
  const left = src.dueDays - age;
  return { status: 'fresh', text: `due again in ${left} day${left === 1 ? '' : 's'}` };
}

/** One metric's provenance from all stored rows, or null when it has no live reading. */
export function provenance(rows: MarkerLog[], metric: string, today: string): Provenance | null {
  const h = history(rows, metric);
  const last = h[0];
  if (!last) return null;
  return { metric, source: sourceWords(last), count: h.length, last: last.date, when: whenText(last.date, today), fresh: freshness(last, today) };
}

/** "Lab results, LifeLabs · 3 readings · last 12 Mar 2026 · due again in 40 days". */
export function provenanceText(pv: Provenance): string {
  // no source words on screens (Nova, 24 December; 1.10.0-alpha.67): the count, the last date and how fresh
  return [`${pv.count} reading${pv.count === 1 ? '' : 's'}`, pv.when === 'undated' ? 'undated' : `last ${pv.when}`, pv.fresh.text].filter(Boolean).join(' · ');
}
