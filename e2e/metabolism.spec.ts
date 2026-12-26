import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// 1.10.0-alpha.28: Markers › Metabolism, Phase 1 of the "Longevity marker categories" design (boards 61–65). The 32 v08
// categories, each with your readings beside the values at 25 and at your age, what to measure, and the graded
// supplements, nutrients and upper limits that concern it. The numbers must match Health Score and Stack.
// 1.10.0-alpha.43 (Phase 5 build 3, boards 88, 95, 96): the list is Map › Categories, by family; a category's page leads
// with Where You Stand, its markers, where each value came from and what the evidence says.

/** Today's date minus `years`, so the age is the same whenever the test runs. */
const bornYearsAgo = (years: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - years); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10); };

/** No serious or critical axe-core issue (WCAG 2.1 A and AA), with real data on the page. */
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
}

async function birthDate(page: Page, years: number) {
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(bornYearsAgo(years));
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
}

test('Map › Categories lists all 32 by family, from the lenses; an education-only category’s page', async ({ page }) => {
  await page.goto('/#/markers');
  await page.getByRole('navigation', { name: 'Map lenses' }).getByRole('link', { name: 'Categories' }).click();
  await expect(page).toHaveURL(/#\/markers\/cats$/);
  await expect(page.getByRole('heading', { name: 'Map', level: 1 })).toBeVisible();
  await expect(page.getByTestId('lens-cats')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('cats-switch')).toHaveCount(0); // no capacity of yours on this phone: all 32 at once
  await expect(page.getByTestId('met-summary')).toContainText('32 Longevity Marker Categories');
  await expect(page.getByTestId('cats-count')).toContainText('0 of 32 measured');
  await expect(page.getByTestId('met-count-scored')).toHaveText('10 Scored by age');
  // 1.10.0-alpha.29: TSH by age, the hs-CRP groups, electrolytes and PT/INR move 2, 3, 16 and 18 to range
  await expect(page.getByTestId('met-count-range')).toHaveText('8 Healthy range');
  // 1.10.0-alpha.57: "Needs data first" read wrong once the test was there; what these three lack is a reference by age
  await expect(page.getByTestId('met-count-needs')).toHaveText('3 No age reference yet');
  await expect(page.getByTestId('met-count-learn')).toHaveText('11 Learn');
  // Seven families, every category once; 20 is listed, marked watch-list only
  await expect(page.locator('[data-testid^="fam-"] h2')).toHaveText(['Fuel & Metabolism', 'Heart & Organs', 'Defence & Repair', 'Hormones & Recovery', 'Muscle & Structure', 'Brain & Senses', 'Ageing Biology']);
  await expect(page.locator('a.maprow')).toHaveCount(32);
  await expect(page.getByTestId('cat-line-20')).toHaveText('Watch-list only: no routine test yet');
  await expect(page.getByTestId('cat-line-9')).toContainText('Specialty and research tests only');
  await expect(page.getByTestId('cat-line-8')).toContainText('Waits for a sleep reference by age');
  await expect(page.getByTestId('cat-line-13')).toContainText('Add apolipoprotein B at the next draw');
  await expect(page.getByTestId('cat-13-fresh')).toHaveText('Not measured yet'); // the chip beside it says where: a lab
  await expect(page.getByTestId('cat-13').locator('.maptier')).toHaveText('Lab');
  await expect(page.getByTestId('cat-22').locator('.maptier')).toHaveText('Home');
  await expect(page.getByTestId('map-values-link')).toContainText('Nothing yet.');
  await axe(page);

  // An education-only page: no graded supplement, the watch-list folded
  await page.getByTestId('cat-9').click();
  await expect(page).toHaveURL(/#\/markers\/cat\/9$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Map › Categories › Cell homeostasis');
  await expect(page.getByTestId('cat-name')).toHaveText('Cell Homeostasis');
  await expect(page.getByTestId('cat-meta')).toContainText('Ageing Biology · ');
  await expect(page.getByTestId('cat-meta')).toContainText('feeds Aerobic Capacity');
  await expect(page.getByTestId('cat-urgency')).toHaveText('No alert');
  await expect(page.getByTestId('cat-measured')).toHaveText(/^0 of \d+ measured$/);
  await expect(page.getByTestId('cat-prov')).toHaveCount(0); // nothing measured, so nothing to trace
  await expect(page.getByTestId('cat-evidence')).toContainText('Nothing graded for this category yet');
  await expect(page.getByTestId('cat-headline')).toContainText('Specialty and research tests only');
  await expect(page.getByTestId('cat-no-supps')).toBeVisible();
  await expect(page.getByTestId('cat-watch').locator('summary')).toHaveText('Not enough evidence yet (12)'); // pack v10
  await page.getByTestId('cat-watch').locator('summary').click();
  await expect(page.getByTestId('cat-watch')).toContainText('Urolithin A');
  // What it reflects, Simply or Science
  await expect(page.getByTestId('cat-simply')).toContainText('How cells clear out and repair their worn parts');
  await page.getByTestId('cat-what').getByRole('button', { name: 'Science' }).click();
  await expect(page.getByTestId('cat-science')).toContainText('autophagy, protein quality control');
  await expect(page.getByTestId('cat-what').getByRole('button', { name: 'Science' })).toHaveAttribute('aria-pressed', 'true');
  // Foods from data pack v10: none graded for 9 (its rows sit on the watch-list)
  await expect(page.getByTestId('cat-foods')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to Categories' }).click();
  await expect(page).toHaveURL(/#\/markers\/cats$/);
});

test('a scored category compares your field tests with 25 and your age, the same as Health Score', async ({ page }) => {
  await birthDate(page, 56);
  await page.goto('/#/train/rfd');
  await page.getByTestId('log-grip_strength').fill('40');
  await page.getByTestId('save-grip_strength').click();
  await expect(page.getByText('Saved 40 kg.')).toBeVisible();
  await page.getByTestId('log-gait_speed_max').fill('3.8');
  await page.getByTestId('save-gait_speed_max').click();
  await expect(page.getByText(/Saved 3.8 s for 10 m/)).toBeVisible();
  await page.getByTestId('sts-rises').fill('25');
  await page.getByTestId('save-sts').click();
  await expect(page.getByText(/Saved 25 stands/)).toBeVisible();

  await page.goto('/#/markers/metabolism'); // the old address leads to Map › Categories, all 32
  await expect(page).toHaveURL(/#\/markers\/cats\/all$/);
  await expect(page.getByTestId('cat-line-22')).toContainText('3 of 3 measured read younger than your age');
  await expect(page.getByTestId('cat-22-fresh')).toHaveText(/^Measured today · 3 of \d+ markers$/);
  await page.getByTestId('cat-22').click();
  await expect(page.getByTestId('cat-name')).toHaveText('Neuromuscular Function');
  await expect(page.getByTestId('cat-headline')).toContainText('3 of 3 measured read younger than your age');
  await expect(page.getByTestId('cat-readings').getByRole('heading', { level: 2 })).toHaveText('Where You Stand');
  await expect(page.getByTestId('cat-bars-key')).toHaveText('Each reading beside the values at 25 and at your age.');
  await expect(page.getByTestId('cat-signals')).toContainText('Who was studied');
  await expect(page.getByTestId('cat-urgency')).toHaveText('No alert');
  // Markers, measured first; where each value came from, typed by you today, with no due date for a field test
  await expect(page.locator('[data-testid^="mk-"][data-measured]').first()).toHaveAttribute('data-measured', 'yes');
  await expect(page.getByTestId('prov-grip_strength')).toContainText('1 reading · last today');
  await expect(page.getByTestId('prov-grip_strength')).toHaveAttribute('data-fresh', 'any');
  await expect(page.getByTestId('cat-prov-note')).toContainText('Stored on this phone only');
  await expect(page.getByTestId('cat-evidence')).toContainText('graded food');
  const bars = (m: string) => page.getByTestId(`bars-${m}`).locator('.hs-bar__value');
  await expect(bars('grip_strength')).toHaveText(['39', '40', '37.5']);
  await expect(bars('sts_30s')).toHaveText(['26.6', '25', '22.7']);
  await expect(bars('gait_speed_max')).toHaveText(['2.75', '2.63', '2.56']);
  await expect(page.getByTestId('verdict-gait_speed_max')).toHaveText('Better than your age’s value. Reads like about 46.');
  await expect(page.getByTestId('verdict-grip_strength')).toHaveText('Better than your age’s value. No “reads like” age: the values peak at 30–35, not at 25.');
  await expect(page.getByTestId('verdict-sts_30s')).toContainText('the values peak at 30–39');
  await expect(page.getByTestId('last-grip_strength')).toContainText('Last reading 40 kg');
  // What moves it: v08's graded supplements for 22, your stack marked, the watch-list folded, EPA + DHA against its limit
  await expect(page.getByTestId('supp-I01')).toContainText('Creatine Monohydrate');
  await expect(page.getByTestId('instack-I01')).toBeVisible();
  await expect(page.getByTestId('supp-I06')).toContainText('Delivers EPA 0.59 g, DHA 0.4 g');
  await expect(page.getByTestId('cat-watch').locator('summary')).toHaveText('Not enough evidence yet (7)');
  await expect(page.getByTestId('limit-epa_dha_combined')).toContainText('Within');
  // Foods from data pack v10 (workbook v03 grades them row by row): beets at B open, the three at C folded
  await expect(page.getByTestId('pfood-I84')).toContainText('Beets (whole, juice)');
  await expect(page.getByTestId('pfood-I84')).toContainText('B here');
  await expect(page.getByTestId('cat-foods-rest').locator('summary')).toHaveText('Graded C or D (3)');
  await axe(page);

  // The same readings and references on Health Score
  await page.goto('/#/today/health');
  const cap = (i: number) => page.getByTestId(`cap-${i}`).locator('.hs-bar__value');
  await expect(cap(1)).toHaveText(['39', '40', '37.5']);
  await expect(cap(2)).toHaveText(['26.6', '25', '22.7']);
  await expect(cap(7)).toHaveText(['2.75', '2.63', '2.56']);
});

test('a range category shows lab values without a verdict, and the Stack check’s limits', async ({ page }) => {
  await birthDate(page, 56);
  const labs = ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting', '2026-10-14,LifeLabs,vitamin_d,78,nmol/L,,,yes', '2026-10-14,LifeLabs,b12,420,pmol/L,,,yes', '2026-10-14,LifeLabs,ferritin,96,ug/L,30,400,yes', '2026-10-14,LifeLabs,folate,9,ng/mL,,,yes'].join('\n');
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'labs.csv', mimeType: 'text/csv', buffer: Buffer.from(labs) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();

  await page.goto('/#/markers/metabolism/12'); // the old address leads to the category in Map
  await expect(page).toHaveURL(/#\/markers\/cat\/12$/);
  await expect(page.getByTestId('cat-name')).toHaveText('Micronutrient Status');
  await expect(page.getByTestId('cat-headline')).toContainText('4 of 16 markers measured');
  await expect(page.getByTestId('read-vitamin_d_25oh')).toContainText('no verdict');
  await expect(page.getByTestId('bars-vitamin_d_25oh').locator('.hs-bar__value')).toHaveText(['60.4', '78', '62.1']);
  await expect(page.getByTestId('verdict-vitamin_d_25oh')).toHaveCount(0);
  await expect(page.getByTestId('read-ferritin')).toContainText('No published value by age');
  // Healthy ranges: sourced where one value fits all adults (IOM 2011), the lab's printed range where it does not
  await expect(page.getByTestId('range-vitamin_d_25oh')).toContainText('Healthy range: 50–125 nmol/L');
  await expect(page.getByTestId('range-vitamin_d_25oh')).toContainText('Yours is within it.');
  await expect(page.getByTestId('range-ferritin')).toContainText('Your lab’s range: 30–400 µg/L. Yours is within it.');
  await expect(page.getByTestId('range-b12')).toContainText('this reading has no printed range stored');
  await expect(page.getByTestId('last-folate')).toContainText('20.4 nmol/L');
  await expect(page.getByTestId('cat-measured')).toHaveText('4 of 16 measured');
  await expect(page.getByTestId('prov-ferritin')).toContainText('1 reading · last 14 Oct 2026');
  // pack v10: two foods graded C for 12, folded; magnesium glycinate and D3 + K2 at B lead the supplements
  await expect(page.getByTestId('cat-no-foods')).toBeVisible();
  await expect(page.getByTestId('cat-foods-rest').locator('summary')).toHaveText('Graded C or D (2)');
  await expect(page.getByTestId('cat-moves').locator('[data-testid^="supp-"] b').first()).toHaveText('Magnesium Glycinate');
  await expect(page.getByTestId('supp-I24')).toContainText('approximate composition');
  // Data pack v09: 0.5 g glycinate, and the supplement limit counts supplement forms only (glycinate, whey,
  // ashwagandha), not the food powders
  await expect(page.getByTestId('limit-magnesium')).toContainText('90.8 mg');
  await expect(page.getByTestId('limit-magnesium')).toContainText('supplement forms');
  await expect(page.getByTestId('limit-magnesium')).toContainText('Within');
  await axe(page);

  // The Stack screen counts the same 90.8 mg
  await page.goto('/#/stack');
  await expect(page.locator('.ulrow').filter({ hasText: 'Magnesium' })).toContainText('90.8 / 250 mg');
  await expect(page.locator('.ulrow').filter({ hasText: 'Magnesium' })).toContainText('supplement forms');
});

test('My Focus › Metabolism and Health Score › Categories Behind It link into the category pages (boards 66–67)', async ({ page }) => {
  await page.goto('/#/today/focus');
  await page.getByTestId('pick-metabolism').check();
  await page.getByTestId('focus-confirm').click();
  await page.goto('/#/today');
  const card = page.getByTestId('focus-metabolism');
  await expect(card).toContainText('The first three categories');
  await expect(card.getByTestId('focus-met-1')).toContainText('Energy Metabolism');
  await expect(card.getByTestId('focus-met-next')).toContainText('add fasting glucose at the next draw for 1 Energy Metabolism');
  await card.click();
  await expect(page).toHaveURL(/#\/markers\/cats\/all$/);

  await page.goto('/#/today/health/2'); // the old address of a capacity leads to Map › that capacity
  await expect(page).toHaveURL(/#\/markers\/cap\/2$/);
  await expect(page.getByTestId('map-crumb')).toHaveText('Map › Athletic Drive');
  const cats = page.getByTestId('detail-categories');
  await expect(cats.getByRole('heading', { level: 2 })).toHaveText('Athletic Drive');
  await expect(page.getByTestId('cap-lit')).toHaveText('0 of 5');
  // nothing measured: the easiest to measure first, a home test
  await expect(cats.locator('a.maprow').first()).toContainText('Neuromuscular Function');
  await expect(page.getByTestId('detail-cat-22')).toContainText('Measures it directly');
  await expect(page.getByTestId('detail-cat-27')).toContainText('Through mTOR');
  await expect(page.getByTestId('detail-cat-27')).toContainText('Also feeds');
  await axe(page);
  await page.getByTestId('detail-cat-22').click();
  await expect(page).toHaveURL(/#\/markers\/cat\/22$/);
  await expect(page.getByTestId('cat-name')).toHaveText('Neuromuscular Function');
  await expect(page.getByTestId('sub-crumb')).toHaveText('Map › Athletic Drive › Neuromuscular');
  await page.getByTestId('sub-back').click();
  await expect(page).toHaveURL(/#\/markers\/cap\/power$/);
});
