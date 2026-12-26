import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Opening Today, Option B (board 160; 1.10.0-alpha.65): layouts by profile. You › Today's Layout, "Start From a
 * Layout" in Edit Today, a locked top with your cards under it, and Your Cards at the bottom.
 */
const y = async (page: Page, id: string) => (await page.getByTestId(id).first().boundingBox())!.y;

test('You › Today’s Layout: picked from the start until you choose; Athlete puts readiness and load first', async ({ page }) => {
  await page.goto('/#/you');
  await expect(page.getByTestId('layout-row')).toContainText('How Today opens: Busy mornings');
  await page.getByTestId('layout-row').click();
  await expect(page).toHaveURL(/#\/you\/layout$/);
  await expect(page.getByTestId('layout-from')).toHaveText('How Today opens. Chosen from your answers at the start: Busy mornings.');
  await expect(page.getByTestId('layout-pick-busy')).toHaveAttribute('aria-checked', 'true');
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.getByTestId('layout-pick-athlete').click();
  await expect(page.getByTestId('layout-pick-athlete')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('layout-from')).toContainText('You chose Athlete');
  await page.goto('/#/today');
  await expect(page.getByTestId('top-three')).toContainText('Your Top Three');
  await expect(page.getByTestId('focus-cardio')).toBeVisible();
  await expect(page.getByTestId('focus-signals')).toBeVisible();
  // Three for Today, Cardio Load, Night Signals, then More for Today
  expect(await y(page, 'actions')).toBeLessThan(await y(page, 'focus-cardio'));
  expect(await y(page, 'focus-cardio')).toBeLessThan(await y(page, 'focus-signals'));
  expect(await y(page, 'focus-signals')).toBeLessThan(await y(page, 'more-today'));
  expect(await y(page, 'more-today')).toBeLessThan(await y(page, 'insight-feed'));
  await expect(page.getByTestId('your-cards')).toContainText('Your layout, Athlete, sets the top of Today.');
  await page.reload();
  await expect(page.getByTestId('your-cards')).toContainText('Your layout, Athlete');
});

test('Edit Today: the top is locked; the cards under it move and hide; a layout chip changes the top', async ({ page }) => {
  await page.goto('/#/today/focus');
  await page.getByTestId('layout-athlete').click();
  await expect(page.getByTestId('edit-layout')).toContainText('Top of Your Layout: Athlete');
  for (const id of ['actions', 'cardio', 'signals']) await expect(page.getByTestId(`top-${id}`)).toBeVisible();
  // no handle or tick for the top's cards
  await expect(page.getByTestId('order-cardio')).toHaveCount(0);
  await expect(page.getByTestId('pick-signals')).toHaveCount(0);
  // the week first under the top, Latest Workout hidden
  const handle = page.getByTestId('order-week');
  await handle.focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
  await expect(page.locator('[aria-live="polite"]')).toContainText('This Week moved to place 1 of');
  await page.getByTestId('pick-workout').uncheck();
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  expect(await y(page, 'focus-signals')).toBeLessThan(await y(page, 'this-week'));
  expect(await y(page, 'this-week')).toBeLessThan(await y(page, 'insight-feed'));
  await expect(page.getByTestId('focus-workout')).toHaveCount(0);
  // Busy mornings: the same cards under one top card, the week still first among them
  await page.goto('/#/today/focus');
  await page.getByTestId('layout-busy').click();
  await page.getByTestId('focus-confirm').click();
  await expect(page.getByTestId('top-three')).toContainText('Your Top Card');
  expect(await y(page, 'more-today')).toBeLessThan(await y(page, 'this-week'));
  expect(await y(page, 'this-week')).toBeLessThan(await y(page, 'insight-feed'));
});

test('the Coach layout: the framework, no personal scores', async ({ page }) => {
  await page.goto('/#/today/focus');
  await page.getByTestId('layout-coach').click();
  await expect(page.getByTestId('edit-layout')).toContainText('1. Explore the Framework');
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('focus-explore')).toBeVisible();
  await expect(page.getByTestId('more-today')).toHaveCount(0);
  await expect(page.getByTestId('insight-feed')).toHaveCount(0);
  await expect(page.getByTestId('your-cards')).toContainText('It shows no other cards.');
  // the morning card stays on top
  await expect(page.getByTestId('briefing')).toBeVisible();
});
