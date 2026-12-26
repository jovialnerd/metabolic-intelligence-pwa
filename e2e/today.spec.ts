import { expect, test } from '@playwright/test';

test('the briefing before a check-in: no status yet, the check-in button, and the plan sits inside it (1.10.0-alpha.37)', async ({ page }) => {
  await page.goto('/#/today/readiness');
  const brief = page.getByTestId('briefing');
  await expect(brief.getByTestId('briefing-status')).toHaveText('No Status Yet');
  await expect(brief.getByTestId('briefing-lead')).toHaveText('Your status and today’s three come with the check-in: about 45 seconds.');
  await expect(brief.getByTestId('plan-line')).toBeVisible();
  await expect(brief.getByTestId('briefing-why')).toHaveCount(0);
  await expect(page.getByTestId('why')).toContainText('No Status Yet');
  await expect(page.getByTestId('why-rule')).toContainText('Recover: two separate signals below your usual at once');
  await expect(page.locator('main')).not.toContainText(/\bREADY\b|Go lighter|EASY DAY|CAUTION/);
});

test('no check-in yet: Your Numbers waits, the briefing asks for the check-in, and the body card too', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('briefing')).toContainText('No Status Yet');
  const nums = page.getByTestId('focus-readiness');
  await expect(nums).toContainText('Your Numbers');
  // no watch yet: the check-in and effort stand in for the night signals
  await expect(nums).toContainText('Energy · 7 days');
  await expect(nums).toContainText('Add a watch for HRV and night heart rate.');
  await nums.click();
  await expect(page).toHaveURL(/#\/today\/readiness$/);
  await expect(page.getByTestId('briefing-signals')).toContainText('Session effort');
  await expect(page.getByTestId('briefing-signals')).toContainText('Rate each workout');
  // 1.10.0-alpha.42: Why this status is a screen of its own; before a check-in it carries the briefing and its button
  await expect(page.getByTestId('why-h1')).toHaveText('No Status Yet');
  await page.getByTestId('checkin-cta').click();
  await expect(page).toHaveURL(/#\/today\/checkin/);
  // the body card, one level down from Today
  await page.goto('/#/today/body');
  await expect(page.getByTestId('body')).toContainText('Soreness, joints, energy and stress are part of the morning check-in');
});

test('this week’s momentum: counts against your own targets, and a recovery target met is the win', async ({ page }) => {
  await page.goto('/');
  const week = page.getByTestId('this-week');
  await expect(week).toContainText('This Week’s Momentum');
  await expect(week.getByRole('img', { name: 'Mornings logged: 0 of 7' })).toBeVisible();
  await expect(week.getByRole('link', { name: 'Set a target' })).toBeVisible();
  await expect(page.getByTestId('win')).toHaveCount(0);
  await page.goto('/#/train/recovery');
  await page.getByTestId('add-protocol').click();
  await page.getByTestId('add-sauna').click();
  await page.getByTestId('log-sauna').click();
  await expect(page.getByTestId('protocol-sauna')).toContainText('1 of 2');
  await page.waitForTimeout(1100); // each log is stamped to the second
  await page.getByTestId('log-sauna').click();
  await expect(page.getByTestId('protocol-sauna')).toContainText('2 of 2');
  await page.goto('/');
  await expect(page.getByTestId('this-week')).toContainText('2 of 2');
  await expect(page.getByTestId('win')).toContainText('Recovery target met');
  await page.getByTestId('review-link').click();
  await expect(page).toHaveURL(/#\/insights/);
});

test('the top of Today: no greeting or date line; your photo or initial, 42 px, opens You', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('greeting')).toHaveCount(0);
  await expect(page.locator('.datepill')).toHaveCount(0);
  const avatar = page.locator('.avatar-link .avatar');
  await expect(avatar.locator('svg')).toBeVisible(); // no name yet: a person icon
  expect((await avatar.boundingBox())!.width).toBe(42);
  await page.goto('/#/markers/profile');
  await page.getByTestId('name').fill('  Alex ');
  // a 4×2 PNG: cropped to a square and shrunk on the phone
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAFElEQVR4XmM8EWDDAANMcBYDAwMAILoBWIGWNOQAAAAASUVORK5CYII=', 'base64');
  await page.getByTestId('photo').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.photo-row img')).toBeVisible();
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/');
  await expect(page.locator('.avatar-link .avatar img')).toHaveAttribute('src', /^data:image\/jpeg/);
  await page.goto('/#/markers/profile');
  await expect(page.getByTestId('name')).toHaveValue('Alex');
  await page.getByTestId('photo-remove').click();
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/');
  await expect(page.locator('.avatar-link .avatar')).toHaveText('A');
  await page.locator('.avatar-link').click();
  await expect(page).toHaveURL(/#\/you$/); // 1.10.0-alpha.30: the avatar opens You; Profile & inputs is its first row
  await page.getByTestId('your-data').getByRole('link', { name: /^Profile & inputs/ }).click();
  await expect(page).toHaveURL(/#\/markers\/profile$/);
});
