import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { backupDue, checkBackupFile, exportBackup, restoreBackup, tableCounts } from '../../src/data/backup';

const opened: PersonalDB[] = [];
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
});

describe('backup', () => {
  it('round trip: export, clear, restore, and every table count matches', async () => {
    const db = openPersonalDb('backup-a');
    opened.push(db);
    await db.markerLogs.bulkAdd([
      { metric: 'weight', date: '2026-12-01T08:00:00', value: 85, unit: 'kg', source: 'withings', tier: 'F' },
      { metric: 'hrv_rmssd_night', date: '2026-12-02', value: 50, unit: 'ms', source: 'polar', tier: 'F' }
    ]);
    await db.checkIns.add({ date: '2026-12-02', source: 'self', note: 'fine' });
    await db.stackConfig.add({ effectiveDate: '2026-12-03', ingredientId: 'I07', product: 'Mg', dose: 1.25, unit: 'g', window: 'winddown', nsf: 'Y', status: 'active' });
    const blob = await exportBackup(db);
    const before = await tableCounts(db);
    const check = await checkBackupFile(blob);
    expect(check.ok).toBe(true);
    for (const t of db.tables) await t.clear();
    await restoreBackup(db, blob);
    const after = await tableCounts(db);
    expect({ ...after, settings: 0 }).toEqual({ ...before, settings: 0 });
    expect((await db.checkIns.toArray())[0]?.note).toBe('fine');
  });
  it('refuses a file that is not a backup of personal data', async () => {
    expect((await checkBackupFile(new Blob(['{"hello":1}']))).ok).toBe(false);
  });
  it('is due with data and no backup in 30 days', () => {
    expect(backupDue(null, 0)).toBe(false);
    expect(backupDue(null, 5)).toBe(true);
    expect(backupDue('2026-12-01T00:00:00Z', 5, new Date('2026-12-20T00:00:00Z'))).toBe(false);
    expect(backupDue('2026-10-01T00:00:00Z', 5, new Date('2026-12-20T00:00:00Z'))).toBe(true);
  });
});
