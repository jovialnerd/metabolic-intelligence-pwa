import type { MarkerLog } from '../data/db';
import type { Category, Tier } from '../data/pack-types';
import { refFor, type Science, type ScienceRef } from '../content/science';
import { isMeasured, slots } from '../markers/categories';
import { addHref } from '../markers/add-href';
import type { CapLink } from './capacity-links';

/**
 * Your next best reading (design board 87, 1.10.0-alpha.45): of the markers behind your capacity that you do not
 * measure yet, the one to add next. Easiest to measure first (a home test 3, a routine lab 2, a specialty lab 1),
 * a category that measures the capacity directly before one that feeds it through a cell system (+2), a marker with
 * published values by age (+1.5), and one that needs a watch, chest strap or meter you have not said you have (−2).
 * Ties keep the capacity's category order. Research-only markers (tier X) are never suggested, nor a marker the app
 * cannot record, nor one that already has a measured reading.
 */

export interface NextBest {
  name: string;
  tier: Exclude<Tier, 'X'>;
  cat: number;
  catName: string;
  via: string | null;
  metric: string;
  device: boolean;
  ref: ScienceRef | null;
  score: number;
  href: string;
}

const EASE: Record<Exclude<Tier, 'X'>, number> = { F: 3, R: 2, S: 1 };
/** Readings that need a watch, a chest strap, a glucose monitor or a lactate meter. */
export const DEVICE = /\bhrv\b|rmssd|sdnn|heart-rate recovery|cgm|lactate/i;

export function nextBest(links: readonly CapLink[], categories: readonly Category[], latest: Map<string, MarkerLog>, science: Science | null, hasWatch: boolean): NextBest[] {
  const out: (NextBest & { ord: number })[] = [];
  const seen = new Set<string>();
  links.forEach((l, ci) => {
    const c = categories.find((x) => x.id === l.id);
    if (!c) return;
    slots(c).forEach((s, mi) => {
      if (!s.tier || s.tier === 'X' || !s.metrics.length) return;
      if (s.metrics.some((m) => { const r = latest.get(m); return !!r && isMeasured(r); })) return;
      const metric = s.metrics[0]!;
      if (seen.has(metric)) return;
      seen.add(metric);
      const found = science ? refFor(science, metric) : undefined;
      const ref = found && !found.none ? found : null;
      const device = DEVICE.test(s.name);
      const score = EASE[s.tier] + (l.via ? 0 : 2) + (ref ? 1.5 : 0) - (device && !hasWatch ? 2 : 0);
      out.push({ name: s.name.charAt(0).toUpperCase() + s.name.slice(1), tier: s.tier, cat: c.id, catName: c.name, via: l.via, metric, device, ref, score, href: addHref(metric, s.tier), ord: ci * 100 + mi });
    });
  });
  return out.sort((a, b) => b.score - a.score || a.ord - b.ord).map(({ ord: _o, ...n }) => n);
}

export const TIER_LONG: Record<Exclude<Tier, 'X'>, string> = { F: 'A home or field test', R: 'With a routine lab panel', S: 'Needs a specialty lab or clinic' };
