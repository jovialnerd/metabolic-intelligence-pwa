import type { MarkerLog } from '../data/db';
import type { ActiveItem } from '../stack/active';
import { metric } from '../metrics/registry';

export interface MarkerFlag {
  metric: string;
  text: string;
}

/**
 * Points to discuss with a clinician, never a diagnosis:
 * - a value outside the reference range the lab printed for it;
 * - creatine in the active stack with a creatinine-based eGFR under 90: creatine raises
 *   blood creatinine, so the eGFR reads low; v08 category 14 recommends eGFR from
 *   creatinine and cystatin C.
 */
export function markerFlags(latest: Map<string, MarkerLog>, stack: ActiveItem[]): MarkerFlag[] {
  const out: MarkerFlag[] = [];
  for (const r of latest.values()) {
    const m = metric(r.metric);
    const n = (x: number) => Number(x.toFixed(m.decimals));
    if (r.refHigh !== undefined && r.value > r.refHigh) out.push({ metric: r.metric, text: `${m.label} ${n(r.value)} ${m.unit} is above the lab’s range (to ${n(r.refHigh)}).` });
    else if (r.refLow !== undefined && r.value < r.refLow) out.push({ metric: r.metric, text: `${m.label} ${n(r.value)} ${m.unit} is below the lab’s range (from ${n(r.refLow)}).` });
  }
  const egfr = latest.get('egfr');
  const onCreatine = stack.some((i) => /creatine/i.test(i.ingredient.name));
  if (egfr && egfr.value < 90 && onCreatine) {
    out.push({ metric: 'egfr', text: `eGFR ${Math.round(egfr.value)} while taking creatine: creatine raises blood creatinine, so a creatinine-based eGFR reads low. Ask about an eGFR with cystatin C (Kidney, category 14).` });
  }
  return out;
}

