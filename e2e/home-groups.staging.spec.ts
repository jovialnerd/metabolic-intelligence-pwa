import { expect, test, type Page } from '@playwright/test';

/**
 * Home and its six groups in staging (Phase 13; 1.10.0-alpha.70): the sixth tile, the Playbook, and the same
 * readings on Home, in the groups and in Map, for the demo person.
 */
const FIXTURE = 'tests/fixtures/baseline-2/mi-demo-backup-v5.json';

async function restore(page: Page, focus: string[]) {
  await page.clock.setFixedTime(new Date('2026-12-23T07:30:00'));
  await page.goto('./#/today/data');
  await page.getByTestId('restore-file').setInputFiles(FIXTURE);
  await page.getByTestId('restore-confirm').click();
  await expect(page.getByText('Restored.')).toBeVisible();
  await page.evaluate(async (focus) => {
    const db = await new Promise<IDBDatabase>((ok) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); });
    await new Promise<void>((ok) => {
      const t = db.transaction('settings', 'readwrite');
      t.objectStore('settings').put({ key: 'today.focus', value: focus });
      t.objectStore('settings').put({ key: 'today.firstweek', value: { steps: false, test: false } });
      t.oncomplete = () => ok();
    });
    db.close();
  }, focus);
}

const text = async (page: Page, id: string) => (await page.getByTestId(id).first().innerText()).replace(/\s+/g, ' ').trim();

test('six tiles with the Playbook; Home › Playbook leads to Your Playbook, which lights Home', async ({ page }) => {
  await page.goto('./#/today');
  await expect(page.getByTestId('group-tiles').locator('a')).toHaveText(['Readiness', 'Health', 'Body', 'Nutrition', 'Capabilities', 'Playbook']);
  await page.getByTestId('tile-playbook').click();
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Playbook');
  await page.getByTestId('group-link-playbook').click();
  await expect(page).toHaveURL(/#\/plan\/playbook$/);
  await expect(page.getByTestId('moved-title')).toHaveText('Your Playbook');
  await expect(page.getByTestId('nav-today')).toHaveAttribute('data-parent', 'plan');
  await page.goto('./#/plan');
  await expect(page.getByTestId('plan-switch').locator('a')).toHaveText(['Day', 'Training']);
});

test('the demo person: each card says the same on Home, in its group and in Map', async ({ page }) => {
  test.setTimeout(180_000);
  await restore(page, ['actions', 'recovery', 'sleeptime', 'bp', 'lipids', 'body', 'bioage', 'muscle']);
  await page.goto('./#/today');
  await page.reload();
  const ids = ['mini-recovery', 'last-recovery', 'mini-sleeptime', 'mini-bp', 'last-bp', 'mini-lipids', 'mini-muscle', 'focus-weight'];
  for (const id of ids) await expect(page.getByTestId(id).first()).toBeVisible();
  const home: Record<string, string> = {};
  for (const id of ids) home[id] = await text(page, id);
  const bioHome = await text(page, 'bioage-card');
  const where: Record<string, string> = {
    'mini-recovery': 'readiness', 'last-recovery': 'readiness', 'mini-sleeptime': 'readiness',
    'mini-bp': 'health', 'last-bp': 'health', 'mini-lipids': 'health', 'mini-muscle': 'body', 'focus-weight': 'body'
  };
  for (const g of ['readiness', 'health', 'body']) {
    await page.goto(`./#/today/group/${g}`);
    for (const [id, gg] of Object.entries(where)) {
      if (gg !== g) continue;
      await expect(page.getByTestId(id).first(), `${id} in ${g}`).toHaveText(home[id]!, { useInnerText: true });
    }
    if (g === 'health') expect(await text(page, 'bioage-card')).toBe(bioHome);
  }
  // Map › Body shows the scale's weight as Home does
  await page.goto('./#/markers/body');
  await expect(page.getByTestId('focus-weight').first()).toHaveText(home['focus-weight']!, { useInnerText: true });
  // 1.10.0-alpha.71: the Health card's five rows say what their own cards say; Body Composition's six readings
  await page.goto('./#/today/group/health');
  const hc = page.getByTestId('health-card');
  await expect(hc.locator('.srow')).toHaveCount(5);
  await expect(hc.locator('.srow b').first()).toHaveText('Blood Pressure');
  for (const id of ['bp', 'lipids']) {
    const num = home[`mini-${id}`]!.match(/\d[\d./]*/)![0];
    await expect(page.getByTestId(`health-${id}-v`)).toContainText(num);
  }
  await expect(page.getByTestId('health-lipids')).toContainText('Accomplishment');
  await expect(page.getByTestId('health-crp')).toContainText('Steady');
  await expect(page.getByTestId('health-bp')).toHaveAttribute('href', '#/today/insight/bp');
  await expect(hc).not.toContainText(/score|overall/i);
  await page.goto('./#/today/group/body');
  const body = page.getByTestId('focus-body');
  await expect(body.locator('.srow')).toHaveCount(5);
  await expect(page.getByTestId('body-change')).toHaveText('−0.3 kg in 30 days');
  await expect(page.getByTestId('body-fat-v')).toHaveText(/^17\.8\s*%$/);
  await expect(page.getByTestId('body-visceral')).toContainText('No reading yet');
  // no fat-free mass from the scale: weight minus fat mass on the same day, 77.8 − 13.87
  await expect(page.getByTestId('body-ffm')).toContainText('weight minus fat mass');
  await expect(page.getByTestId('body-ffm-v')).toHaveText(/^63\.93\s*kg$/);
  await expect(page.getByTestId('body-bone-v')).toHaveText(/^3\.3\s*kg$/);
  for (const id of ['fat', 'muscle', 'ffm', 'bone']) await expect(page.getByTestId(`body-${id}`).locator('svg.spark--sm')).toHaveCount(1);
  const bodyRows = await body.locator('.srow__v').allInnerTexts();
  await page.goto('./#/markers/body');
  await expect(page.getByTestId('focus-body').locator('.srow__v')).toHaveText(bodyRows, { useInnerText: true });
  // Training Week, Match Exposure and Match Day live under Plan › Training › Week
  await page.goto('./#/train/week');
  await expect(page.getByTestId('train-insights')).toContainText('Your Training Cards');
  await expect(page.getByTestId('insight-trainweek')).toBeVisible();
});
