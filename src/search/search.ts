import type { MarkerLog } from '../data/db';
import { gradeRank, verdictRank } from '../content/verdicts';
import type { Category, DataPack, Grade, Ingredient, LedgerEntry, Tier } from '../data/pack-types';

/**
 * Search and ask (navigation build 4, 1.10.0-alpha.44; design board 98): one search over what is on this phone, your
 * data, the Map's categories, the Library (ingredients, cell systems, foods) and the studies in the evidence ledger.
 * When the words name an ingredient, the answer card is put together from the data pack by the workbook's rules
 * (verdict, grades, qualifying studies, upper limit, timing), never generated, so every line can be checked against
 * the pack. Nothing leaves the phone. Questions in your own words come later, through the Android app first.
 */

export type HitGroup = 'me' | 'map' | 'lib' | 'st';
export type HitKind = 'marker' | 'stack' | 'category' | 'ingredient' | 'system' | 'food' | 'study';

export interface Hit {
  kind: HitKind;
  group: HitGroup;
  id: string;
  title: string;
  sub: string;
  href: string;
  score: number;
  /** Where to add a reading, for a marker with none yet. */
  add?: string;
}

export interface MetricLike { id: string; label: string; tier: Tier; category?: number; aliases?: string[]; list?: boolean }

export interface SearchInput {
  pack: DataPack;
  metrics: readonly MetricLike[];
  latest: ReadonlyMap<string, MarkerLog>;
  /** The active stack: ingredient id, with its dose and window as they read in Plan. */
  stack: readonly { id: string; dose: string; window: string | null }[];
  systems: readonly { id: string; name: string; simply?: string }[];
  /** Foods from the workbook, with the categories that list them; empty until the foods content has loaded. */
  foods: readonly { key: string; name: string; cats: number[] }[];
  /** How a reading reads: "5.3 mmol/L · 3 Nov 2026". */
  reading: (metricId: string, r: MarkerLog) => string;
}

export interface Answer {
  ingredient: Ingredient;
  best: Grade | null;
  qualifying: number;
  screened: number;
  /** Categories at the best grade, then the rest, by grade. */
  bestFor: Category[];
  also: { grade: Grade; cats: Category[] }[];
  /** The workbook's rationale for its first best row. */
  effect: string | null;
  limits: { label: string; text: string }[];
  /** The category the answer opens on the Map. */
  mapCat: number | null;
}

export interface Results {
  answer: Answer | null;
  hits: Hit[];
}

const TIER_WORD: Record<Tier, string> = { F: 'home', R: 'lab', S: 'specialty', X: 'research' };

/** Lower case, no accents, letters and digits only: "Omega-3 (EPA+DHA)" → "omega 3 epa dha". */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function tokens(q: string): string[] {
  return norm(q).split(' ').filter(Boolean);
}

/**
 * How well a name fits the words: 100 the whole name, 80 the start of it, 60 the start of a word in it, 40 inside it,
 * 0 when any word is missing. Other fields (aliases, role, older names) count for 20 at most.
 */
export function scoreOf(words: readonly string[], name: string, other = ''): number {
  if (!words.length) return 0;
  const n = norm(name);
  const all = `${n} ${norm(other)}`;
  if (!words.every((w) => all.includes(w))) return 0;
  if (!words.every((w) => n.includes(w))) return 20;
  const q = words.join(' ');
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (words.every((w) => n === w || n.startsWith(`${w} `) || n.includes(` ${w}`))) return 60;
  return 40;
}

function gradeOf(rows: readonly { grade: Grade }[]): Grade | null {
  return rows.reduce<Grade | null>((a, r) => (!a || gradeRank(r.grade) < gradeRank(a) ? r.grade : a), null);
}

