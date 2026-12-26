import { Dexie, type Table } from 'dexie';
import { openPackDb, packDbName, type PackDB } from './db';
import type { DataPack, PackPointer } from './pack-types';

/** Pointer to the data pack built into this version of the app (from public/data/pack.json). */
export const BUNDLED_PACK: PackPointer = __PACK__;

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const CHUNK = 120;

/** Writes a parsed pack into its own database (DB 1), replacing anything there. */
export async function writePack(db: PackDB, pack: DataPack): Promise<void> {
  const composition = Object.entries(pack.composition).flatMap(([ingredientId, row]) =>
    Object.entries(row).map(([nutrientId, perGram]) => ({ ingredientId, nutrientId, perGram }))
  );
  // Rows go in a few hundred at a time: each chunk is its own short task, so a first-visit import never
  // freezes the screen for long. The transaction stays open because only IndexedDB work is awaited.
  const add = async <T,>(table: Table<T>, rows: readonly T[]) => {
    for (let i = 0; i < rows.length; i += CHUNK) await table.bulkAdd(rows.slice(i, i + CHUNK) as T[]);
  };
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    await add(db.ingredients, pack.ingredients);
    await add(db.nutrients, pack.nutrients);
    await add(db.composition, composition);
    await add(db.categories, pack.categories);
    await add(db.rows, pack.rows);
    await add(db.ledger, pack.ledger);
    await add(db.limits, pack.limits);
    await add(db.watchlist, pack.watchlist);
    await add(db.sources, pack.sources as (Record<string, unknown> & { id: string })[]);
    await add(db.notes, pack.notes);
    await db.meta.bulkPut([
      { key: 'pack', value: pack.pack },
      { key: 'schema', value: pack.schema },
      { key: 'source', value: pack.source },
      { key: 'counts', value: pack.counts },
      { key: 'checks', value: pack.checks },
      // Schema 2: the Lifestyle x Food & Supps rules (one meta row; the pack database keeps its tables).
      { key: 'pairings', value: pack.pairings ?? [] },
      { key: 'loadedAt', value: new Date().toISOString() }
    ]);
  });
}

export type PackState =
  | { status: 'none' }
  | { status: 'ready'; pack: string; counts: DataPack['counts']; db: PackDB; replaced?: string[] }
  | { status: 'error'; message: string };

/**
 * Opens the bundled pack's database, filling it from the precached JSON file the
 * first time (works offline once the app is installed). The file's SHA-256 must
 * match the pointer, so a damaged or wrong file is never loaded.
 */
export async function ensurePack(mode: string, pointer: PackPointer = BUNDLED_PACK, base = import.meta.env.BASE_URL): Promise<PackState> {
  if (!pointer.pack || !pointer.file) return { status: 'none' };
  const db = openPackDb(mode, pointer.pack);
  let replaced: string[] = [];
  try {
    const loaded = await db.meta.get('pack');
    if (loaded?.value !== pointer.pack) {
      const res = await fetch(`${base}data/${pointer.file}`);
      if (!res.ok) throw new Error(`Could not read ${pointer.file} (${res.status})`);
      const text = await res.text();
      if (pointer.sha256 && (await sha256Hex(text)) !== pointer.sha256) throw new Error(`${pointer.file} does not match its checksum`);
      await writePack(db, JSON.parse(text) as DataPack);
      replaced = await removeOlderPacks(mode, pointer.pack);
    }
    const counts = ((await db.meta.get('counts'))?.value ?? {}) as DataPack['counts'];
    return { status: 'ready', pack: pointer.pack, counts, db, ...(replaced.length ? { replaced } : {}) };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Deletes databases of older packs and returns their versions (the swap the Stack flags, src/stack/keep.ts); the
 * personal database is never touched.
 */
async function removeOlderPacks(mode: string, current: string): Promise<string[]> {
  if (!('databases' in indexedDB)) return [];
  const keep = packDbName(mode, current);
  const prefix = packDbName(mode, '');
  const gone: string[] = [];
  for (const info of await indexedDB.databases()) {
    if (info.name && info.name.startsWith(prefix) && info.name !== keep) {
      await Dexie.delete(info.name);
      gone.push(info.name.slice(prefix.length));
    }
  }
  return gone.sort();
}
