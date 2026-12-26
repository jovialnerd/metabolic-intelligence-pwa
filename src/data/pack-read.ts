import type { PackDB } from './db';
import type { DataPack } from './pack-types';

/** Rebuild the whole data pack from its database (DB 1), for screens that need it in memory. */
export async function readPack(db: PackDB): Promise<DataPack> {
  const [meta, nutrients, ingredients, compositionRows, categories, rows, ledger, limits, watchlist, sources, notes] = await Promise.all([
    db.meta.toArray(),
    db.nutrients.toArray(),
    db.ingredients.toArray(),
    db.composition.toArray(),
    db.categories.toArray(),
    db.rows.toArray(),
    db.ledger.toArray(),
    db.limits.toArray(),
    db.watchlist.toArray(),
    db.sources.toArray(),
    db.notes.toArray()
  ]);
  const m = Object.fromEntries(meta.map((r) => [r.key, r.value])) as Record<string, unknown>;
  const composition: DataPack['composition'] = {};
  for (const c of compositionRows) (composition[c.ingredientId] ??= {})[c.nutrientId] = c.perGram;
  const strip = <T extends { id?: number }>(r: T): Omit<T, 'id'> => {
    const { id: _id, ...rest } = r;
    return rest;
  };
  return {
    schema: m.schema === 2 ? 2 : 1,
    pack: String(m.pack ?? ''),
    source: (m.source ?? { workbook: '', sha256: '', title: null, summary: null }) as DataPack['source'],
    counts: (m.counts ?? {}) as DataPack['counts'],
    nutrients,
    ingredients: ingredients.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })),
    composition,
    categories: categories.sort((a, b) => a.id - b.id),
    rows: rows.map(strip),
    ledger: ledger.map(strip),
    limits,
    watchlist: watchlist.map(strip),
    sources,
    notes,
    pairings: (m.pairings ?? []) as NonNullable<DataPack['pairings']>,
    checks: (m.checks ?? { stackTotals: {}, stackStatus: {} }) as DataPack['checks']
  };
}