/** The answer card for an ingredient: every line from the data pack. */
export function answerFor(pack: DataPack, ing: Ingredient): Answer {
  const rows = pack.rows.filter((r) => r.ingredientId === ing.id);
  const cat = (id: number) => pack.categories.find((c) => c.id === id);
  const best = gradeOf(rows);
  const byGrade = (g: Grade) => rows.filter((r) => r.grade === g).map((r) => cat(r.categoryId)).filter((c): c is Category => !!c);
  const bestRows = rows.filter((r) => r.grade === best);
  const ledger = pack.ledger.filter((l) => l.ingredientId === ing.id);
  const comp = pack.composition[ing.id] ?? {};
  const limits = pack.limits
    .filter((l) => l.strictestUl !== null && (comp[l.nutrientId] ?? 0) > 0 && !l.components)
    .slice(0, 2)
    .map((l) => ({ label: l.label, text: `${l.strictestUl} ${l.unit ?? ''} a day${l.ulAppliesTo ? ` from ${l.ulAppliesTo.toLowerCase() === 'supplements' ? 'supplements' : 'all intake'}` : ''}`.replace(/\s+/g, ' ') }));
  return {
    ingredient: ing,
    best,
    qualifying: ledger.filter((l) => l.qualifies).length,
    screened: ledger.length,
    bestFor: best ? byGrade(best) : [],
    also: (['A', 'B', 'C', 'D'] as const).filter((g) => g !== best).map((g) => ({ grade: g, cats: byGrade(g) })).filter((x) => x.cats.length),
    effect: bestRows.find((r) => r.rationale)?.rationale ?? null,
    limits,
    mapCat: bestRows[0]?.categoryId ?? rows[0]?.categoryId ?? null
  };
}

/** "Creatine supplementation and exercise training in older adults" and "Sharifian et al.", from a ledger citation. */
export function studyParts(l: LedgerEntry): { title: string; who: string } {
  // "Davies TW, Watson N, ... Puthucheary Z. Creatine for…": the ellipsis in a long author list is not a full stop
  const parts = (l.citation ?? '').replace(/,?\s*\.\.\.\s*/g, ', ').split(/\.\s+/);
  const authors = parts.length > 1 ? parts[0]! : '';
  const first = authors.split(',')[0]?.trim().replace(/\s+[A-Z]{1,3}$/, '') ?? '';
  return { title: (parts.length > 1 ? parts[1] : parts[0]) || 'A study', who: first ? `${first}${authors.includes(',') ? ' et al.' : ''}` : '' };
}

