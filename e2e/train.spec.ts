import { expect, test } from '@playwright/test';

test('week pattern sets the plan line on Today', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('plan-line')).toContainText('Set your usual week');
  await page.goto('/#/train');
  const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
  await page.getByTestId(`type-${wd}-rest`).click();
  await expect(page.getByTestId(`type-${wd}-rest`)).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/');
  await expect(page.getByTestId('plan-line')).toContainText('Rest day');
});

test('match day: the plan follows the first serve; caffeine is counted against 400 mg', async ({ page }) => {
  await page.goto('/#/train/match');
  await page.getByTestId('first-serve').fill('11:30');
  const plan = page.getByTestId('match-plan');
  await expect(plan).toContainText('08:30');
  await expect(plan).toContainText('Beetroot Powder 5 g');
  await expect(plan).toContainText('10:30');
  await expect(plan).toContainText('Caffeine 200 mg');
  await page.getByTestId('match-save').click();
  await expect(page.getByTestId('match-save')).toHaveText('Saved');
  await page.getByTestId('caf-200').click();
  await page.getByTestId('caf-100').click();
  await expect(page.getByTestId('caffeine')).toContainText('300 / 400 mg');
  await page.getByTestId('caf-200').click();
  await expect(page.getByTestId('caffeine')).toContainText('Above the 400 mg a day');
});

test('field tests: a jump in cm is stored, and a baseline appears after three entries', async ({ page }) => {
  await page.goto('/#/train/rfd');
  const tests = page.getByTestId('field-tests');
  for (const cm of ['40', '41', '42']) {
    await tests.getByTestId('log-cmj_height').fill(cm);
    await tests.getByTestId('save-cmj_height').click();
    await expect(tests.getByRole('status').first()).toContainText(`Saved ${cm} cm`);
    await page.waitForTimeout(1100); // each attempt is stamped to the second
  }
  await expect(page.getByTestId('capacities')).toContainText('42 cm');
  await expect(tests).toContainText('Baseline 41 cm; latest +2%');
});

test('recovery: add a protocol, log a session, see it counted this week', async ({ page }) => {
  await page.goto('/#/train/recovery');
  await page.getByTestId('add-protocol').click();
  await page.getByTestId('add-sauna').click();
  await expect(page.getByTestId('protocol-sauna')).toContainText('0 of 2');
  await page.getByTestId('log-sauna').click();
  await expect(page.getByTestId('protocol-sauna')).toContainText('1 of 2');
  await page.goto('/#/train');
  await expect(page.getByTestId('week')).toContainText('1 sessions logged this week');
});
