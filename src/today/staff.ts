import type { MarkerLog } from '../data/db';
import { formatDay } from '../markers/dates';
import { latestByMetric } from '../markers/latest';
import { METRICS } from '../metrics/registry';

/**
 * Staff cards (Phase 6, build C, 1.10.0-alpha.38; board 112). These are not guardrails: they always show and name no
 * cause. Ferritin under 35 µg/L (the athlete iron-depletion line in the AIS iron guidance, 2022), a routine lab value
 * outside the lab's own range, and a 7-day resting pulse under 40 (adults) or 50 (under 18) send you to your staff; the
 * pulse lines are design defaults for staff to confirm.
 */
export function staffItems(rows: readonly MarkerLog[], youth: boolean, pulse7: number | undefined): string[] {
  const latest = latestByMetric(rows.filter((r) => (r.tier === 'R' && r.source === 'lab') || r.metric === 'ferritin'));
  const out: string[] = [];
  const f = latest.get('ferritin');
  if (f && f.value < 35) out.push(`Ferritin ${Math.round(f.value)} µg/L, ${formatDay(f.date.slice(0, 10))}`);
  for (const r of latest.values()) {
    if (r.metric === 'ferritin') continue;
    const lo = r.refLow, hi = r.refHigh;
    if ((lo !== undefined && r.value < lo) || (hi !== undefined && r.value > hi)) {
      const m = METRICS[r.metric];
      const v = m ? Number(r.value.toFixed(m.decimals)) : r.value;
      out.push(`${m?.label ?? r.metric} ${v} ${m?.unit ?? r.unit}, outside the lab’s range (${formatDay(r.date.slice(0, 10))})`.replace('  ', ' '));
    }
  }
  if (pulse7 !== undefined && pulse7 < (youth ? 50 : 40)) out.push(`Resting pulse ${Math.round(pulse7)} over 7 days`);
  return out;
}

