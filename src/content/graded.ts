import type { DataPack, Grade, Verdict } from '../data/pack-types';
import { VERDICT_ORDER } from './verdicts';

/**
 * The data pack's grades seen from a capacity or a category (design boards 89, 90 and 92; 1.10.0-alpha.45). Nothing
 * here re-judges the evidence: grades, verdicts and source counts are the workbook's, only sorted and counted.
 */

export const GRADES: readonly Grade[] = ['A', 'B', 'C', 'D'];
export { VERDICT_ORDER };

export interface Graded {
  id: string;
  name: string;
  verdict: Verdict;
  /** Qualifying sources in the evidence ledger, as the workbook counts them. */
  q: number;
  /** The best grade among the categories asked about. */
  grade: Grade;
  cats: number[];
}

/** Ingredients graded for any of these categories: best grade first, then verdict, then qualifying sources. */
export function gradedFor(p: Pick<DataPack, 'rows' | 'ingredients'>, catIds: ReadonlySet<number>): Graded[] {
  const out = new Map<string, Graded>();
  for (const r of p.rows) {
    if (!catIds.has(r.categoryId)) continue;
    const i = p.ingredients.find((x) => x.id === r.ingredientId);
    if (!i) continue;
    const o = out.get(i.id) ?? { id: i.id, name: i.name, verdict: i.verdict, q: i.qualifyingSources ?? 0, grade: r.grade, cats: [] };
    if (!o.cats.includes(r.categoryId)) o.cats.push(r.categoryId);
    if (GRADES.indexOf(r.grade) < GRADES.indexOf(o.grade)) o.grade = r.grade;
    out.set(i.id, o);
  }
  return [...out.values()]
    .map((o) => ({ ...o, cats: [...o.cats].sort((a, b) => a - b) }))
    .sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade) || VERDICT_ORDER.indexOf(a.verdict) - VERDICT_ORDER.indexOf(b.verdict) || b.q - a.q || a.name.localeCompare(b.name));
}

export interface CategoryGrade { id: number; name: string; n: number; best: Grade; a: number }

/** Each category with graded rows: how many, the best grade and how many at A; best grade first, then the most rows. */
export function categoryGrades(p: Pick<DataPack, 'rows' | 'categories'>): CategoryGrade[] {
  const out: CategoryGrade[] = [];
  for (const c of p.categories) {
    const rows = p.rows.filter((r) => r.categoryId === c.id);
    if (!rows.length) continue;
    const best = rows.map((r) => r.grade).sort((a, b) => GRADES.indexOf(a) - GRADES.indexOf(b))[0]!;
    out.push({ id: c.id, name: c.name, n: rows.length, best, a: rows.filter((r) => r.grade === 'A').length });
  }
  return out.sort((a, b) => GRADES.indexOf(a.best) - GRADES.indexOf(b.best) || b.n - a.n || a.id - b.id);
}

/** How many ingredients have each verdict, in the workbook's order (verdicts this pack does not use are left out). */
export function verdictCounts(p: Pick<DataPack, 'ingredients'>): [Verdict, number][] {
  return VERDICT_ORDER.map((v): [Verdict, number] => [v, p.ingredients.filter((i) => i.verdict === v).length]).filter(([, n]) => n > 0);
}

/** Sources screened and those that qualify (2024–2026, no industry funding). */
export function ledgerCounts(p: Pick<DataPack, 'ledger'>): { screened: number; qualify: number } {
  return { screened: p.ledger.length, qualify: p.ledger.filter((l) => l.qualifies).length };
}
