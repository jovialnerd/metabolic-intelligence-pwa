import type { CheckIn, MarkerLog, Session } from '../data/db';
import { liveRows } from '../import/pipeline';
import { MINUTES_METRIC, perceivedLoad, ratingOf, RPE_METRIC } from '../train/effort';
import { briefing, type Briefing, type StatusInput } from './status';
import type { Travel } from './travel';

/**
 * The briefing's inputs for any morning (Phase 6, build D, 1.10.0-alpha.39): the same rows Today reads, so a past
 * morning's status in the weekly review, the payoff card, Week, Month and a shared summary is the one Today showed.
 */
export type StatusParts = Omit<StatusInput, 'day' | 'unwell' | 'symptoms' | 'under18'>;

export function statusParts(rows: readonly MarkerLog[], sessions: readonly Session[], travel: readonly Travel[] = []): StatusParts {
  const live = liveRows([...rows]);
  const of = (m: string) => live.filter((r) => r.metric === m);
  const logs = live.filter((r) => (r.metric === RPE_METRIC || r.metric === MINUTES_METRIC) && r.source === 'self');
  const kept = liveRows([...sessions]).filter((x) => !x.removed);
  const efforts = kept.flatMap((x) => {
    const r = ratingOf(x, logs);
    return r ? [{ day: x.start.slice(0, 10), rpe: r.rpe, load: perceivedLoad(r) }] : [];
  });
  return {
    hrv: of('hrv_rmssd_night'),
    pulse: of('hr_night'),
    sleep: of('sleep_duration'),
    checkin: live.filter((r) => r.metric === 'energy' || r.metric === 'soreness' || r.metric === 'joints' || r.metric === 'stress'),
    efforts,
    sessions: kept.filter((s) => s.source !== 'self'),
    travel
  };
}

/** The latest morning check-in of a day (not the weekly health check). */
export function checkInOn(checkIns: readonly CheckIn[], day: string): CheckIn | undefined {
  return liveRows([...checkIns]).filter((c) => c.date === day && c.source !== 'weekly').sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
}

/** A morning's briefing; with the check-ins, feeling unwell counts as it did on Today. */
export function briefingOn(parts: StatusParts, day: string, opts: { checkIns?: readonly CheckIn[]; under18?: boolean } = {}): Briefing {
  const c = opts.checkIns ? checkInOn(opts.checkIns, day) : undefined;
  return briefing({ ...parts, day, ...(opts.under18 ? { under18: true } : {}), ...(c?.unwell !== undefined ? { unwell: c.unwell } : {}), ...(c?.symptoms?.length ? { symptoms: c.symptoms } : {}) });
}
