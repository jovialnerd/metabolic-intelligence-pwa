import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DEMO_PERSON, demoKit, LIFESTYLE_ANSWERS, SKIN } from '../scripts/demo-kit';
import { allTiles, mapState } from './demo-helpers';

/**
 * The demo kit (1.10.0-alpha.56, scripts/demo-kit.ts): its five files, imported as a person would, with the demo
 * person's birth date and sex, light PhenoAge, KDM, DEXA and Vascular age, all 8 capacities on Map and 29 of its 32
 * categories; with the skin checks the demo backup holds, Skin too. Then the backup made from it, restored into a fresh
 * install, shows the same tiles, capacities and categories.
 * With DEMO_OUT=<folder>, the run also writes the kit and the backup there (how the kit on the computer was made).
 */

const local = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const go = (page: Page, hash: string) => page.goto(`./#${hash}`);

async function importFile(page: Page, name: string, body: string | Uint8Array, recognised: RegExp): Promise<string> {
  await go(page, '/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name, mimeType: name.endsWith('.zip') ? 'application/zip' : 'text/csv', buffer: Buffer.from(body) });
  await expect(page.getByTestId('recognised')).toHaveText(recognised);
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
  const said = (await page.getByTestId('done').innerText()).replace(/\s+/g, ' ').trim();
  await page.getByRole('button', { name: 'Import another' }).click();
  return said;
}

/** Skin checks, the noise session and a setup, written straight into the staging database (no camera in a test). */
async function writeSkinAndSetup(page: Page, end: string) {
  await page.evaluate(async ({ checks, session, today, answers }) => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d')!;
    x.fillStyle = '#b08a72';
    x.fillRect(0, 0, 512, 512);
    const jpeg = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9));
    const db = await new Promise<IDBDatabase>((ok, fail) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
    const tx = db.transaction(['skinChecks', 'skinPhotos', 'skinSessions', 'settings', 'lifestyleAnswers'], 'readwrite');
    for (const a of answers) tx.objectStore('lifestyleAnswers').add(a);
    for (const r of checks) {
      const p = tx.objectStore('skinPhotos').add({ blob: jpeg });
      p.onsuccess = () => {
        tx.objectStore('skinChecks').add({
          date: r.date, gates: { eyeSpan: 0.34, turn: 1, lightRatio: 1.02, sharpness: 200 }, frame: { w: 960, h: 1280 }, detector: 'demo', app: 'demo', photoId: p.result,
          signs: { rules: 'signs-1', ...r.v, detail: { spotCount: 1, spread: 1, linesForehead: r.v.lines, linesBrows: 0, linesEyes: 0, aCheeks: 13, aForehead: 12 } },
          ...(r.drivers ? { drivers: r.drivers } : {})
        });
      };
    }
    tx.objectStore('skinSessions').add({ ...session, rules: 'signs-1', app: 'demo' });
    tx.objectStore('settings').put({ key: 'setup', value: { v: 1, picks: ['longevity', 'athlete'], tags: {}, polar: ['walking', 'strength-training'], sports: [], has: ['watch', 'scale', 'labs'], matchSport: {}, science: true, at: today } });
    await new Promise((ok) => { tx.oncomplete = ok; });
    db.close();
  }, { checks: SKIN.checks(end), session: SKIN.session(end), today: end, answers: LIFESTYLE_ANSWERS(end) });
  await page.reload();
}

