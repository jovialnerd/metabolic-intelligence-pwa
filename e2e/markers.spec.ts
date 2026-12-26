import { expect, test } from '@playwright/test';
import { BIOAGE_HTML } from '../tests/unit/import-fixtures';

test('new lab panel: units convert, values show on Markers, Undo removes them', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-labs')).toHaveText('NONE YET');
  await page.getByRole('link', { name: 'New lab panel' }).click();
  await page.getByTestId('entry-date').fill('2026-12-08');
  await page.getByTestId('entry-lab').fill('LifeLabs');
  await page.getByTestId('unit-albumin').click(); // g/L → g/dL
  await expect(page.getByTestId('unit-albumin')).toContainText('g/dL');
  await page.getByTestId('in-albumin').fill('4.3');
  await page.getByTestId('in-crp').fill('0,9'); // a decimal comma typed on a phone
  await page.getByTestId('sec-kidney').click();
  await page.getByTestId('in-creatinine').fill('104');
  await expect(page.getByTestId('lab-progress')).toContainText('PhenoAge 3 of 9, KDM 3 of 9');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 3 Values');
  await page.goto('/#/markers/values');
  await expect(page.getByTestId('last-labs')).toHaveText('Last labs: LifeLabs, 8 Dec 2026');
  await expect(page.getByTestId('m-albumin')).toContainText('43 g/L');
  await expect(page.getByTestId('m-crp')).toContainText('0.9 mg/L');
  await expect(page.getByTestId('not-measured')).not.toContainText('Albumin');
  await page.getByRole('button', { name: 'S specialty' }).click();
  await expect(page.getByTestId('m-albumin')).toHaveCount(0);
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-labs')).toHaveText(/FRESH|CHECK|OVERDUE/);
});

test('an implausible value asks before saving', async ({ page }) => {
  await page.goto('/#/markers/lab');
  await page.getByTestId('in-albumin').fill('4.3'); // left in g/L: far below any real albumin
  await page.getByTestId('entry-save').click();
  await expect(page.getByRole('alert')).toContainText('Check Before Saving');
  await page.getByTestId('entry-confirm').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 1 Value');
  await page.getByTestId('entry-undo').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Removed');
});

test('dashboard values come in undated; bio-age stays locked until real labs and a profile', async ({ page }) => {
  await page.goto('/#/markers/import/dashboard');
  await page.getByTestId('import-file').setInputFiles({ name: 'Personalized_BioAge_CellHomeostasis.html', mimeType: 'text/html', buffer: Buffer.from(BIOAGE_HTML) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
  await page.goto('/#/markers/values');
  await expect(page.getByTestId('last-labs')).toHaveText('Labs: undated, from your BioAge dashboard');
  await expect(page.getByTestId('not-measured')).toContainText('Albumin (default)');
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('calendar-age')).toHaveText('60');
  await expect(page.getByTestId('method-phenoage')).toContainText('LOCKED · 0/9');
  await expect(page.getByTestId('method-kdm')).toContainText('NEEDS PROFILE');
  await expect(page.getByTestId('method-dexa')).toContainText('NEEDS A DXA SCAN');
  await expect(page.getByTestId('next-draw')).toContainText('Albumin');
  await page.goto('/#/markers/profile');
  await page.getByTestId('sex-male').click();
  await page.getByTestId('birth-date').fill('1966-05-01');
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('method-kdm')).toContainText('LOCKED · 0/10');
});

test('usual diet: averages show on Profile with the kcal check, and the Inputs hub sees them', async ({ page }) => {
  await page.goto('/#/markers/profile/diet');
  await page.getByTestId('in-diet_kcal').fill('2000');
  await page.getByTestId('in-diet_protein').fill('140');
  await page.getByTestId('in-diet_carbs').fill('320');
  await page.getByTestId('in-diet_fat').fill('90');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 4 Values');
  await page.goto('/#/markers/profile');
  await expect(page.getByTestId('diet')).toContainText('140 g');
  await expect(page.getByTestId('kcal-check')).toContainText('about 2,650 kcal');
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-nutrition')).toHaveText('FRESH');
  await expect(page.getByTestId('status-dexa')).toHaveText('NONE YET');
});

test('systems: measured signals and specialty tests, no 0–100 scores', async ({ page }) => {
  await page.goto('/#/markers/systems');
  await expect(page.getByTestId('systems-measurable')).toContainText('NF-κB / inflammation');
  await expect(page.getByTestId('systems-measurable')).toContainText('Not measured yet: hs-CRP');
  await expect(page.getByText('whole-blood NAD⁺ (cat. 9)')).toBeVisible();
});

