import { useEffect, useState } from 'preact/hooks';
import type { MarkerLog } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, shared } from '../data/settings';
import { liveRows } from '../import/pipeline';
import { MATCH_METRIC, MINUTES_METRIC, RPE_METRIC } from './effort';

/**
 * Effort ratings typed here (session RPE and minutes, 1.10.0-alpha.36; the match tag, alpha.40), one shared read per
 * data version. Moved out of Workouts in 1.10.0-alpha.41 so Today So Far reads the same rows.
 */
export function useEffortLogs(): MarkerLog[] | null {
  const [logs, setLogs] = useState<MarkerLog[] | null>(null);
  useEffect(() => {
    void shared('effortLogs', () => personalDb().markerLogs.where('metric').anyOf([RPE_METRIC, MINUTES_METRIC, MATCH_METRIC]).toArray().then((rs) => liveRows(rs).filter((r) => r.source === 'self'))).then(setLogs);
  }, [dataVersion.value]);
  return logs;
}
