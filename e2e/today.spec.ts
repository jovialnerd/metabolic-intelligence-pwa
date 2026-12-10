import { expect, test } from '@playwright/test';

test('readiness hero: no verdict yet, the rule opens in words, and the plan sits inside it', async ({ page }) => {
  await page.goto('/');
  const hero = page.getByTestId('readiness');
  await expect(hero).toContainText('NO VERDICT');
  await expect(hero.getByRole('img', { name: 'No readiness verdict yet' })).toBeVisible();
  await expect(hero.getByTestId('plan-line')).toBeVisible();
  await expect(page.getByTestId('readiness-rule')).toHaveCount(0);
  await hero.getByTestId('readiness-why').click();
  await expect(page.getByTestId('readiness-rule')).toContainText('7-night band');
  await expect(hero.getByTestId('readiness-why')).toHaveAttribute('aria-expanded', 'true');
});

test('no check-in yet: a check-in button, the baseline being built, and the body card asks for the check-in', async ({ page }) => {
  await page.goto('/');
  const hero = page.getByTestId('readiness');
  await expect(hero).toContainText('Unlock today’s plan');
  await expect(page.getByTestId('baseline')).toContainText('HRV 0 of 5 nights · heart rate 0 of 14 nights');
  await expect(page.getByTestId('tiles')).toContainText('Building your band · 0 of 5 nights');
  await expect(page.getByTestId('body')).toContainText('Soreness, joints and energy are part of the morning check-in');
  await expect(page.getByTestId('daily-line')).toBeVisible();
  await page.getByTestId('checkin-cta').click();
  await expect(page).toHaveURL(/#\/today\/checkin/);
});

test('this week’s momentum: counts against your own targets, and a recovery target met is the win', async ({ page }) => {
  await page.goto('/');
  const week = page.getByTestId('this-week');
  await expect(week).toContainText('This week’s momentum');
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

test('greeting: plain without a name; with the Profile name and photo it greets you, and the photo shows', async ({ page }) => {
  await page.goto('/');
  const greet = page.getByTestId('greeting');
  await expect(greet.getByRole('heading', { level: 1 })).toHaveText(/^(Good (morning|afternoon|evening)|Welcome back)!$/);
  await expect(greet).toContainText('Log this morning’s numbers');
  await page.goto('/#/markers/profile');
  await page.getByTestId('name').fill('  Alex ');
  // a 4×2 PNG: cropped to a square and shrunk on the phone
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAFElEQVR4XmM8EWDDAANMcBYDAwMAILoBWIGWNOQAAAAASUVORK5CYII=', 'base64');
  await page.getByTestId('photo').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.photo-row img')).toBeVisible();
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/');
  await expect(page.getByTestId('greeting').getByRole('heading', { level: 1 })).toHaveText(/^(Good (morning|afternoon|evening)|Welcome back), Alex!$/);
  await expect(page.locator('.greet .avatar img')).toHaveAttribute('src', /^data:image\/jpeg/);
  await page.goto('/#/markers/profile');
  await expect(page.getByTestId('name')).toHaveValue('Alex');
  await page.getByTestId('photo-remove').click();
  await page.getByTestId('save-personal').click();
  await page.goto('/');
  await expect(page.locator('.greet .avatar')).toHaveText('A');
});