test('a real DEXA scan with height unlocks the dashboard’s 3-pillar DEXA age', async ({ page }) => {
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill('1968-06-01');
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/#/markers/profile/dexa');
  await page.getByTestId('entry-date').fill('2026-06-01');
  const typed: [string, string][] = [
    ['dexa_bmd_spine', '1.1'], ['dexa_bmd_hip', '0.95'], ['dexa_t_score', '-0.5'], ['dexa_tbs', '1.3'], ['dexa_alm', '24.5'],
    ['dexa_lean_sym', '96'], ['dexa_vat', '0.8'], ['dexa_ag_ratio', '0.9'], ['dexa_fmi', '5']
  ];
  for (const [id, v] of typed) await page.getByTestId(`in-${id}`).fill(v);
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 9 Values');
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('method-dexa')).toContainText('LOCKED · 9/10');
  await expect(page.getByTestId('method-dexa')).toContainText('Height');
  await page.goto('/#/markers/profile/dexa');
  await page.getByTestId('entry-date').fill('2026-06-01');
  await page.getByTestId('in-height').fill('1.75');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 1 Value');
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('method-dexa')).toContainText('45.9 y');
  await expect(page.getByTestId('dexa-pillars')).toContainText('43.2');
  await expect(page.getByTestId('method-dexa')).toContainText('ALMI 8.00 kg/m²');
  await expect(page.getByTestId('method-dexa')).toContainText('no published validation');
  await expect(page.getByTestId('bio-dexa')).toContainText('45.9');
  await expect(page.getByTestId('bio-dexa')).toContainText('12.1 y younger');
  await expect(page.getByTestId('bio-dexa')).toContainText('heuristic');
  await page.goto('/#/today/group/health') // Biological Age lives in Home › Health (1.10.0-alpha.70);
  await expect(page.getByTestId('bioage-card')).toContainText('Your Biological Age'); // no blood clock yet, so no "younger" headline
  await expect(page.getByTestId('bio-dexa')).toContainText('45.9');
  await page.getByTestId('bioage-link').click();
  await expect(page).toHaveURL(/#\/markers\/bioage$/);
});

test('a DEXA CSV with its day and month swapped is refused, and the corrected one reads the same on every screen', async ({ page }) => {
  // Before 1.10.0-alpha.24 a date like this was taken in; one stored as 2026-15-12 made Today show "scan 12 undefined
  // 2026" with a DEXA age of NaN.
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill('1968-06-01');
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  const header = 'scan_date,bmd_spine,bmd_hip,t_score,z_score,tbs,alm_kg,lean_sym_pct,vat_kg,ag_ratio,fmi,height_cm';
  const values = '1.1,0.95,-0.5,0.3,1.3,24.5,96,0.8,0.9,5,175';
  const choose = async (date: string) => {
    await page.goto('/#/markers/inputs');
    await page.goto('/#/markers/import');
    await page.getByTestId('import-file').setInputFiles({ name: 'dexa.csv', mimeType: 'text/csv', buffer: Buffer.from(`${header}\n${date},${values}\n`) });
    await expect(page.getByTestId('recognised')).toHaveText('Recognised: DEXA Scans (dexa.csv)');
    await page.getByTestId('read').click();
    await expect(page.getByTestId('check')).toBeVisible();
  };
  await choose('2026-15-06');
  await expect(page.getByTestId('new-values')).toHaveText('0');
  await expect(page.getByText('1 row left out: the date must be a real date written YYYY-MM-DD (found "2026-15-06", no month 15: 2026-06-15?).')).toBeVisible();
  await expect(page.getByTestId('save')).toBeDisabled();

  await choose('2026-06-15');
  await expect(page.getByTestId('new-values')).toHaveText('11');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Added 11 values');

  await page.goto('/#/today/group/health');
  const today = page.getByTestId('bioage-card');
  await expect(today).toContainText('heuristic15 Jun 2026');
  await expect(today).not.toContainText('NaN');
  await expect(today).not.toContainText('undefined');
  const onToday = (await page.getByTestId('bio-dexa').innerText()).match(/\d+\.\d/)?.[0];
  expect(onToday).toBeTruthy();
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('method-dexa')).toContainText(`${onToday} y`);
  await expect(page.getByTestId('bio-dexa')).toContainText(onToday!);
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-dexa')).not.toHaveText('NONE YET');
});

