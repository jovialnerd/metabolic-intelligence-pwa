import type { PersonalDB } from './db';

/** The backup library loads only when a backup is made, checked or restored, so it stays out of the start-up bundle. */
const lib = () => import('dexie-export-import');

/**
 * Backup and restore of the personal database (DB 2) as one JSON file. The data pack
 * (DB 1) is never part of it: restoring never touches the pack.
 */
export const BACKUP_KEY = 'backup.lastAt';
export const REMIND_DAYS = 30;

/** Tables left out of a backup unless asked: face crops are large and the most private data here. */
export const PHOTO_TABLES = ['skinPhotos'];

export async function exportBackup(db: PersonalDB, opts: { photos?: boolean } = {}): Promise<Blob> {
  const { exportDB } = await lib();
  const blob = await exportDB(db, { prettyJson: false, ...(opts.photos ? {} : { skipTables: PHOTO_TABLES }) });
  await db.settings.put({ key: BACKUP_KEY, value: new Date().toISOString() });
  return blob;
}

export async function checkBackupFile(file: Blob): Promise<{ ok: true; tables: { name: string; rowCount: number }[] } | { ok: false; reason: string }> {
  try {
    const meta = await (await lib()).peakImportFile(file);
    if (meta.formatName !== 'dexie') return { ok: false, reason: 'This is not a backup made by this app.' };
    if (!/personal$/.test(meta.data.databaseName)) return { ok: false, reason: `This backup is of "${meta.data.databaseName}", not your personal data.` };
    return { ok: true, tables: meta.data.tables.map((t) => ({ name: t.name, rowCount: t.rowCount })) };
  } catch {
    return { ok: false, reason: 'This file could not be read as a backup.' };
  }
}

/** Replace everything in the personal database with the backup's contents. */
export async function restoreBackup(db: PersonalDB, file: Blob): Promise<void> {
  // The import clears every table it does not skip, so a file without photos must skip them,
  // or a restore would wipe this phone's photos.
  const { importInto, peakImportFile } = await lib();
  const inFile = new Set((await peakImportFile(file)).data.tables.map((t) => t.name));
  const skipTables = PHOTO_TABLES.filter((t) => !inFile.has(t));
  await importInto(db, file, { clearTablesBeforeImport: true, acceptNameDiff: true, acceptVersionDiff: true, acceptChangedPrimaryKey: true, skipTables });
  // A backup from an older version has no rows for tables added since (1.10.0-alpha.59: lifestyleAnswers): the import
  // leaves those alone, so clear them too, or a restore would mix the backup with this phone's newer rows.
  for (const t of db.tables) if (!inFile.has(t.name) && !PHOTO_TABLES.includes(t.name)) await t.clear();
  // Then keep the photos that the restored checks use, and drop the rest.
  const used = new Set((await db.skinChecks.toArray()).map((c) => c.photoId));
  const orphans = (await db.skinPhotos.toCollection().primaryKeys()).filter((k) => !used.has(k as number));
  if (orphans.length) await db.skinPhotos.bulkDelete(orphans);
  // The data now matches a backup file the user holds, so no reminder is due.
  await db.settings.put({ key: BACKUP_KEY, value: new Date().toISOString() });
}

export async function tableCounts(db: PersonalDB): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of db.tables) out[t.name] = await t.count();
  return out;
}

/** True when there is personal data and no backup in the last 30 days. */
export function backupDue(lastAt: string | null, rows: number, now = new Date()): boolean {
  if (rows === 0) return false;
  if (!lastAt) return true;
  return now.getTime() - new Date(lastAt).getTime() > REMIND_DAYS * 86_400_000;
}
