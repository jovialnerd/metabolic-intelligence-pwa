import { expect, test } from '@playwright/test';

test('types a morning check-in, sees it on Today, edits it', async ({ page }) => {
  await page.goto('/#/today/readiness');
  await page.getByTestId('checkin-cta').click(); // no check-in yet: the button on the briefing card
  await expect(page.getByRole('heading', { name: 'Morning check-in', level: 1 })).toBeVisible();
  await page.getByRole('group', { name: 'Nightly Recharge' }).getByRole('button', { name: 'Good', exact: true }).click();
  await page.getByTestId('in-ans_charge').fill('-1.5');
  await page.getByTestId('in-hrv_rmssd_night').fill('48');
  await page.getByTestId('in-hr_night').fill('56');
  await page.getByTestId('in-breathing_rate_night').fill('14,5'); // decimal comma accepted in the form
  await page.getByTestId('in-sleep-h').fill('7');
  await page.getByTestId('in-sleep-m').fill('30');
  await page.getByTestId('in-sleep_score').fill('78');
  await page.getByRole('group', { name: 'Muscle soreness, 1 to 5' }).getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('group', { name: 'Knees, shoulders, Achilles, 1 to 5' }).getByRole('button', { name: '1', exact: true }).click();
  await page.getByRole('group', { name: 'Energy, 1 to 5' }).getByRole('button', { name: '4', exact: true }).click();
  await page.getByTestId('in-note').fill('Left knee a bit stiff');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toContainText('10 values saved');
  // 1.10.0-alpha.42 (board 105): the saved check-in leads to the briefing, on top of Today
  await page.getByRole('link', { name: 'See My Briefing ›' }).click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('focus-signals')).toContainText('48');
  await expect(page.getByTestId('focus-signals')).toContainText('7 h 30 min');

  // 1.10.0-alpha.37: the briefing. One morning: a status (Steady, the default) while your usual builds over 5 mornings.
  const card = page.getByTestId('briefing');
  await expect(card.getByTestId('briefing-status')).toHaveText('Steady');
  await expect(card.getByTestId('briefing-foot')).toHaveText('Your usual builds over 5 mornings · 0 so far');
  await expect(card.getByTestId('briefing-signals')).toContainText('Energy 4');
  await expect(card.getByTestId('briefing-signals')).toContainText('Needs 3 nights in 7');
  const body = page.getByTestId('body');
  for (const text of ['Soreness: 2/5', 'Light', 'Joints: 1/5', 'None', 'Energy: 4/5', 'Good', 'Left knee a bit stiff']) await expect(body).toContainText(text);
  await expect(page.getByTestId('checkin-cta')).toHaveCount(0); // logged: no check-in button
  await card.getByTestId('briefing-why').click(); // Why this status, its own screen (board 104)
  await expect(page.getByTestId('why-night')).toContainText('HRV 48 ms. One night is noisy');
  await page.getByTestId('sub-back').click();

  await card.getByRole('link', { name: 'Edit check-in' }).click();
  await expect(page.getByTestId('in-hrv_rmssd_night')).toHaveValue('48');
  await page.getByTestId('in-hrv_rmssd_night').fill('52');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toContainText('1 value saved');
  await page.getByRole('link', { name: 'See My Briefing ›' }).click();
  await page.getByTestId('briefing').getByTestId('briefing-why').click();
  await expect(page.getByTestId('why-night')).toContainText('HRV 52 ms');
  await page.goto('/#/today');
  await expect(page.getByTestId('focus-signals')).toContainText('52');
});

test('asks before saving an unusual value, and reads nothing it cannot parse', async ({ page }) => {
  await page.goto('/#/today/checkin');
  await page.getByTestId('in-hr_night').fill('5x');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByRole('alert')).toContainText('Heart rate: "5x" is not a number');
  await page.getByTestId('in-hr_night').fill('150');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByRole('alert')).toContainText('outside 30–110 bpm');
  await page.getByRole('button', { name: 'Save anyway' }).click();
  await expect(page.getByTestId('checkin-saved')).toContainText('1 value saved');
});

test('downloads the morning template and imports a filled-in CSV', async ({ page }) => {
  await page.goto('/#/markers/import');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('template').click()]);
  expect(download.suggestedFilename()).toBe('polar_daily.csv');
  const template = await (await download.createReadStream()).toArray();
  const text = Buffer.concat(template).toString('utf8');
  const filled = `${text}2026-12-07,51,55,14.1,1.2,4,7.25,80,2,1,4,,\n2026-12-08,47,57,,,3,6.90,71,3,2,3,,"Late match"\n`; // 1.10.0-alpha.36: a stress column before the note
  await page.getByTestId('import-file').setInputFiles({ name: 'polar_daily.csv', mimeType: 'text/csv', buffer: Buffer.from(filled) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Morning Check-In CSV');
  await page.getByTestId('read').click();
  await expect(page.getByTestId('new-values')).toHaveText('18');
  await expect(page.getByTestId('new-checkins')).toHaveText('2');
  await expect(page.getByTestId('check')).toBeVisible();
  await expect(page.getByText('1 example row: the template’s example, not a real morning')).toBeVisible();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Added 18 values');
});
