import { Dexie } from 'dexie';
import { openPackDb, packDbName, type PackDB } from './db';
import type { DataPack, PackPointer } from './pack-types';

/** Pointer to the data pack built into this version of the app (from public/data/pack.json). */
export const BUNDLED_PACK: PackPointer = __PACK__;

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Writes a parsed pack into its own database (DB 1), replacing anything there. */
export async function writePack(db: PackDB, pack: DataPack): Promise<void> {
  const composition = Object.entries(pack.composition).flatMap(([ingredientId, row]) =>
    Object.entries(row).map(([nutrientId, perGram]) => ({ ingredientId, nutrientId, perGram }))
  );
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    await db.ingredients.bulkAdd(pack.ingredients);
    await db.nutrients.bulkAdd(pack.nutrients);
    await db.composition.bulkAdd(composition);
    await db.categories.bulkAdd(pack.categories);
    await db.rows.bulkAdd(pack.rows);
    await db.ledger.bulkAdd(pack.ledger);
    await db.limits.bulkAdd(pack.limits);
    await db.watchlist.bulkAdd(pack.watchlist);
    await db.sources.bulkAdd(pack.sources as (Record<string, unknown> & { id: string })[]);
    await db.notes.bulkAdd(pack.notes);
    await db.meta.bulkPut([
      { key: 'pack', value: pack.pack },
      { key: 'schema', value: pack.schema },
      { key: 'source', value: pack.source },
      { key: 'counts', value: pack.counts },
      { key: 'checks', value: pack.checks },
      { key: 'loadedAt', value: new Date().toISOString() }
    ]);
  });
}

export type PackState =
  | { status: 'none' }
  | { status: 'ready'; pack: string; counts: DataPack['counts']; db: PackDB }
  | { status: 'error'; message: string };

/**
 * Opens the bundled pack's database, filling it from the precached JSON file the
 * first time (works offline once the app is installed). The file's SHA-256 must
 * match the pointer, so a damaged or wrong file is never loaded.
 */
export async function ensurePack(mode: string, pointer: PackPointer = BUNDLED_PACK, base = import.meta.env.BASE_URL): Promise<PackState> {
  if (!pointer.pack || !pointer.file) return { status: 'none' };
  const db = openPackDb(mode, pointer.pack);
  try {
    const loaded = await db.meta.get('pack');
    if (loaded?.value !== pointer.pack) {
      const res = await fetch(`${base}data/${pointer.file}`);
      if (!res.ok) throw new Error(`Could not read ${pointer.file} (${res.status})`);
      const text = await res.text();
      if (pointer.sha256 && (await sha256Hex(text)) !== pointer.sha256) throw new Error(`${pointer.file} does not match its checksum`);
      await writePack(db, JSON.parse(text) as DataPack);
      await removeOlderPacks(mode, pointer.pack);
    }
    const counts = ((await db.meta.get('counts'))?.value ?? {}) as DataPack['counts'];
    return { status: 'ready', pack: pointer.pack, counts, db };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

/** Deletes databases of older packs; the personal database is never touched. */
async function removeOlderPacks(mode: string, current: string): Promise<void> {
  if (!('databases' in indexedDB)) return;
  const keep = packDbName(mode, current);
  const prefix = packDbName(mode, '');
  for (const info of await indexedDB.databases()) {
    if (info.name && info.name.startsWith(prefix) && info.name !== keep) await Dexie.delete(info.name);
  }
}
