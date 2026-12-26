import type { Grade, Ingredient, ItemType, Verdict } from '../data/pack-types';

/**
 * The workbook's verdict words in one order (1.10.0-alpha.61): schema-1 packs use five of them, the merged foods and
 * supplements workbook (schema 2) ten. The order sorts lists only; nothing here re-judges a verdict. Meanings, from the
 * workbook's README: Keep / Keep, fix dose (core stack); Conditional (for a measured need or a goal; full stack);
 * Recommended food (a grade A or B benefit); Supportive food or practice (grade C at best); Optional (evidence passes
 * for a stated goal; not part of a stack); Insufficient evidence (fewer than 5 qualifying sources); Not supported
 * (enough sources, no net benefit for adults in general); Drop (not supported for the listed roles).
 */
export const VERDICT_ORDER: readonly Verdict[] = [
  'Keep',
  'Keep, fix dose',
  'Conditional',
  'Recommended food',
  'Supportive food',
  'Supportive practice',
  'Optional',
  'Insufficient evidence',
  'Not supported',
  'Drop'
];

export const verdictRank = (v: string): number => {
  const i = VERDICT_ORDER.indexOf(v as Verdict);
  return i < 0 ? VERDICT_ORDER.length : i;
};

const GRADE_RANK: Record<Grade, number> = { A: 0, B: 1, C: 2, D: 3 };
/** A grade's sort rank; no grade (schema 2's "—") sorts last. */
export const gradeRank = (g: Grade | null | undefined): number => (g ? GRADE_RANK[g] : 4);

/** The word a screen shows: the workbook's, except the long "Insufficient evidence". */
export const verdictWord = (v: string, short = false): string => (v === 'Insufficient evidence' ? (short ? 'Not enough' : 'Not enough evidence') : v);

export const verdictClass = (v: string): string =>
  v.startsWith('Keep') || v === 'Recommended food'
    ? 'pill--ok'
    : v === 'Conditional' || v.startsWith('Supportive')
      ? 'pill--info'
      : v === 'Optional'
        ? 'pill--ink'
        : v === 'Drop' || v === 'Not supported'
          ? 'pill--alert'
          : 'pill--grey';

/** Schema-1 items carry no type: they are all supplements or food powders. */
export const typeOf = (i: Pick<Ingredient, 'type'>): ItemType => i.type ?? 'Supplement';

/** Things you take (the Stack, the Library's list, search answers): supplements and food powders. */
export const isProduct = (i: Pick<Ingredient, 'type'>): boolean => typeOf(i) === 'Supplement' || typeOf(i) === 'Food powder';

/** In a stack by the workbook (schema 2: its stack role; schema 1: Keep and Conditional). */
export function packRole(i: Pick<Ingredient, 'stackRole' | 'verdict'>): 'Core' | 'Full' | 'None' {
  if (i.stackRole) return i.stackRole;
  return i.verdict === 'Keep' || i.verdict === 'Keep, fix dose' ? 'Core' : i.verdict === 'Conditional' ? 'Full' : 'None';
}

/** The role the previous workbook gave (schema 2's v09 verdict, read with schema 1's rule). */
export function prevRole(i: Pick<Ingredient, 'prevVerdict'>): 'Core' | 'Full' | 'None' | null {
  const v = i.prevVerdict;
  if (!v) return null;
  return v === 'Keep' || v === 'Keep, fix dose' ? 'Core' : v === 'Conditional' ? 'Full' : 'None';
}
