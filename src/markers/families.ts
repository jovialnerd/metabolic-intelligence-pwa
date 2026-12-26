import type { Tier } from '../data/pack-types';

/**
 * Map › Categories (navigation build 3, 1.10.0-alpha.43; design boards 88 and 96): the 32 marker categories of the
 * data pack in seven families, so "All 32" reads as a few short lists instead of one long one. The grouping is the
 * design's (Day-one UX phases, build.py FAMILY); every category id of the pack is in exactly one family.
 */
export const FAMILIES: readonly { name: string; ids: readonly number[] }[] = [
  { name: 'Fuel & Metabolism', ids: [1, 23, 28, 11, 12, 18, 4] },
  { name: 'Heart & Organs', ids: [7, 13, 29, 14, 15, 16, 17] },
  { name: 'Defence & Repair', ids: [3, 10, 30, 6] },
  { name: 'Hormones & Recovery', ids: [2, 25] },
  { name: 'Muscle & Structure', ids: [22, 27, 5, 24] },
  { name: 'Brain & Senses', ids: [8, 21, 33] },
  { name: 'Ageing Biology', ids: [9, 19, 31, 20, 35] }
];

/** The family a category belongs to, or null for an id the grouping does not know. */
export function familyOf(id: number): string | null {
  return FAMILIES.find((f) => f.ids.includes(id))?.name ?? null;
}

/** How a tier reads beside a marker: where you would get it measured. */
export const TIER_WORD: Record<Tier, string> = { F: 'Home', R: 'Lab', S: 'Specialty', X: 'Research' };

/** Easiest first: a home test, then a routine lab, a specialty test, research only. */
export const TIER_EASE: readonly Tier[] = ['F', 'R', 'S', 'X'];

/** The easiest way to measure anything in a category, from its markers' tiers (a marker's other tiers count too). */
export function easiestTier(markers: readonly { tier: Tier | null; altTiers?: Tier[] }[]): Tier {
  const tiers = markers.flatMap((m) => [...(m.tier ? [m.tier] : []), ...(m.altTiers ?? [])]);
  return TIER_EASE.find((t) => tiers.includes(t)) ?? 'X';
}
