import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Home and its six groups (Phase 13, boards 171–172; 1.10.0-alpha.70): Today is Home, with the group tiles over
 * My Focus and Edit beside its head; each tile opens its group; Plan keeps Day and Training; the Stack is Home ›
 * Nutrition's; Health Score is Capabilities; new lists leave the labs and scans to their groups.
 */
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).include('main').analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

test('Home: the title, the bar, five tiles in this build (no Playbook), then the switch and My Focus with Edit', async ({ page }) => {
  await page.goto('/#/today');
  await expect(page.locator('h1.mainhead__t')).toHaveText('Home');
  await expect(page.getByTestId('nav-today')).toContainText('Home');
  const tiles = page.getByTestId('group-tiles').locator('a');
  await expect(tiles).toHaveText(['Readiness', 'Health', 'Body', 'Nutrition', 'Capabilities']);
  await expect(page.getByTestId('tile-playbook')).toHaveCount(0);
  // the tiles sit over the switch, and the head over My Focus under it
  const yTiles = (await page.getByTestId('group-tiles').boundingBox())!.y;
  const ySwitch = (await page.getByTestId('today-switch').boundingBox())!.y;
  const yHead = (await page.getByTestId('myfocus-head').boundingBox())!.y;
  expect(yTiles).toBeLessThan(ySwitch);
  expect(ySwitch).toBeLessThan(yHead);
  // a tile is one short block: the name right under the icon (Nova, 24 December)
  const box = (await page.getByTestId('tile-readiness').boundingBox())!;
  expect(box.height).toBeLessThan(100);
  expect(await serious(page)).toEqual([]);
  // the tiles stay over Week and Month too
  await page.getByTestId('tab-week').click();
  await expect(page.getByTestId('group-tiles')).toBeVisible();
  await expect(page.getByTestId('myfocus-head')).toHaveCount(0);
  await page.getByTestId('tab-focus').click();
  await page.getByTestId('myfocus-edit').click();
  await expect(page).toHaveURL(/#\/today\/focus$/);
  await expect(page.locator('h1.picktitle')).toHaveText('Edit My Focus');
});

for (const [id, name, card] of [
  ['readiness', 'Readiness', 'focus-readiness'],
  ['health', 'Health', 'bioage-empty'],
  ['body', 'Body', 'focus-body'],
  ['nutrition', 'Nutrition', 'group-link-stack'],
  ['capabilities', 'Capabilities', 'focus-health']
] as const) {
  test(`Home › ${name}: back to Home, its line, its cards`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/#/today');
    await page.getByTestId(`tile-${id}`).click();
    await expect(page).toHaveURL(new RegExp(`#/today/group/${id}$`));
    await expect(page.getByTestId('sub-crumb')).toHaveText(`Home › ${name}`);
    await expect(page.locator('h1.group__t')).toHaveText(name);
    await expect(page.getByTestId(card).first()).toBeVisible();
    // Home stays lit in the bar, one level down
    await expect(page.getByTestId('nav-today')).toHaveAttribute('aria-current', 'page');
    expect(await serious(page)).toEqual([]);
    await page.getByTestId('sub-back').click();
    await expect(page).toHaveURL(/#\/today$/);
    expect(errors).toEqual([]);
  });
}

test('Nutrition leads to Your Stack and Usual Diet; Plan keeps Day and Training; the Stack lights Home', async ({ page }) => {
  await page.goto('/#/today/group/nutrition');
  await expect(page.getByTestId('group-link-diet')).toHaveAttribute('href', '#/markers/profile/diet');
  await page.getByTestId('group-link-stack').click();
  await expect(page).toHaveURL(/#\/stack/);
  await expect(page.getByTestId('moved-title')).toHaveText('Your Stack');
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Nutrition › Your Stack');
  await expect(page.getByTestId('nav-today')).toHaveAttribute('data-parent', 'stack');
  await expect(page.getByTestId('plan-switch')).toHaveCount(0);
  await page.getByTestId('sub-back').click();
  await expect(page).toHaveURL(/#\/today\/group\/nutrition$/);
  await page.goto('/#/plan');
  await expect(page.getByTestId('plan-switch').locator('a')).toHaveText(['Day', 'Training']);
  await expect(page.getByTestId('nav-plan')).toHaveAttribute('aria-current', 'page');
});

test('Health Score is Capabilities, on its card and in Edit My Focus', async ({ page }) => {
  await page.goto('/#/today/group/capabilities');
  await expect(page.getByTestId('focus-health')).toContainText('Capabilities');
  await expect(page.getByTestId('focus-health')).not.toContainText('Health Score');
  await page.goto('/#/today/focus');
  await expect(page.locator('main')).toContainText('Capabilities');
  await expect(page.locator('main')).not.toContainText('Health Score');
});

test('a new list leaves Biological Age to Home › Health; an unknown group says so', async ({ page }) => {
  await page.goto('/#/today');
  await expect(page.getByTestId('myfocus-head')).toBeVisible();
  await expect(page.getByTestId('bioage-empty')).toHaveCount(0);
  await page.goto('/#/today/group/health');
  await expect(page.getByTestId('bioage-empty')).toBeVisible();
  // 1.10.0-alpha.71: the Health card leads Home › Health; with nothing measured, Body Composition says so
  await expect(page.getByTestId('health-card')).toBeVisible();
  // 1.10.0-alpha.73: the Glycation Map is staging's alone: no card, no page, not in Edit My Focus
  await expect(page.getByTestId('bioage-card').or(page.getByTestId('bioage-empty')).first()).toBeVisible();
  await expect(page.getByTestId('glycation-card')).toHaveCount(0);
  await expect(page.locator('.group__note')).toHaveText('Labs, blood pressure and arterial stiffness, and Biological Age');
  await page.goto('/#/today/glycation');
  await expect(page.getByTestId('glycation-map')).toHaveCount(0);
  await expect(page.getByTestId('myfocus-head')).toBeVisible();
  await page.goto('/#/today/focus');
  await expect(page.getByText('Glycation Map', { exact: true })).toHaveCount(0);
  await page.goto('/#/today/group/body');
  await expect(page.getByTestId('focus-body')).toContainText('No scale readings yet');
  await page.goto('/#/today/group/nowhere');
  await expect(page.locator('main')).toContainText('This group is not in this build.');
  // the Playbook's group is staging's alone
  await page.goto('/#/today/group/playbook');
  await expect(page.locator('main')).toContainText('This group is not in this build.');
});
