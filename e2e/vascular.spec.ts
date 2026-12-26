import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

/**
 * 1.10 Vascular age: the card on Markers › Bio-age, its detail, My Focus and the weekly review all show the same
 * estimate. Made-up readings dated around today: a weigh-in every 10 days around 8.6 m/s, a cuff reading every
 * 15 days at 128/81 (never on a weigh-in morning), and Withings' own vascular age.
 */

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const wobble = (k: number) => (k < 3 ? [0, 0.1, -0.1][k]! : Math.round(Math.sin(k * 1.7) * 30) / 100);

function withings(): Buffer {
  const pwv = Array.from({ length: 36 }, (_, k) => `"${day(5 + 10 * k)} 07:10:00",${(8.6 + wobble(k)).toFixed(2)}`);
  const bp = Array.from({ length: 24 }, (_, k) => `"${day(3 + 15 * k)} 07:30:00",58,128,81,`);
  const files = {
    'README.txt': "Below are the details of the data you've exported from Health Mate:\n",
    'weight.csv': ['Date,"Weight (kg)","Fat mass (kg)","Bone mass (kg)","Muscle mass (kg)","Hydration (kg)",Comments', `"${day(5)} 07:10:00",81.00,,,,,`].join('\n'),
    'bp.csv': ['Date,"Heart rate",Systolic,Diastolic,Comments', ...bp].join('\n'),
    'pwv.csv': ['date,value', ...pwv].join('\n'),
    'other.csv': ['type,date,value,unit,position', `"Vascular age","${day(5)} 07:10:00",66,`].join('\n')
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
}

async function setUp(page: Page) {
  const born = new Date();
  born.setFullYear(born.getFullYear() - 56, born.getMonth() - 6);
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(`${born.getFullYear()}-${String(born.getMonth() + 1).padStart(2, '0')}-01`);
  await page.getByTestId('save-personal').click();
  await page.goto('/#/you');
  await page.getByRole('link', { name: /Import a file/ }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'Withings_data.zip', mimeType: 'application/zip', buffer: withings() });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('check')).toBeVisible();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

