import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { allTiles, mapState } from './demo-helpers';

/**
 * A restore of Baseline 2 on every build (strategy document, "Regression"; 1.10.0-alpha.63). The frozen backup is the
 * demo kit's own, made on 22 December by the Baseline 2 app (personal database version 5, before the lifestyle
 * answers table): made-up data for an invented man, with plain squares for skin photos. It is restored into a fresh
 * install of this build, which must keep every row and show what alpha.62 showed for the same person: the Biological
 * age tiles, the capacities and the categories (tests/fixtures/baseline-2/expected.json). The clock is the day those
 * were read, so "4 days ago" reads the same.
 */
const FIXTURE = 'tests/fixtures/baseline-2/mi-demo-backup-v5.json';
const FIXTURE_SHA = 'f694e823f50ba953bfffde6632a839c73fb07d33cbb4091cdd4e6c2d510bc786';

test('Baseline 2’s backup restores into this build with every row and the same tiles, capacities and categories', async ({ page }) => {
  test.setTimeout(120_000);
  const raw = readFileSync(FIXTURE);
  expect(createHash('sha256').update(raw).digest('hex'), 'the frozen backup is unchanged').toBe(FIXTURE_SHA);
  const backup = JSON.parse(raw.toString('utf8')) as { data: { databaseVersion: number; tables: { name: string; rowCount: number }[]; data: { tableName: string; rows: { key?: string }[] }[] } };
  const savedKeys = backup.data.data.find((t) => t.tableName === 'settings')!.rows.map((r) => r.key!).sort();
  expect(backup.data.databaseVersion).toBe(5);
  const expected = JSON.parse(readFileSync('tests/fixtures/baseline-2/expected.json', 'utf8')) as { readOn: string; tiles: Record<string, string>; map: Record<string, string> };

  await page.clock.setFixedTime(new Date(`${expected.readOn}T12:00:00`));
  await page.goto('./#/today/data');
  await page.getByTestId('restore-file').setInputFiles(FIXTURE);
  await page.getByTestId('restore-confirm').click();
  await expect(page.getByText('Restored.')).toBeVisible();
  await page.reload();

  const counts = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, fail) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
    const out: Record<string, number> = { version: db.version };
    for (const name of [...db.objectStoreNames]) out[name] = await new Promise<number>((ok) => { const q = db.transaction(name).objectStore(name).count(); q.onsuccess = () => ok(q.result); });
    const keys = await new Promise<string[]>((ok) => { const q = db.transaction('settings').objectStore('settings').getAllKeys(); q.onsuccess = () => ok((q.result as string[]).sort()); });
    db.close();
    return { ...out, keys };
  });
  const { keys, ...n } = counts as Record<string, number> & { keys: string[] };
  expect(n.version).toBe(60); // Dexie stores version 6 as 60
  for (const t of backup.data.tables) if (t.name !== 'settings') expect(n[t.name], t.name).toBe(t.rowCount);
  // every saved setting is back; the restore adds its own record (backup.lastAt)
  expect(keys.filter((k) => savedKeys.includes(k))).toEqual(savedKeys);
  console.log('settings the app added after the restore:', keys.filter((k) => !savedKeys.includes(k)).join(', '));
  // the answers table came after Baseline 2: a restore leaves it empty
  expect(n['lifestyleAnswers']).toBe(0);

  // 1.10.0-alpha.67 took the source words off the tiles ("blood draw, ", "scan, ", "scale, ", "check, " before the
  // date); the frozen reference keeps them, so they are dropped from it here: every value and date must still match
  const noSource = Object.fromEntries(Object.entries(expected.tiles).map(([k, v]) => [k, v.replace(/\b(blood draw|scan|scale|check), (?=\d)/g, '')]));
  expect(await allTiles(page)).toEqual(noSource);
  expect(await mapState(page)).toEqual(expected.map);
});
