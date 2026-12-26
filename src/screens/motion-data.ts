import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Session, SleepStagesRow, WorkoutHrRow } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, shared } from '../data/settings';
import { liveRows } from '../import/pipeline';
import { loadSessions, useMarkerRows } from '../markers/data';
import { dayValues, oneSource } from '../today/baseline';
import { localDay } from '../ui/day';
import { sleepByMorning } from './history-data';

/** What the activity screens read (Phase 7, boards 117–121): one load, shared by Today, Week, Month and By Sport. */
export interface MotionData {
  today: string;
  /** When the app's Health Connect sync last finished (ISO), or null before the first one. */
  synced: string | null;
  /** Seconds asleep by morning, bedtime and waking (minutes from the night's midnight), one source as elsewhere. */
  asleep: Map<string, number>;
  bed: Map<string, number>;
  wake: Map<string, number>;
  sessions: Session[];
  curves: WorkoutHrRow[];
  stages: SleepStagesRow[];
}

export function useMotion(): MotionData | null {
  const rows = useMarkerRows();
  const [extra, setExtra] = useState<{ sessions: Session[]; curves: WorkoutHrRow[]; stages: SleepStagesRow[]; synced: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    const db = personalDb();
    void Promise.all([
      loadSessions(),
      shared('workoutHr', () => db.workoutHr.toArray()),
      shared('sleepStages', () => db.sleepStages.toArray()),
      // the sync's own record of its last run (src/app/hcsync.ts), read here without loading the sync
      getSetting<{ at: string; undone?: boolean } | null>('hc.lastSync', null)
    ]).then(([s, curves, stages, last]) => live && setExtra({ sessions: s.sessions, curves, stages, synced: last?.at ?? null }));
    return () => {
      live = false;
    };
  }, [dataVersion.value]);
  return useMemo(() => {
    if (!rows || !extra) return null;
    const live = liveRows(rows);
    const one = (metric: string) => dayValues(oneSource(live.filter((r) => r.metric === metric)));
    return {
      today: localDay(),
      asleep: sleepByMorning(live),
      bed: one('sleep_start'),
      wake: one('sleep_end'),
      ...extra
    };
  }, [rows, extra]);
}