test('a scan stored with an impossible date before the check does not hide the real one', async ({ page }) => {
  // The phone on 15 Dec 2026: a DEXA scan stored as 2026-15-12 (accepted before 1.10.0-alpha.24) sorted after the
  // real one of 3 Nov, and Today showed "scan 12 undefined 2026" with a DEXA age of NaN.
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill('1990-05-04');
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.evaluate(async () => {
    const units: Record<string, string> = { dexa_bmd_spine: 'g/cm²', dexa_bmd_hip: 'g/cm²', dexa_t_score: 'SD', dexa_z_score: 'SD', dexa_tbs: 'index', dexa_alm: 'kg', dexa_lean_sym: '%', dexa_vat: 'kg', dexa_ag_ratio: 'ratio', dexa_fmi: 'kg/m²' };
    const values: Record<string, number> = { dexa_bmd_spine: 1.0, dexa_bmd_hip: 0.9, dexa_t_score: -1, dexa_z_score: -0.5, dexa_tbs: 1.2, dexa_alm: 22, dexa_lean_sym: 92, dexa_vat: 1.2, dexa_ag_ratio: 1.1, dexa_fmi: 8 };
    const open = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((res, rej) => { open.onsuccess = () => res(open.result); open.onerror = () => rej(open.error); });
    const tx = db.transaction(['markerLogs', 'imports'], 'readwrite');
    const batch = tx.objectStore('imports').add({ createdAt: '2026-12-15T09:00:00.000Z', source: 'dexa', fileName: 'dexa_old.csv', rowsRead: 1, rowsAdded: 10, duplicates: 0, held: 0, kind: 'file' });
    batch.onsuccess = () => {
      for (const [metric, value] of Object.entries(values))
        tx.objectStore('markerLogs').add({ metric, date: '2026-15-12', value, unit: units[metric], source: 'dexa', tier: 'S', batchId: batch.result });
    };
    // Nine later imports (Health Connect syncs add one each), so the bad one is past the 8 that Past imports lists.
    for (let i = 0; i < 9; i++)
      tx.objectStore('imports').add({ createdAt: `2026-12-15T1${i}:00:00.000Z`, source: 'healthconnect', fileName: 'Health Connect', rowsRead: 0, rowsAdded: 0, duplicates: 0, held: 0, kind: 'file' });
    await new Promise((res) => (tx.oncomplete = res));
  });
  const csv = 'scan_date,bmd_spine,bmd_hip,t_score,z_score,tbs,alm_kg,lean_sym_pct,vat_kg,ag_ratio,fmi,height_cm\n2026-11-03,1.1,0.95,-0.5,0.3,1.3,24.5,96,0.8,0.9,5,175\n';
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'dexa.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('new-values')).toHaveText('11');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Added 11 values');
  await page.goto('/#/today/group/health');
  const card = page.getByTestId('bioage-card');
  await expect(card).toContainText('Calendar age 36.');
  await expect(card).toContainText('heuristic3 Nov 2026');
  await expect(card).not.toContainText('NaN');
  await expect(card).not.toContainText('undefined');
  const onToday = (await page.getByTestId('bio-dexa').innerText()).match(/\d+\.\d/)?.[0];
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('method-dexa')).toContainText(`${onToday} y`);
  await expect(page.getByTestId('method-dexa')).not.toContainText('NaN');

  // Past imports names the import that holds them, and only that one, however old; its Undo takes them away.
  await page.goto('/#/markers/import');
  const flagged = page.getByTestId('unreal-dates');
  await expect(flagged).toHaveCount(1);
  await expect(flagged).toHaveText(
    '10 values with a date that is not a real date ("2026-15-12", no month 15: 2026-12-15?), left out of every screen. Undo this import, then import the file again with the date fixed.'
  );
  const row = page.locator('.row', { has: flagged });
  await expect(row).toContainText('dexa_old.csv');
  await row.getByRole('button', { name: 'Undo' }).click();
  await row.getByRole('button', { name: 'Tap again' }).click();
  await expect(page.getByTestId('unreal-dates')).toHaveCount(0);
  await page.goto('/#/today/group/health');
  await expect(page.getByTestId('bio-dexa')).toContainText(onToday!);
});

test('Today has no biological-age card until a method has a value', async ({ page }) => {
  await page.goto('/#/today');
  await expect(page.getByTestId('this-week')).toBeVisible();
  await expect(page.getByTestId('bioage-card')).toHaveCount(0);
});
