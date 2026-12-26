import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, personalDbName, type PersonalDB } from '../../src/data/db';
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
    await db.lifestyleAnswers.bulkAdd([{ key: 'smoke', value: 0, date: '2026-12-02' }, { key: 'kidney', value: 'No', date: '2026-12-02' }]);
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
    expect(after.lifestyleAnswers).toBe(2);
  });

  it('a skin AGE reading keeps its three readings and its marks through a backup (1.10.0-alpha.75)', async () => {
    const db = openPersonalDb('backup-skin');
    opened.push(db);
    const row = { metric: 'skin_af', date: '2026-12-18', value: 2.5, unit: 'AU', source: 'skinage', tier: 'S' as const, originalValue: '2.6 / 2.4 / 2.5 · left inner forearm', conditions: 'no cream, sunscreen or self-tan' };
    await db.markerLogs.add({ ...row });
    const blob = await exportBackup(db);
    for (const t of db.tables) await t.clear();
    await restoreBackup(db, blob);
    const back = await db.markerLogs.toArray();
    expect(back.map(({ id: _id, ...r }) => r)).toEqual([row]);
  });

  // Lifestyle phase 1 (1.10.0-alpha.59) adds version 6. A Baseline 2 phone (version 5) and its backups must carry over.
  const v5 = (name: string) => {
    const d = new Dexie(name);
    d.version(1).stores({
      markerLogs: '++id, [metric+date], metric, date, source, batchId',
      checkIns: '++id, date, source, batchId',
      sessions: '++id, start, source, batchId',
      nutritionLog: '++id, [date+source], date, batchId',
      stackConfig: '++id, [ingredientId+effectiveDate], effectiveDate, batchId',
      doseLog: '++id, [date+ingredientId+window], date',
      imports: '++id, createdAt, source',
      settings: 'key'
    });
    d.version(2).stores({ skinChecks: '++id, date', skinPhotos: '++id' });
    d.version(3).stores({ skinSessions: '++id, startedAt' });
    d.version(4).stores({ workoutHr: '&key, batchId' });
    d.version(5).stores({ sleepStages: '&key, date, batchId' });
    return d;
  };

  it('opens a Baseline 2 (version 5) database as version 6 with every row kept', async () => {
    const old = v5(personalDbName('production'));
    await old.table('markerLogs').add({ metric: 'weight', date: '2026-12-01', value: 85, unit: 'kg', source: 'withings', tier: 'F' });
    await old.table('sessions').add({ start: '2026-12-01T07:00:00', kind: 'polar:Running', source: 'polar' });
    old.close();
    const db = openPersonalDb('production');
    opened.push(db);
    await db.open();
    expect(db.verno).toBe(6);
    expect(await db.markerLogs.count()).toBe(1);
    expect(await db.sessions.count()).toBe(1);
    expect(await db.lifestyleAnswers.count()).toBe(0);
  });

  it('restores a Baseline 2 backup, which has no answers table, and clears the answers it does not hold', async () => {
    const old = v5('mi-b2-src-personal');
    await old.table('markerLogs').add({ metric: 'weight', date: '2026-12-01', value: 85, unit: 'kg', source: 'withings', tier: 'F' });
    await old.table('checkIns').add({ date: '2026-12-02', source: 'self', note: 'b2' });
    const blob = await exportBackup(old as unknown as PersonalDB);
    old.close();
    await Dexie.delete('mi-b2-src-personal');
    const check = await checkBackupFile(blob);
    expect(check.ok && check.tables.map((t) => t.name)).not.toContain('lifestyleAnswers');
    const db = openPersonalDb('b2-dst');
    opened.push(db);
    await db.lifestyleAnswers.add({ key: 'smoke', value: 0, date: '2026-12-10' });
    await restoreBackup(db, blob);
    expect(await db.markerLogs.count()).toBe(1);
    expect((await db.checkIns.toArray())[0]?.note).toBe('b2');
    expect(await db.lifestyleAnswers.count()).toBe(0);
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