/** Everything on the phone that fits the words, best first within each group, and the answer card when one fits. */
export function search(q: string, i: SearchInput): Results {
  const words = tokens(q);
  if (!words.length) return { answer: null, hits: [] };
  const { pack } = i;
  const hits: Hit[] = [];
  const catName = (id: number | undefined) => pack.categories.find((c) => c.id === id)?.name ?? null;

  // the ingredient the words name, if one does (its name, not just its role)
  const ings = pack.ingredients
    .map((ing) => ({ ing, s: scoreOf(words, ing.name, `${ing.v04Names ?? ''} ${ing.role ?? ''} ${ing.class ?? ''}`) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || verdictRank(a.ing.verdict) - verdictRank(b.ing.verdict) || gradeRank(a.ing.grade) - gradeRank(b.ing.grade));
  const top = ings[0] && ings[0].s >= 60 ? ings[0].ing : null;
  const answer = top ? answerFor(pack, top) : null;

  // your data: markers you have measured or can measure, and what is in your stack
  for (const m of i.metrics) {
    const s = scoreOf(words, m.label, `${m.id.replace(/_/g, ' ')} ${(m.aliases ?? []).join(' ').replace(/_/g, ' ')}`);
    const monitored = !s && answer?.ingredient.monitor && scoreOf(tokens(answer.ingredient.monitor), m.label) >= 80;
    if (!s && !monitored) continue;
    const r = i.latest.get(m.id);
    if (!r && !m.list && !m.category) continue;
    const where = catName(m.category);
    hits.push({
      kind: 'marker', group: 'me', id: m.id, title: m.label,
      sub: r ? i.reading(m.id, r) : `No reading yet${where ? ` · in ${where}` : ''} (${TIER_WORD[m.tier]})`,
      href: m.category ? `#/markers/cat/${m.category}` : '#/markers/values',
      score: (s || 50) + (r ? 5 : 0),
      ...(r ? {} : { add: m.tier === 'R' || m.tier === 'S' ? '#/markers/lab' : '#/markers/inputs' })
    });
  }
  for (const st of i.stack) {
    const ing = pack.ingredients.find((x) => x.id === st.id);
    if (!ing) continue;
    const s = st.id === answer?.ingredient.id ? 100 : scoreOf(words, ing.name, ing.role ?? '');
    if (!s) continue;
    hits.push({ kind: 'stack', group: 'me', id: st.id, title: `${ing.name} · in your stack`, sub: [st.dose, st.window].filter(Boolean).join(' · '), href: '#/plan', score: s + 10 });
  }

  // the Map's categories
  for (const c of pack.categories) {
    const s = scoreOf(words, c.name, `${c.markers.map((m) => m.name).join(' ')} ${c.v04Name ?? ''}`);
    if (!s) continue;
    hits.push({ kind: 'category', group: 'map', id: String(c.id), title: c.name, sub: `Category ${c.id} · ${c.markers.length} markers`, href: `#/markers/cat/${c.id}`, score: s });
  }

  // the Library: other ingredients, cell systems, foods
  for (const { ing, s } of ings) {
    if (ing.id === answer?.ingredient.id) continue;
    hits.push({ kind: 'ingredient', group: 'lib', id: ing.id, title: ing.name, sub: `${ing.verdict} · ${ing.grade ? `grade ${ing.grade}` : 'no grade'}${ing.role ? ` · ${ing.role}` : ''}`, href: `#/library/ingredient/${ing.id}`, score: s });
  }
  for (const y of i.systems) {
    const s = scoreOf(words, y.name, y.simply ?? '');
    if (s) hits.push({ kind: 'system', group: 'lib', id: y.id, title: y.name, sub: 'Cell system', href: `#/library/system/${y.id}`, score: s });
  }
  for (const f of i.foods) {
    const s = scoreOf(words, f.name);
    if (!s || !f.cats.length) continue;
    const names = f.cats.map((c) => catName(c)).filter(Boolean);
    hits.push({ kind: 'food', group: 'lib', id: f.key, title: f.name, sub: `Food · listed for ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}`, href: `#/markers/cat/${f.cats[0]}`, score: s });
  }

  // the studies: the answer's own, then any whose citation or finding has the words
  const seen = new Set<LedgerEntry>();
  const study = (l: LedgerEntry, s: number) => {
    if (seen.has(l)) return;
    seen.add(l);
    const ing = pack.ingredients.find((x) => x.id === l.ingredientId);
    const { title, who } = studyParts(l);
    hits.push({
      kind: 'study', group: 'st', id: `${l.ingredientId}-${hits.length}`, title,
      sub: [[who, l.yearText ?? l.year].filter(Boolean).join(' '), ing?.name, l.qualifies ? 'counts toward its verdict' : 'screened, not counted'].filter(Boolean).join(' · '),
      href: `#/library/ingredient/${l.ingredientId}`, score: s + (l.qualifies ? 5 : 0)
    });
  };
  if (answer) for (const l of pack.ledger.filter((x) => x.ingredientId === answer.ingredient.id)) study(l, 70);
  for (const l of pack.ledger) {
    const s = scoreOf(words, l.citation ?? '', l.finding ?? '');
    if (s) study(l, Math.min(s, 60));
  }

  const order: Record<HitGroup, number> = { me: 0, map: 1, lib: 2, st: 3 };
  hits.sort((a, b) => order[a.group] - order[b.group] || b.score - a.score || a.title.localeCompare(b.title));
  return { answer, hits };
}