test('the demo kit lights every Biological age tile, and its backup restores them all in a fresh install', async ({ page, browser }, info) => {
  test.setTimeout(240_000);
  // DEMO_END: the day the kit counts back from (the person's own date when the run's clock is a day ahead)
  const end = process.env.DEMO_END ?? local();
  const kit = demoKit(end);

  // the person: birth date and sex (KDM reads the men's set)
  await go(page, '/markers/profile');
  await page.getByTestId('birth-date').fill(DEMO_PERSON.birthDate);
  await page.getByTestId(`sex-${DEMO_PERSON.sex}`).click();
  await page.getByTestId('save-personal').click();

  const done = [
    await importFile(page, 'labs.csv', kit['labs.csv'], /^Recognised: Lab Results/i),
    await importFile(page, 'field-tests.csv', kit['field-tests.csv'], /^Recognised: Lab Results/i),
    await importFile(page, 'dexa.csv', kit['dexa.csv'], /^Recognised: DEXA Scans/i),
    await importFile(page, 'Withings-demo.zip', kit['Withings-demo.zip'], /^Recognised: Withings/i),
    await importFile(page, 'Polar-demo.zip', kit['Polar-demo.zip'], /^Recognised: Polar/i)
  ];
  console.log(done.join('\n'));
  await writeSkinAndSetup(page, end);
  const tiles = await allTiles(page);
  console.log(JSON.stringify(tiles, null, 1));
  const map = await mapState(page);
  console.log(JSON.stringify(map, null, 1));

  // the backup, with the plain squares that stand in for skin photos
  await go(page, '/today/data');
  await page.getByTestId('backup-photos').locator('input').check();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
  const backup = info.outputPath('mi-demo-backup.json');
  await dl.saveAs(backup);

  // a fresh install: restore it, and the same five tiles
  const ctx = await browser.newContext({ ...test.info().project.use, baseURL: test.info().project.use.baseURL });
  const fresh = await ctx.newPage();
  await fresh.goto('./#/today/data');
  await fresh.getByTestId('restore-file').setInputFiles(backup);
  await fresh.getByTestId('restore-confirm').click();
  await expect(fresh.getByText('Restored.')).toBeVisible();
  await fresh.reload();
  expect(await allTiles(fresh)).toEqual(tiles);
  expect(await mapState(fresh)).toEqual(map);
  // the lifestyle answers came back too (phase 1: no screen shows them yet)
  const answers = await fresh.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, fail) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
    const rows = await new Promise<{ key: string }[]>((ok) => { const q = db.transaction('lifestyleAnswers').objectStore('lifestyleAnswers').getAll(); q.onsuccess = () => ok(q.result); });
    db.close();
    return rows.map((r) => r.key).sort();
  });
  expect(answers).toEqual(LIFESTYLE_ANSWERS(end).map((a) => a.key).sort());
  if (process.env.DEMO_OUT) {
    await go(fresh, '/today/group/health'); // Biological Age lives in Home › Health (1.10.0-alpha.70)
    for (const scheme of ['light', 'dark'] as const) {
      await fresh.emulateMedia({ colorScheme: scheme });
      await fresh.waitForTimeout(300);
      await fresh.getByTestId('bioage-card').screenshot({ path: join(process.env.DEMO_OUT, `shot-today-${scheme}.png`) });
    }
    await go(fresh, '/markers/bioage');
    await fresh.waitForTimeout(600);
    await fresh.screenshot({ path: join(process.env.DEMO_OUT, 'shot-bioage-dark.png'), fullPage: true });
    await fresh.emulateMedia({ colorScheme: 'light' });
    for (const [route, name] of [['/markers/caps', 'map-capacities'], ['/markers/cats/all', 'map-categories']] as const) {
      await go(fresh, route);
      await fresh.waitForTimeout(600);
      await fresh.screenshot({ path: join(process.env.DEMO_OUT, `shot-${name}.png`), fullPage: true });
    }
  }
  await ctx.close();

  if (process.env.DEMO_OUT) {
    const dir = process.env.DEMO_OUT;
    mkdirSync(dir, { recursive: true });
    for (const [name, body] of Object.entries(kit)) writeFileSync(join(dir, name), body);
    writeFileSync(join(dir, `mi-demo-backup-${end}.json`), readFileSync(backup));
    writeFileSync(join(dir, 'tiles.json'), JSON.stringify({ end, tiles, map }, null, 1));
  }
});
