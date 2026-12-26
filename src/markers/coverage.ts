import type { MarkerLog } from '../data/db';
import type { DataPack } from '../data/pack-types';
import { metric } from '../metrics/registry';
import { isMeasured, nextStep, slots } from './categories';

export interface CoverageRow {
  id: number;
  name: string;
  best: string | null;
  measured: { label: string; value: string }[];
  missing: { name: string; tier: string | null }[];
  next: string;
}

/**
 * For each v08 marker category with graded ingredients: what you have measured and which of the category's markers
 * are still missing. Since 1.10.0-alpha.28 a marker is matched to the app's metrics by explicit ids
 * (src/markers/categories.ts), the same map Markers › Metabolism uses, so both count alike.
 */
export function coverage(pack: DataPack, latest: Map<string, MarkerLog>): CoverageRow[] {
  const graded = new Set(pack.rows.map((r) => r.categoryId));
  return pack.categories
    .filter((c) => graded.has(c.id))
    .map((c) => {
      const all = slots(c);
      const has = (m: string) => { const r = latest.get(m); return !!r && isMeasured(r); };
      const mine = [...new Set(all.flatMap((s) => s.metrics))].filter(has).map((m) => latest.get(m)!);
      const missing = all.filter((s) => !s.extra && !s.metrics.some(has)).map((s) => ({ name: s.name, tier: s.tier }));
      const step = nextStep(c, latest);
      const next = step
        ? step.charAt(0).toUpperCase() + step.slice(1)
        : !missing.length ? 'Covered' : missing.some((m) => m.tier === 'R' || m.tier === 'F') ? 'The rest are not recorded in the app yet' : 'Specialty tests only';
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
