import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** 1.10.0-alpha.30, navigation build 1: four places in a floating bar, Add beside it, You and Inbox in Today's header. */

test('the bar: Home, Plan, Map, Library and Add, the same everywhere; each place lights for its own screens', async ({ page }) => {
  await page.goto('/');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar.getByRole('link')).toHaveText(['Home', 'Plan', 'Map', 'Library']); // Home since 1.10.0-alpha.70
  await expect(page.getByTestId('nav-add')).toHaveText('Add');
  await expect(page.getByTestId('nav-today')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('nav-plan').click();
  await expect(page).toHaveURL(/#\/plan$/);
  await expect(page.getByTestId('day-plan')).toBeVisible();
  await expect(page.getByTestId('plan-day')).toHaveAttribute('aria-current', 'page');
  // Training and Stack are Plan's, at their old addresses
  await page.getByTestId('plan-train').click();
  await expect(page).toHaveURL(/#\/train$/);
  await expect(page.getByTestId('nav-plan')).toHaveAttribute('data-parent', 'train');
  await expect(page.getByTestId('plan-train')).toHaveAttribute('aria-current', 'page');
  // 1.10.0-alpha.70: the Stack is Home › Nutrition's, so it lights Home; Plan keeps Day and Training
  await expect(page.getByTestId('plan-stack')).toHaveCount(0);
  await page.goto('/#/stack');
  await expect(page.getByTestId('nav-today')).toHaveAttribute('data-parent', 'stack');
  await page.getByTestId('nav-map').click();
  await expect(page).toHaveURL(/#\/markers$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Map');
  await expect(page.getByTestId('nav-map')).toHaveAttribute('aria-current', 'page');
  // tab bar targets stay at least 44 px
  for (const id of ['nav-today', 'nav-plan', 'nav-map', 'nav-library', 'nav-add']) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.height, id).toBeGreaterThanOrEqual(44);
    expect(box.width, id).toBeGreaterThanOrEqual(44);
  }
});

test('old addresses go to the new places, and Back does not return to the old one', async ({ page }) => {
  await page.goto('/#/today/settings');
  await expect(page).toHaveURL(/#\/you$/);
  await expect(page.getByTestId('you')).toBeVisible();
  await page.goto('/#/today/plan');
  await expect(page).toHaveURL(/#\/plan$/);
  await page.goto('/#/today');
  await page.evaluate(() => { location.hash = '#/today/settings'; });
  await expect(page).toHaveURL(/#\/you$/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/today$/);
});

test('Add: one sheet with every way in; Escape, Close, the scrim and Back shut it; a tile opens its screen', async ({ page }) => {
  await page.goto('/#/plan');
  await page.getByTestId('nav-add').click();
  const sheet = page.getByRole('dialog', { name: 'Add' });
  await expect(sheet).toBeVisible();
  await expect(page.getByTestId('nav-add')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('add-checkin')).toBeFocused();
  await expect(page.getByTestId('add-checkin')).toContainText('Morning check-in');
  await expect(sheet.locator('.addtile')).toHaveCount(7);
  for (const t of await sheet.locator('.addtile').all()) await expect(t.locator('.addto')).not.toBeEmpty(); // every tile says where it lands
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/#\/plan$/);
  await page.getByTestId('nav-add').click();
  await page.getByTestId('add-close').click();
  await expect(sheet).toHaveCount(0);
  await page.getByTestId('nav-add').click();
  await page.getByTestId('add-scrim').click({ position: { x: 20, y: 20 } });
  await expect(sheet).toHaveCount(0);
  await page.getByTestId('nav-add').click();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/#\/plan$/);
  // a tile goes to its screen; Back returns to where Add was opened
  await page.getByTestId('nav-add').click();
  await page.getByTestId('add-lab').click();
  await expect(page).toHaveURL(/#\/markers\/lab$/);
  await expect(sheet).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/#\/plan$/);
  await page.getByTestId('nav-add').click();
  await page.getByTestId('add-checkin').click();
  await expect(page).toHaveURL(/#\/today\/checkin$/);
});

test('the one-time "new layout" card: only on a phone that holds data, and gone for good once dismissed', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('tab-focus')).toBeVisible();
  await expect(page.getByTestId('moved-card')).toHaveCount(0); // a new phone has nothing that moved
  await page.goto('/#/today/checkin');
  await page.getByTestId('in-hrv_rmssd_night').fill('50');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toBeVisible();
  await page.goto('/');
  // 1.10.0-alpha.64 (board 157): one-time cards wait behind one line, "N things for you"
  await expect(page.getByTestId('for-you-open')).toContainText('What moved in the app');
  await page.getByTestId('for-you-open').click();
  const card = page.getByTestId('moved-card');
  await expect(card).toContainText('Stack → Home › Nutrition › Your Stack.');
  await expect(card).toContainText('Add: the round button beside the bar.');
  await page.getByTestId('moved-ok').click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('tab-focus')).toBeVisible();
  await expect(card).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`accessibility (${scheme}): the bar, the Add sheet, You and Inbox`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const check = async () => {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    };
    for (const h of ['/#/you', '/#/inbox', '/#/plan']) {
      await page.goto(h);
      await expect(page.locator('main.screen')).toBeVisible();
      await check();
    }
    await page.getByTestId('nav-add').click();
    await expect(page.getByRole('dialog', { name: 'Add' })).toBeVisible();
    await check();
  });
}
