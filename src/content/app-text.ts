import type { DataPack } from '../data/pack-types';
import { appText } from '../lifestyle/view';

/**
 * Nova, 23 December 2026: alcohol is not mentioned anywhere in the app. The merged workbook (pack v10) mentions it in a
 * few safety notes, findings and marker texts; like the lifestyle texts (src/lifestyle/view.ts), the sentence or
 * clause goes before a screen shows it. The data pack file itself stays as the workbook wrote it (checksum-pinned);
 * this applies when the pack is read for the screens. Citations, which are paper titles, are left as published.
 */
const clean = (t: string | null | undefined): string | null => (t ? appText(t) || null : (t ?? null));

export function appPack(p: DataPack): DataPack {
  return {
    ...p,
    ingredients: p.ingredients.map((i) => ({
      ...i,
      role: clean(i.role),
      doseBasis: clean(i.doseBasis),
      timing: clean(i.timing),
      safety: clean(i.safety),
      interactions: clean(i.interactions),
      monitor: clean(i.monitor),
      evidenceSummary: clean(i.evidenceSummary),
      ...(i.sourcing !== undefined ? { sourcing: clean(i.sourcing) } : {}),
      ...(i.over65 !== undefined ? { over65: clean(i.over65) } : {})
    })),
    rows: p.rows.map((r) => ({ ...r, mechanism: clean(r.mechanism), rationale: clean(r.rationale), ...(r.finding !== undefined ? { finding: clean(r.finding) } : {}) })),
    categories: p.categories.map((c) => ({
      ...c,
      definition: clean(c.definition),
      recommended: clean(c.recommended),
      ...(c.supplementation !== undefined ? { supplementation: clean(c.supplementation) } : {}),
      ...(c.lifestyleShort !== undefined ? { lifestyleShort: clean(c.lifestyleShort) } : {}),
      markers: c.markers.map((m) => ({ ...m, ...(m.tells !== undefined ? { tells: clean(m.tells) } : {}), ...(m.howToRead !== undefined ? { howToRead: clean(m.howToRead) } : {}) }))
    })),
    ledger: p.ledger.map((l) => ({ ...l, finding: clean(l.finding) })),
    watchlist: p.watchlist.map((w) => ({ ...w, reason: typeof w['reason'] === 'string' ? clean(w['reason'] as string) : w['reason'] }))
  };
}
