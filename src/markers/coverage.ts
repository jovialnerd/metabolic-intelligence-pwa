import type { MarkerLog } from '../data/db';
import type { DataPack } from '../data/pack-types';
import { METRICS, metric } from '../metrics/registry';

export interface CoverageRow {
  id: number;
  name: string;
  best: string | null;
  measured: { label: string; value: string }[];
  missing: { name: string; tier: string | null }[];
  next: string;
}

/**
 * For each v08 marker category with graded ingredients: what you have measured (real
 * values of metrics registered to that category) and which of the category's listed
 * markers are still missing. A listed marker counts as measured when its text names a
 * measured metric (label or alias), so the match is by name.
 */
export function coverage(pack: DataPack, latest: Map<string, MarkerLog>): CoverageRow[] {
  const graded = new Set(pack.rows.map((r) => r.categoryId));
  return pack.categories
    .filter((c) => graded.has(c.id))
    .map((c) => {
      const mine = [...latest.values()].filter((r) => !r.estimate && METRICS[r.metric]?.category === c.id);
      const names = mine.flatMap((r) => [metric(r.metric).label, ...(metric(r.metric).aliases ?? [])].map((x) => x.toLowerCase().replace(/[()]/g, '')));
      const missing = c.markers.filter((m) => !names.some((n) => n.length > 2 && m.name.toLowerCase().replace(/[()]/g, '').includes(n))).map((m) => ({ name: m.name, tier: m.tier }));
      const firstR = missing.find((m) => m.tier === 'R');
      const firstF = missing.find((m) => m.tier === 'F');
      const next = firstR ? `Add ${firstR.name.split(/[,(]/)[0]!.trim()} at the next draw` : firstF ? `Log ${firstF.name.split(/[,(]/)[0]!.trim()}` : missing.length ? 'Specialty tests only' : 'Covered';
      return {
        id: c.id,
        name: c.name,
        best: c.bestGrade,
        measured: mine.map((r) => ({ label: metric(r.metric).label, value: `${Number(r.value.toFixed(Math.min(metric(r.metric).decimals, 2)))} ${metric(r.metric).unit}` })),
        missing,
        next
      };
    })
    .sort((a, b) => (a.best ?? 'Z').localeCompare(b.best ?? 'Z') || a.id - b.id);
}