test('Bio-age shows the Vascular age card below the methods, and its detail agrees', async ({ page }) => {
  await setUp(page);
  await page.goto('/#/markers/bioage');
  const section = page.getByTestId('bioage-vascular');
  await expect(section).toContainText('Beside Your Biological Age');
  await expect(section).toContainText('not part of it');
  const card = page.getByTestId('insight-vascular');
  await expect(card).toContainText('Vascular Age');
  await expect(card).toContainText('Steady');
  await expect(card).toContainText(/Steady over 1[12] months/);
  await expect(card.locator('.fcard__big')).toHaveText('about 54 y');
  await expect(card).toContainText('you’re 56 · could be 39–66');
  await expect(card).toContainText('normal, 128/81 on average over 12 months');
  await expect(card).toContainText('Try: Take a cuff reading the same morning as a weigh-in');
  await expect(card).not.toContainText('Talk to a clinician');
  // It sits after the methods card: biological age stays the labs-and-scans methods.
  const methodsY = (await page.getByTestId('method-dexa').boundingBox())!.y;
  expect((await section.boundingBox())!.y).toBeGreaterThan(methodsY);

  await card.click();
  await expect(page).toHaveURL(/#\/markers\/bioage\/vascular$/);
  const detail = page.getByTestId('insight-detail');
  await expect(detail.getByRole('heading', { level: 1 })).toHaveText('Vascular Age');
  await expect(detail).toContainText('· estimate');
  await expect(page.getByTestId('vasc-estimate')).toContainText('about 54 y');
  await expect(page.getByTestId('vasc-estimate')).toContainText('Here that spans 39 to 66');
  await expect(page.getByRole('img', { name: /Estimate about 54, could be 39 to 66; your calendar age 56/ })).toBeVisible();
  await expect(page.getByTestId('vasc-trend')).toContainText('PWV 8.6 m/s from 3 readings');
  await expect(detail).toContainText('12-month home average: normal, 128/81 (24 readings)');
  const group = page.getByTestId('vasc-group');
  await expect(group.locator('tr[aria-current="true"]')).toContainText('Normal · you');
  await expect(group.locator('tr[aria-current="true"]')).toContainText('54 y');
  await expect(group).toContainText('Optimal');
  await expect(group).toContainText('61 y');
  await expect(group).toContainText('High normal');
  await expect(group).toContainText('51 y');
  await expect(page.getByTestId('vasc-withings')).toContainText('66 y');
  await expect(detail).toContainText('Low evidence');
  await expect(detail).toContainText('Not part of your biological age');
  await page.getByRole('link', { name: 'Back to Bio-age' }).click();
  await expect(page).toHaveURL(/#\/markers\/bioage$/);
});

/** A real DEXA scan with height, so the Biological age card has a method beside vascular age. */
async function dexa(page: Page) {
  await page.goto('/#/markers/profile/dexa');
  await page.getByTestId('entry-date').fill(day(20));
  const typed: [string, string][] = [
    ['dexa_bmd_spine', '1.1'], ['dexa_bmd_hip', '0.95'], ['dexa_t_score', '-0.5'], ['dexa_tbs', '1.3'], ['dexa_alm', '24.5'],
    ['dexa_lean_sym', '96'], ['dexa_vat', '0.8'], ['dexa_ag_ratio', '0.9'], ['dexa_fmi', '5'], ['height', '1.75']
  ];
  for (const [id, v] of typed) await page.getByTestId(`in-${id}`).fill(v);
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 10 Values');
}

test('in My Focus vascular age is a tile in the Biological age card, not a card of its own', async ({ page }) => {
  await setUp(page);
  await dexa(page);
  await page.goto('/#/today/group/health') // Biological Age lives in Home › Health (1.10.0-alpha.70);
  const bio = page.getByTestId('bioage-card');
  await expect(bio.getByTestId('bio-dexa')).toBeVisible();
  const tile = bio.getByTestId('bio-vascular');
  await expect(tile).toContainText('Vascular');
  await expect(tile.locator('.btile__age')).toHaveText('about 54 y');
  await expect(tile).toContainText('estimate · could be 39–66');
  await expect(tile).not.toContainText('younger');
  await expect(bio.getByRole('heading', { level: 2 })).toHaveText('Your Biological Age'); // vascular age never makes the headline
  await expect(page.getByTestId('insight-vascular')).toHaveCount(0);
  // My Focus carries the data only: each tile's source and date, no notes. The notes stay on the Bio-age tab.
  await expect(bio.getByTestId('bio-dexa')).toContainText(/heuristic\d{1,2} \w{3} \d{4}/);
  await expect(bio).not.toContainText('Differences use your age on each date');
  await expect(bio).not.toContainText('the dashboard’s heuristic');
  await page.goto('/#/today/bioage');
  await expect(page.getByTestId('bioage-card')).toContainText('Differences use your age on each date');
  await page.goto('/#/today/group/health');
  if (process.env.VASC_SHOTS) {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(200);
      await bio.screenshot({ path: `${process.env.VASC_SHOTS}/${scheme}-focus-bioage.png` });
    }
  }
  await tile.click();
  await expect(page).toHaveURL(/#\/markers\/bioage\/vascular$/);
  await expect(page.getByTestId('vasc-estimate')).toContainText('about 54 y');
  await expect(page.getByTestId('vasc-in-focus')).toContainText('inside the Biological Age card');
  await expect(page.getByTestId('insight-pin')).toHaveCount(0);

  await page.goto('/#/today/focus');
  await expect(page.getByTestId('pick-vascular')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('PhenoAge, KDM, DEXA and vascular age');
});

test('the same estimate in the weekly review and next to Arterial stiffness', async ({ page }) => {
  await setUp(page);

  await page.goto('/#/insights/cards');
  const row = page.getByTestId('row-vascular');
  await expect(row).toContainText(/Steady over 1[12] months/);
  await row.click();
  await expect(page).toHaveURL(/#\/today\/insight\/vascular$/);
  await expect(page.getByTestId('vasc-estimate')).toContainText('about 54 y');
  await expect(page.getByRole('link', { name: 'Back to Insights for you' })).toBeVisible();

  await page.goto('/#/today/insight/pwv');
  await expect(page.getByTestId('insight-detail')).toContainText('8.6 m/s');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`accessibility (${scheme}): the Vascular age card and its detail with data`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await setUp(page);
    for (const route of ['/#/markers/bioage', '/#/markers/bioage/vascular']) {
      await page.goto(route);
      await expect(page.getByTestId(route.endsWith('vascular') ? 'vasc-group' : 'insight-vascular')).toBeVisible();
      await page.waitForTimeout(300);
      if (process.env.VASC_SHOTS) await page.screenshot({ path: `${process.env.VASC_SHOTS}/${scheme}-${route.endsWith('vascular') ? 'detail' : 'bioage'}.png`, fullPage: true });
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    }
  });
}
