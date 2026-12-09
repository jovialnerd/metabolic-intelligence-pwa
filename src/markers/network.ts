import type { JsValue } from '../legacy/js-literal';
import { MEASURABLE, SPECIALTY, UNMEASURED, type SystemDef } from './systems';

export type Group = 'M' | 'S' | 'X';
export const NODES: (SystemDef & { group: Group })[] = [
  ...MEASURABLE.map((s) => ({ ...s, group: 'M' as const })),
  ...SPECIALTY.map((s) => ({ ...s, group: 'S' as const })),
  ...UNMEASURED.map((s) => ({ ...s, group: 'X' as const }))
];

/** v08 marker category for each system (design board "Network"). */
export const SYSTEM_CATEGORY: Record<string, number> = {
  nfkb: 3, mito: 23, ampk: 1, pi3k: 28, mtor: 27, hormones: 2, hif: 29, calcium: 22, redox: 30, nrf2: 30,
  nad: 9, epigenome: 19, telomeres: 19, p53: 31, mapk: 10, autophagy: 9, ups: 9, upr: 9, foxo: 9, sirtuins: 9
};

/**
 * Ids the dashboard's AGING_DATA uses for systems its SYSTEMS list names differently, and
 * "ddr" (DNA damage response), which belongs to p53 / DNA repair.
 */
const ALIAS: Record<string, string> = { mito_dynamics: 'mito', pi3k_akt: 'pi3k', ddr: 'p53' };

export interface Links {
  edges: [from: string, to: string][];
  inbound: Map<string, number>;
  outbound: Map<string, number>;
  /** Links to ids that are not one of the 20 systems (the old network dropped these silently). */
  unmapped: number;
}

/** Cascade links from the BioAge snapshot's AGING_DATA[].cascadeTo. */
export function cascadeLinks(agingData: JsValue | undefined): Links {
  const ids = new Set(NODES.map((n) => n.id));
  const edges: [string, string][] = [];
  let unmapped = 0;
  for (const s of Array.isArray(agingData) ? agingData : []) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
    const from = ALIAS[String(s.id ?? '')] ?? String(s.id ?? '');
    for (const t of Array.isArray(s.cascadeTo) ? s.cascadeTo : []) {
      const to = ALIAS[String(t)] ?? String(t);
      if (ids.has(from) && ids.has(to)) edges.push([from, to]);
      else unmapped++;
    }
  }
  const count = (k: 0 | 1) => edges.reduce((m, e) => m.set(e[k], (m.get(e[k]) ?? 0) + 1), new Map<string, number>());
  return { edges, inbound: count(1), outbound: count(0), unmapped };
}
