import { personalDb } from '../data/personal';
import { liveRows } from '../import/pipeline';
import type { QuickTest } from './polar';

/** The quick test's mornings so far (1.10.0-alpha.31): the days it was saved, and the best value. */
export interface TestDays {
  days: string[];
  best: number | null;
}

/** Days with a saved reading of the quick test's metric, from `since` on (a whole day each), and the best of all. */
export async function testDays(test: QuickTest, since?: string): Promise<TestDays> {
  const rows = liveRows(await personalDb().markerLogs.where('metric').equals(test.metric).toArray());
  const days = [...new Set(rows.map((r) => r.date.slice(0, 10)).filter((d) => !since || d >= since))].sort();
  const vals = rows.map((r) => r.value).filter((v) => Number.isFinite(v));
  const best = vals.length ? (test.higher ? Math.max(...vals) : Math.min(...vals)) : null;
  return { days, best };
}
