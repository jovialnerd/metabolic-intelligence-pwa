import { exportDB, importInto, peakImportFile } from 'dexie-export-import';
import type { PersonalDB } from './db';

/**
 * Backup and restore of the personal database (DB 2) as one JSON file. The data pack
 * (DB 1) is never part of it: restoring never touches the pack.
 */
export const BACKUP_KEY = 'backup.lastAt';
export const REMIND_DAYS = 30;

export async function exportBackup(db: PersonalDB): Promise<Blob> {
  const blob = await exportDB(db, { prettyJson: false });
  await db.settings.put({ key: BACKUP_KEY, value: new Date().toISOString() });
  return blob;
}

export async function checkBackupFile(file: Blob): Promise<{ ok: true; tables: { name: string; rowCount: number }[] } | { ok: false; reason: string }> {
  try {
    const meta = await peakImportFile(file);
    if (meta.formatName !== 'dexie') return { ok: false, reason: 'This is not a backup made by this app.' };
    if (!/personal$/.test(meta.data.databaseName)) return { ok: false, reason: `This backup is of "${meta.data.databaseName}", not your personal data.` };
    return { ok: true, tables: meta.data.tables.map((t) => ({ name: t.name, rowCount: t.rowCount })) };
  } catch {
    return { ok: false, reason: 'This file could not be read as a backup.' };
  }
}

/** Replace everything in the personal database with the backup's contents. */
export async function restoreBackup(db: PersonalDB, file: Blob): Promise<void> {
  await importInto(db, file, { clearTablesBeforeImport: true, acceptNameDiff: true, acceptVersionDiff: true, acceptChangedPrimaryKey: true });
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
