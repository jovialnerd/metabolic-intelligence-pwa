import { useEffect, useMemo, useState } from 'preact/hooks';
import type { CheckIn, MarkerLog, Session } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting } from '../data/settings';
import { TRAVEL_KEY, type Travel, type TravelLog } from '../today/travel';
import { liveRows } from '../import/pipeline';
import { useMarkerRows, useSessionsHr } from '../markers/data';
import type { ActionLog } from '../today/action-log';
import { readActionLog } from '../today/action-log-store';
import { dayValues, oneSource } from '../today/baseline';
import { statusParts, type StatusParts } from '../today/history';

export interface History {
  rows: MarkerLog[];
  sessions: Session[];
  /** Workouts with heart rate that wait for a heart-rate setting (1.10.0-alpha.41). */
  waiting: Session[];
  checkIns: CheckIn[];
  log: ActionLog;
  parts: StatusParts;
}

/** Everything the payoff card, Week, Month and Share read: your rows, workouts, check-ins and the action log. */
export function useHistory(): History | null {
  const rows = useMarkerRows();
  const s = useSessionsHr();
  const [extra, setExtra] = useState<{ checkIns: CheckIn[]; log: ActionLog; travel: Travel[] } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([personalDb().checkIns.toArray(), readActionLog(), getSetting<TravelLog>(TRAVEL_KEY, {})]).then(([c, log, t]) => live && setExtra({ checkIns: liveRows(c), log, travel: Object.values(t) }));
    return () => { live = false; };
  }, [dataVersion.value]);
  return useMemo(() => {
    if (!rows || !s || !extra) return null;
    const live = liveRows(rows);
    return { rows: live, sessions: s.sessions, waiting: s.waiting, checkIns: extra.checkIns, log: extra.log, parts: statusParts(live, s.sessions, extra.travel) };
  }, [rows, s, extra]);
}

/** Your sleep by morning (seconds), one source at a time as the briefing reads it. */
export function sleepByMorning(rows: readonly MarkerLog[]): Map<string, number> {
  return dayValues(oneSource(rows.filter((r) => r.metric === 'sleep_duration')));
}
