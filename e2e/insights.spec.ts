import { expect, test } from '@playwright/test';

test('phone size: Insights is not in the tab bar', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('nav.tabs a.tabs__wide')).toBeHidden();
});

test('phone size: the review is in Today › Week, Today stays lit in the dock, and Network says it is best wide', async ({ page }) => {
  await page.goto('/#/today');
  // 1.10.0-alpha.42: the review button left the header (navigation blueprint); the review is Today › Week
  await page.getByTestId('tab-week').click();
  await page.getByTestId('review-link').click();
  await expect(page).toHaveURL(/#\/insights$/);
  await expect(page.getByTestId('step-data')).toBeVisible();
  const todayTab = page.locator('nav.tabs a[href="#/today"]');
  await expect(todayTab).toHaveAttribute('data-parent', 'insights');
  await expect(todayTab).toHaveCSS('background-color', 'rgb(255, 243, 218)'); // lit by its fill, no coloured border (v1.8)
  await page.goto('/#/insights/network');
  await expect(page.getByTestId('network-phone-note')).toBeVisible();
  await page.goto('/#/today');
  await expect(todayTab).toHaveAttribute('aria-current', 'page');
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

  test('Weekly review: tab, four steps, then the long game folded below', async ({ page }) => {
    await page.goto('/');
    const link = page.locator('nav.tabs a.tabs__wide');
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/#\/insights/);
    for (const id of ['step-data', 'step-recovery', 'step-changes', 'step-done']) await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId('review-bioage')).toContainText('No method has a value yet');
    await page.getByTestId('coverage').locator('summary').click();
    await expect(page.getByTestId('coverage').locator('table')).toBeVisible();
    await page.getByTestId('pillars').locator('summary').click();
    await page.getByTestId('pillars').getByRole('link', { name: /Training Protocol/ }).click();
    await expect(page).toHaveURL(/#\/train\/week$/);
  });

  test('Network: picking a system shows its category, markers and links', async ({ page }) => {
    await page.goto('/#/insights/network');
    await expect(page.getByTestId('network')).toBeVisible();
    await expect(page.getByTestId('network-phone-note')).toBeHidden();
    // no dashboard in this browser: the built-in reference draws the cascade links (1.10.0-alpha.18)
    await expect(page.getByTestId('network')).toHaveAttribute('aria-label', /with [1-9]\d* cascade links/);
    await page.getByTestId('node-mtor').click();
    await expect(page.getByTestId('node-mtor')).toHaveAttribute('aria-pressed', 'true');
    const detail = page.getByTestId('node-detail');
    await expect(detail).toContainText('mTOR');
    await expect(detail).toContainText('Marker category');
    await expect(detail).toContainText('Cascade links');
  });
});

test('guided review on a Sunday: Inbox lists it, each step says what to add, and the week is marked reviewed', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T10:00:00'));
  await page.goto('/#/inbox');
  await expect(page.getByTestId('alert-review')).toContainText('Your Sunday review is ready');
  await page.getByTestId('alert-review').click();
  await expect(page.getByTestId('review-week')).toContainText('Week of 7–13 Dec 2026');
  const data = page.getByTestId('step-data');
  await expect(data).toContainText('TO DO');
  await expect(page.getByTestId('data-mornings')).toContainText('0 of 7 mornings with HRV');
  await expect(page.getByTestId('data-mornings').getByRole('link', { name: 'Log a morning ›' })).toHaveAttribute('href', '#/today/checkin');
  await expect(page.getByTestId('data-labs')).toHaveCount(0); // never entered: listed on the Inputs hub, not in the weekly steps
  await expect(page.getByTestId('recovery-readout')).toContainText('range builds after 14 nights of HRV'); // 1.10.0-alpha.37: the briefing's range
  await expect(page.getByTestId('change-week')).toContainText('Next week has no training pattern yet');
  await page.getByTestId('review-note').fill('Good week; add a second sauna.');
  await page.getByTestId('mark-reviewed').click();
  await expect(page.getByTestId('reviewed')).toContainText('Reviewed 13 Dec 2026');
  await expect(page.getByTestId('reviewed')).toContainText('add a second sauna');
  await expect(page.getByTestId('step-done')).toContainText('REVIEWED');
  await page.getByTestId('week-prev').click();
  await expect(page.getByTestId('review-week')).toContainText('30 Nov – 6 Dec 2026');
  await expect(page.getByTestId('step-done')).toContainText('NOT YET');
  await expect(page.getByTestId('week-next')).toBeEnabled();
  await page.getByTestId('week-next').click();
  await expect(page.getByTestId('week-next')).toBeDisabled();
  await page.goto('/#/today');
  await expect(page.getByTestId('week-reviewed')).toContainText('This week is reviewed');
  await page.goto('/#/insights');
  await page.getByTestId('undo-review').click();
  await expect(page.getByTestId('step-done')).toContainText('NOT YET');
});
