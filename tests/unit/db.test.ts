import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { dbPrefix, openPackDb, openPersonalDb, packDbName, personalDbName } from '../../src/data/db';

const opened: Dexie[] = [];
afterEach(async () => {
  for (const db of opened.splice(0)) {
    db.close();
    await Dexie.delete(db.name);
  }
});

describe('database names', () => {
  it('keeps staging and production apart', () => {
    expect(dbPrefix('production')).toBe('mi-');
    expect(dbPrefix('staging')).toBe('mi-staging-');
    expect(personalDbName('production')).toBe('mi-personal');
    expect(personalDbName('staging')).toBe('mi-staging-personal');
    expect(packDbName('production', 'v08')).toBe('mi-pack-v08');
    expect(packDbName('staging', 'v08')).toBe('mi-staging-pack-v08');
  });
});

describe('personal database', () => {
  it('stores marker logs and finds them by metric and date', async () => {
    const db = openPersonalDb('test');
    opened.push(db);
    await db.markerLogs.bulkAdd([
      { metric: 'albumin', date: '2026-03-11', value: 43, unit: 'g/L', source: 'lifelabs', tier: 'R' },
      { metric: 'albumin', date: '2026-12-08', value: 44, unit: 'g/L', source: 'lifelabs', tier: 'R' },
      { metric: 'weight', date: '2026-12-07T07:12', value: 80, unit: 'kg', source: 'withings', tier: 'F' }
    ]);
    const latest = await db.markerLogs
      .where('[metric+date]')
      .between(['albumin', Dexie.minKey], ['albumin', Dexie.maxKey])
      .last();
    expect(latest?.value).toBe(44);
  });

  it('removes exactly one import batch on undo', async () => {
    const db = openPersonalDb('test');
    opened.push(db);
    await db.markerLogs.bulkAdd([
      { metric: 'weight', date: '2026-12-01', value: 80.2, unit: 'kg', source: 'withings', tier: 'F', batchId: 1 },
      { metric: 'weight', date: '2026-12-02', value: 80.0, unit: 'kg', source: 'withings', tier: 'F', batchId: 2 },
      { metric: 'weight', date: '2026-12-03', value: 79.9, unit: 'kg', source: 'manual', tier: 'F' }
    ]);
    await db.markerLogs.where('batchId').equals(1).delete();
    expect(await db.markerLogs.count()).toBe(2);
    expect(await db.markerLogs.where('batchId').equals(2).count()).toBe(1);
  });
});

describe('data pack database', () => {
  it('is a separate database per pack version', async () => {
    const v08 = openPackDb('test', 'v08');
    const v09 = openPackDb('test', 'v09');
    opened.push(v08, v09);
    await v08.ingredients.add({ id: 'I01', name: 'Creatine Monohydrate', verdict: 'Keep', grade: 'A' });
    expect(await v08.ingredients.count()).toBe(1);
    expect(await v09.ingredients.count()).toBe(0);
  });
});
