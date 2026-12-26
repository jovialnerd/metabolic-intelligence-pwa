import { expect, test, type Page } from '@playwright/test';
import { HEALTH_HTML } from '../tests/unit/import-fixtures';

/**
 * v1.7: Today's switch (one switch since 1.10.0-alpha.42), the cards you choose (Edit → picker → Confirm), and the Health Score.
 * The Health Score numbers are the made-up page's, worked out in tests/unit/health.test.ts.
 */

// The cards of Today, directly in the feed or in the wrapper a loaded card sits in (1.10.0-alpha.64)
const CARD_IDS = ['[data-testid^="focus-"]:not([data-testid="focus-none"])', '[data-testid="insight-feed"]', '[data-testid="body"]', '[data-testid="this-week"]', '[data-testid="bioage-empty"]', '[data-testid="bioage-card"]', '[data-testid="daily-line"]', '[data-testid="yesterday-today"]'];
const cards = (page: Page) => page.locator(CARD_IDS.flatMap((c) => [`main > ${c}`, `main > .lazy-snapwrap > ${c}`]).join(', '));

async function importHealth(page: Page) {
  await page.goto('/#/markers/import/dashboard');
  await page.getByTestId('import-file').setInputFiles({ name: 'Personalized_BioAge_CellHomeostasis.html', mimeType: 'text/html', buffer: Buffer.from(HEALTH_HTML) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

test('Today | Week | Month switch what Today shows; the old tiles open one level down, with a way back', async ({ page }) => {
  await page.goto('/');
  // 1.10.0-alpha.42 (Phase 5 build 2, boards 93 and 103): one switch under the header instead of seven tiles
  const sw = page.getByTestId('today-switch');
  await expect(sw.getByRole('link')).toHaveText(['Today', 'Week', 'Month']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth)); // nothing widens the page
  await expect(page.getByTestId('tab-focus')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible(); // Home since 1.10.0-alpha.70
  await expect(page.getByTestId('today-date')).toBeVisible();
  await expect(page.getByTestId('review-head')).toHaveCount(0); // the weekly review is Today › Week
  for (const [tab, id] of [['week', 'this-week'], ['month', 'month-story']] as const) {
    await page.getByTestId(`tab-${tab}`).click();
    await expect(page).toHaveURL(new RegExp(`#/today/${tab}$`));
    await expect(page.getByTestId(`tab-${tab}`)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId('your-cards')).toHaveCount(0);
  }
  await page.getByTestId('tab-focus').click();
  await expect(page.getByTestId('tab-focus')).toHaveAttribute('aria-current', 'page');
  // Phase 5 build 3 (1.10.0-alpha.43): Health Score, Body and Bio-age moved to Map; their old addresses lead there
  await expect(page.getByTestId('today-more')).toHaveCount(0);
  const moved: [string, string, string, string][] = [['health', 'markers/caps', 'health-summary', 'cap'], ['body', 'markers/body', 'focus-body', 'body'], ['bioage', 'markers/bioage', 'bioage-heading', 'bio']];
  for (const [tab, to, id, lens] of moved) {
    await page.goto(`/#/today/${tab}`);
    await expect(page).toHaveURL(new RegExp(`#/${to}$`));
    await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId(`lens-${lens}`)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('nav-map')).toHaveAttribute('aria-current', 'page');
  }
  await page.goto('/#/today/readiness');
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Briefing');
  await expect(page.getByTestId('why-screen')).toBeVisible();
  await expect(page.getByTestId('pack-status')).toHaveCount(0); // settings are in You
});

test('My Focus: the default cards, Edit to untick, add, reorder by keyboard, Confirm; kept after a reload', async ({ page }) => {
  await page.goto('/');
  // 1.10.0-alpha.70: Biological Age left the default list (it lives in Home › Health)
  await expect(cards(page)).toHaveCount(9);
  await expect(cards(page).first()).toHaveAttribute('data-testid', 'insight-feed'); // 1.10: the insight feed comes first
  await expect(cards(page).nth(1)).toHaveAttribute('data-testid', 'yesterday-today'); // 1.10.0-alpha.47: board 79
  await expect(page.getByTestId('focus-workout')).toContainText('No workouts yet'); // 1.10: the latest workout, after the night signals
  await expect(page.getByTestId('focus-cardio')).toContainText('Cardio Load needs your resting heart rate and weighting curve'); // 1.10.0-alpha.35
  await expect(page.getByTestId('focus-readiness')).toBeVisible();
  await expect(page.getByTestId('focus-plan')).toBeVisible();
  await expect(page.getByTestId('focus-signals')).toBeVisible();
  await page.getByTestId('focus-edit-link').click();
  await expect(page).toHaveURL(/#\/today\/focus$/);
  await expect(page.getByTestId('focus-confirm')).toBeDisabled();
  await page.getByTestId('pick-signals').uncheck();
  await page.getByTestId('pick-flags').check();
  await page.getByTestId('pick-health').check();
  // Stack check to the top with the keyboard on its ≡ handle
  const handle = page.getByTestId('order-flags');
  await handle.focus();
  // Do Next (1.10.0-alpha.49) is in the list too; without a setup it has no reading to name, so it draws nothing
  // 1.10.0-alpha.64: Three for Today and Today in Motion are in the list too (14 cards)
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
  await expect(page.getByTestId('order-flags')).toBeFocused();
  // 1.10.0-alpha.65: the list holds the cards under the layout's top (Busy mornings: Three for Today)
  await expect(page.locator('[aria-live="polite"]')).toContainText('Stack Check moved to place 1 of 12 under the layout’s top.');
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  const order = ['focus-flags', 'insight-feed', 'yesterday-today', 'focus-readiness', 'focus-plan', 'focus-workout', 'focus-cardio', 'body', 'this-week', 'focus-health'];
  await expect(cards(page)).toHaveCount(order.length);
  for (const [i, id] of order.entries()) await expect(cards(page).nth(i)).toHaveAttribute('data-testid', id);
  await expect(page.getByTestId('focus-signals')).toHaveCount(0);
  await page.reload();
  await expect(cards(page).first()).toHaveAttribute('data-testid', 'focus-flags');
  await expect(cards(page)).toHaveCount(order.length);
  // Left out as a card, still on Today: the night signals are in the briefing on top
  await expect(page.getByTestId('briefing-signals')).toBeVisible();
});

test('Edit without Confirm changes nothing; Reset to default, then Confirm, brings the default back', async ({ page }) => {
  await page.goto('/#/today/focus');
  await page.getByTestId('pick-readiness').uncheck();
  await page.getByRole('link', { name: 'Back to Home without saving' }).click();
  await expect(page.getByTestId('focus-readiness')).toBeVisible();
  await page.goto('/#/today/focus');
  // Three for Today stays: it is the Busy mornings layout's top, locked (1.10.0-alpha.65)
  await expect(page.getByTestId('top-actions')).toBeVisible();
  await expect(page.getByTestId('pick-actions')).toHaveCount(0);
  for (const id of ['insights', 'pairs', 'motion', 'next', 'readiness', 'plan', 'signals', 'workout', 'cardio', 'feel', 'bioage', 'week']) await page.getByTestId(`pick-${id}`).uncheck();
  await page.getByTestId('focus-confirm').click();
  await expect(cards(page)).toHaveCount(0);
  await expect(page.getByTestId('top-three')).toContainText('Your Top Card');
  await expect(page.locator('main > .lazy-snapwrap > [data-testid="actions"]')).toBeVisible();
  await page.goto('/#/today/focus');
  await page.getByTestId('focus-reset').click();
  await page.getByTestId('focus-confirm').click();
  await expect(cards(page)).toHaveCount(9); // 1.10.0-alpha.70: without Biological Age. The default, with Yesterday → Today since 1.10.0-alpha.47 (Do Next draws nothing without a setup)
  await expect(page.getByTestId('do-next')).toHaveCount(0);
});

test('the card choice travels in the backup: export, change it, restore, and My Focus follows', async ({ page }) => {
  await page.goto('/#/today/focus');
  await page.getByTestId('pick-week').uncheck();
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('focus-readiness')).toBeVisible();
  await expect(page.getByTestId('this-week')).toHaveCount(0);
  await page.goto('/#/today/data');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
  const file = Buffer.concat(await (await download.createReadStream()).toArray());
  const dump = JSON.parse(file.toString('utf8')) as { data: { data: { tableName: string; rows: { key: string }[] }[] } };
  expect(dump.data.data.find((t) => t.tableName === 'settings')?.rows.some((r) => r.key === 'today.focus')).toBe(true);
  await page.goto('/#/today/focus');
  await page.getByTestId('focus-reset').click();
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('this-week')).toBeVisible();
  await page.goto('/#/today/data');
  await page.getByTestId('restore-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: file });
  await page.getByTestId('restore-confirm').click();
  await expect(page.getByText('Restored.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('focus-readiness')).toBeVisible();
  await expect(page.getByTestId('this-week')).toHaveCount(0);
});

test('Health Score: your measurements beside age 25 and your own age, the same on the tab, a capacity’s page, My Focus and Train', async ({ page }) => {
  // 1.10.0-alpha.19: no fixed 33 or 65, no supplement points; a 36-year-old is compared with age 25 and with 35 (grip comes every 5 years).
  const born = new Date(); born.setFullYear(born.getFullYear() - 36); born.setDate(born.getDate() - 30);
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(born.toISOString().slice(0, 10));
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/#/train/rfd');
  await page.getByTestId('log-grip_strength').fill('44');
  await page.getByTestId('save-grip_strength').click();
  await expect(page.getByText('Saved 44 kg.')).toBeVisible();
  // 1.10.0-alpha.26: grip is the measure of maximal strength (it was neuromuscular function's).
  await expect(page.getByTestId('capacity-strength').getByTestId('ageref-grip_strength')).toHaveText('Age 25 · 39 · your age, at 35 · 41 kg');
  await page.goto('/#/today/health');
  await expect(page.getByTestId('health-score')).toHaveText('1 of 8 measured');
  await expect(page.getByTestId('health-ages')).toContainText('at 25 and at your age, 36');
  await expect(page.getByTestId('cap-1')).toContainText('Maximal Strength');
  await expect(page.getByTestId('cap-1').locator('.hs-bar__label')).toHaveText(['Age 25', 'You', 'Your age']);
  await expect(page.getByTestId('cap-1').locator('.hs-bar__value')).toHaveText(['39', '44', '41']);
  await expect(page.getByTestId('cap-1')).toContainText('Grip strength 44 kg');
  await expect(page.getByTestId('cap-7')).toContainText('Not tested yet · fastest walk over 10 m (cat. 22)');
  await expect(page.locator('main')).not.toContainText(/\b(33|65)\b/);
  await page.getByTestId('cap-1').click();
  await expect(page).toHaveURL(/#\/markers\/cap\/strength$/); // Map › a capacity (Today › Health Score before 1.10.0-alpha.43)
  await expect(page.getByTestId('map-crumb')).toHaveText('Map › Maximal Strength');
  await expect(page.getByTestId('detail-categories').getByRole('heading', { level: 2 })).toHaveText('Maximal Strength');
  // grip is category 22: its row is measured, first, with when and where
  await expect(page.getByTestId('detail-categories').locator('a.maprow').first()).toHaveAttribute('data-testid', 'detail-cat-22');
  await expect(page.getByTestId('graph-cat-22')).toHaveAttribute('data-lit', 'yes');
  await expect(page.getByTestId('detail-prov')).toHaveText('1 reading · last today'); // no source words since 1.10.0-alpha.67
  await expect(page.getByTestId('detail-refs').getByRole('heading')).toHaveText('Age 25 · You · Age at 35');
  await expect(page.getByTestId('detail-how')).toHaveText('Grip strength, median, kg; your age (36): at 35.');
  await expect(page.getByTestId('detail-refs').getByRole('link', { name: 'Dodds 2014' })).toHaveAttribute('href', 'https://doi.org/10.1371/journal.pone.0113637');
  await expect(page.getByTestId('detail-systems').getByRole('link', { name: /mTOR/ })).toHaveAttribute('href', '#/library/system/mtor');
  await expect(page.locator('main')).not.toContainText(/\b(33|65)\b/);
  await page.goto('/#/today/focus');
  await page.getByTestId('pick-health').check();
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('focus-health')).toContainText('1 of 8 capacities measured');
  await expect(page.getByTestId('focus-health-line')).toHaveText('Maximal Strength: you 44 · age 25 39 · your age 41 kg');
});

test('every capacity draws its bars once its test is entered, the same on the Health Score, a capacity’s page and Train', async ({ page }) => {
  // 1.10.0-alpha.26: strength (grip), power (30 s chair stands), metabolic flexibility (HOMA-IR), injury resistance
  // (single-leg balance, eyes closed) and neuromuscular function (fastest 10 m walk) have published values by age.
  const born = new Date(); born.setFullYear(born.getFullYear() - 36); born.setDate(born.getDate() - 30);
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(born.toISOString().slice(0, 10));
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');

  await page.goto('/#/train/rfd');
  await page.getByTestId('log-grip_strength').fill('44');
  await page.getByTestId('save-grip_strength').click();
  await expect(page.getByText('Saved 44 kg.')).toBeVisible();
  await page.getByTestId('log-gait_speed_max').fill('4');
  await page.getByTestId('save-gait_speed_max').click();
  await expect(page.getByText('Saved 4 s for 10 m: 2.5 m/s.')).toBeVisible();
  await page.getByTestId('log-single_leg_stance_ec').fill('9');
  await page.getByTestId('save-single_leg_stance_ec').click();
  await expect(page.getByText('Saved 9 s.')).toBeVisible();
  await page.getByTestId('sts-rises').fill('24');
  await page.getByTestId('save-sts').click();
  await expect(page.getByText('Saved 24 stands. Add the chair height and your height for power in W/kg.')).toBeVisible();

  // Fasting insulin and glucose from the same draw: 10 µU/mL × 5.0 mmol/L ÷ 22.5 = 2.22
  const labs = ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting', '2026-11-03,LifeLabs,insulin,10,uIU/mL,,,yes', '2026-11-03,LifeLabs,glucose,5.0,mmol/L,,,yes'].join('\n');
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'labs.csv', mimeType: 'text/csv', buffer: Buffer.from(labs) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();

  await page.goto('/#/today/health');
  await expect(page.getByTestId('health-score')).toHaveText('5 of 8 measured');
  const bars = (i: number) => page.getByTestId(`cap-${i}`).locator('.hs-bar__value');
  await expect(bars(1)).toHaveText(['39', '44', '41']); // grip, kg: Dodds 2014 at 25 and at 35
  await expect(bars(2)).toHaveText(['26.6', '24', '27.8']); // chair stands: Suetta 2019, 20–29 and 30–39
  await expect(bars(5)).toHaveText(['2', '2.22']); // HOMA-IR: one value for every adult age, so no third bar
  await expect(bars(6)).toHaveText(['15', '9']); // balance, s: Springer 2007, 18–39 holds 25 and 36
  await expect(bars(7)).toHaveText(['2.75', '2.5', '2.64']); // fastest walk, m/s: Suetta 2019
  await expect(page.getByTestId('cap-5')).toContainText('HOMA-IR 2.22, from fasting insulin and glucose · 3 Nov 2026');
  await expect(page.getByTestId('cap-6')).toContainText('Single-leg balance, eyes closed 9 s');
  await expect(page.getByTestId('cap-7')).toContainText('Fastest walk, 10 m 2.5 m/s');

  await page.getByTestId('cap-5').click();
  await expect(page.getByTestId('detail-measured')).toContainText('HOMA-IR 2.22');
  await expect(page.getByTestId('detail-how')).toHaveText('HOMA-IR, mean, adults without diabetes; your age (36): 20+.');
  await expect(page.getByTestId('detail-refs').getByRole('link', { name: 'Gayoso-Diz 2013' })).toHaveAttribute('href', 'https://doi.org/10.1186/1472-6823-13-47');
  await page.goto('/#/today/health/6');
  await expect(page.getByTestId('detail-refs').getByRole('link', { name: 'Springer 2007' })).toHaveAttribute('href', 'https://doi.org/10.1519/00139143-200704000-00003');
  await page.goto('/#/today/health/2');
  await expect(page.getByTestId('detail-refs').getByRole('link', { name: 'Suetta 2019' })).toHaveAttribute('href', 'https://doi.org/10.1002/jcsm.12477');
  await expect(page.locator('main')).not.toContainText(/\b(33|65)\b/);

  // Train › RFD lists the same readings
  await page.goto('/#/train/rfd');
  await expect(page.getByTestId('capacity-metabolic')).toContainText('HOMA-IR 2.22');
  await expect(page.getByTestId('capacity-power')).toContainText('24 stands');
  await expect(page.getByTestId('capacity-neuromuscular')).toContainText('2.5 m/s');
  await expect(page.getByTestId('capacity-injury')).toContainText('9 s');
});

test('Health Score and Map › Systems agree on what measures a system', async ({ page }) => {
  await importHealth(page);
  await page.goto('/#/markers/systems');
  const measurable = page.getByTestId('systems-measurable');
  await expect(measurable).toContainText('Mitochondrial QC');
  await expect(measurable).toContainText('VO₂max (Polar fitness test) · undated · estimate');
  await expect(measurable).toContainText('46');
  await page.goto('/#/today/health/0');
  await expect(page.getByTestId('detail-systems')).toContainText('VO₂max (Polar fitness test) 46 mL/kg/min · estimate');
});

// 1.10.0-alpha.58 (Nova, 22 Dec 2026: Cardio Load ticked and confirmed, yet missing from Today, with Calm mode on)
test('with Calm mode on, the card editor says which ticked cards stay off Today, and can turn Calm mode off', async ({ page }) => {
  await page.goto('/#/you');
  await page.getByTestId('calm-switch').click();
  await expect(page.getByTestId('calm-switch')).toHaveAttribute('aria-checked', 'true');
  await page.goto('/#/today');
  await expect(page.getByTestId('focus-cardio')).toHaveCount(0);
  await page.getByTestId('focus-edit-link').click();
  await expect(page.getByTestId('focus-calm-note')).toContainText('Calm mode is on. Your Numbers, Night Signals and Cardio Load stay off Home even when ticked.');
  for (const id of ['readiness', 'signals', 'cardio']) {
    await expect(page.getByTestId(`pick-${id}`)).toBeChecked();
    await expect(page.getByTestId(`calm-tag-${id}`)).toHaveText('Hidden while Calm mode is on');
  }
  await expect(page.locator('[data-testid^="calm-tag-"]')).toHaveCount(3);
  // nothing changed yet: Confirm is disabled, and solid, so the list never shows through it
  const go = page.getByTestId('focus-confirm');
  await expect(go).toBeDisabled();
  const look = await go.evaluate((el) => { const c = getComputedStyle(el); return { opacity: c.opacity, bg: c.backgroundColor }; });
  expect(look.opacity).toBe('1');
  expect(look.bg).toMatch(/^rgb\(/);
  // turned off from here: the note and the tags go, and Today shows the three again
  await page.getByTestId('focus-calm-off').click();
  await expect(page.getByTestId('focus-calm-note')).toHaveCount(0);
  await expect(page.locator('[data-testid^="calm-tag-"]')).toHaveCount(0);
  await page.goto('/#/today');
  await expect(page.getByTestId('calm-note')).toHaveCount(0);
  for (const id of ['focus-readiness', 'focus-signals', 'focus-cardio']) await expect(page.getByTestId(id)).toHaveCount(1);
  await page.goto('/#/you');
  await expect(page.getByTestId('calm-switch')).toHaveAttribute('aria-checked', 'false');
});
