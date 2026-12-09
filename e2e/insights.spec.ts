import { expect, test } from '@playwright/test';

test('phone size: Insights is not in the tab bar', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('nav.tabs a.tabs__wide')).toBeHidden();
});

test('typed entries can be undone: a jump on the spot, a recovery log, and from Data', async ({ page }) => {
  await page.goto('/#/train/rfd');
  const tests = page.getByTestId('field-tests');
  await tests.getByTestId('log-cmj_height').fill('40');
  await tests.getByTestId('save-cmj_height').click();
  await expect(tests.getByRole('status').first()).toContainText('Saved 40 cm');
  await tests.getByTestId('undo-cmj_height').click();
  await expect(tests.getByRole('status').first()).toContainText('Removed.');
  await expect(page.getByTestId('capacities')).not.toContainText('40 cm');

  await page.goto('/#/train/recovery');
  await page.getByTestId('add-protocol').click();
  await page.getByTestId('add-sauna').click();
  await page.getByTestId('log-sauna').click();
  await expect(page.getByTestId('protocol-sauna')).toContainText('1 of 2');
  await page.getByTestId('undo-log-sauna').click();
  await expect(page.getByTestId('protocol-sauna')).toContainText('0 of 2');

  await page.getByTestId('log-sauna').click();
  await expect(page.getByTestId('protocol-sauna')).toContainText('1 of 2');
  await page.goto('/#/today/data');
  const typed = page.getByTestId('typed-entries');
  await expect(typed).toContainText('Sauna');
  await typed.getByRole('button', { name: 'Undo' }).first().click();
  await typed.getByRole('button', { name: 'Tap to undo' }).click();
  await expect(page.getByTestId('typed-entries')).toHaveCount(0);
  await page.goto('/#/train/recovery');
  await expect(page.getByTestId('protocol-sauna')).toContainText('0 of 2');
});

test.describe('wide screen', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });

  test('Weekly review: tab, pillars, KPIs, bio-age and coverage', async ({ page }) => {
    await page.goto('/');
    const link = page.locator('nav.tabs a.tabs__wide');
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/#\/insights/);
    await expect(page.getByTestId('pillars')).toContainText('Training Protocol');
    await expect(page.getByTestId('review-kpis')).toContainText('HRV');
    await expect(page.getByTestId('review-bioage')).toContainText('PhenoAge');
    await expect(page.getByTestId('coverage')).toBeVisible();
  });

  test('Network: picking a system shows its category, markers and links', async ({ page }) => {
    await page.goto('/#/insights/network');
    await expect(page.getByTestId('network')).toBeVisible();
    await page.getByTestId('network-import').click(); // no dashboard in this browser yet: the note links to its import
    await expect(page.getByRole('heading', { name: 'Choose the dashboard page' })).toBeVisible();
    await page.goBack();
    await page.getByTestId('node-mtor').click();
    await expect(page.getByTestId('node-mtor')).toHaveAttribute('aria-pressed', 'true');
    const detail = page.getByTestId('node-detail');
    await expect(detail).toContainText('mTOR');
    await expect(detail).toContainText('v08 category');
    await expect(detail).toContainText('Cascade links');
  });
});
