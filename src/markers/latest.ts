import type { MarkerLog } from '../data/db';
import { liveRows } from '../import/pipeline';

const newer = (a: MarkerLog, b: MarkerLog) => a.date > b.date || (a.date === b.date && (a.id ?? 0) > (b.id ?? 0));

/** Current row per metric: the latest live row by date (undated rows lose to any dated one). */
export function latestByMetric(rows: MarkerLog[]): Map<string, MarkerLog> {
  const out = new Map<string, MarkerLog>();
  for (const r of liveRows(rows)) {
    const cur = out.get(r.metric);
    if (!cur || newer(r, cur)) out.set(r.metric, r);
  }
  return out;
}

/** Live rows of one metric, newest first. */
export function history(rows: MarkerLog[], metric: string): MarkerLog[] {
  return liveRows(rows.filter((r) => r.metric === metric)).sort((a, b) => (newer(a, b) ? -1 : 1));
}
