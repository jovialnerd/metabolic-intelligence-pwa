import { expect, test, type Page } from '@playwright/test';

// 1.10.0-alpha.19, go-to-market milestone 2: the science foundation. Every marker is compared with published
// values at 25 and at the user's own age (no fixed older age), the 20 systems have pages with three levels,
// the power goal path shows why, what to do and what to measure, and Recovery keeps cold water off strength days.

async function birthDate(page: Page, date: string) {
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(date);
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
}

/** Today's date minus `years`, so the age is the same whenever the test runs. */
const bornYearsAgo = (years: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - years); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10); };

test('a fresh install: system pages read Simply first, references at 25, and a prompt for the birth date', async ({ page }) => {
  await page.goto('/#/library/biology/systems');
  const list = page.getByTestId('bio-systems-list');
  await expect(list.locator('a.row')).toHaveCount(20);
  await expect(list.locator('.pill--ok')).toHaveCount(8);
  await list.getByTestId('system-mito').click();
  await expect(page.getByTestId('system-name')).toHaveText('Mitochondrial dynamics');
  await expect(page.getByTestId('system-simply')).toContainText('power plants');
  await expect(page.getByTestId('ageref-vo2max_fitness_test')).toHaveText("Age 25 · 42.8 mL/kg/min · add your birth date in Profile for your age's value");
  // The science is one tap away, graded, with who was studied.
  const sci = page.getByTestId('system-science');
  await expect(sci.locator('li').first()).toBeHidden();
  await sci.locator('summary').click();
  await expect(sci.locator('li')).toHaveCount(2);
  await expect(sci.locator('li').first()).toBeVisible();
  await expect(sci).toContainText('Grade B');
  await expect(sci.getByRole('link', { name: 'Robinson 2017' })).toHaveAttribute('href', 'https://doi.org/10.1016/j.cmet.2017.02.009');
  await expect(page.locator('main')).not.toContainText(/\b(33|65)\b/);
  await page.getByRole('link', { name: '‹ Biology' }).click();
  await expect(page.getByTestId('bio-systems')).toHaveAttribute('aria-selected', 'true');
  await page.goto('/#/library/system/p53');
  await expect(page.getByTestId('not-sourced')).toHaveText('The dashboard’s account, not yet sourced');
  await expect(page.getByTestId('system-science')).toHaveCount(0);
});

test('your age sets the second reference, the same on Markers, a system page and the power goal path', async ({ page }) => {
  await birthDate(page, bornYearsAgo(56));
  await page.goto('/#/train/rfd');
  await page.getByTestId('log-grip_strength').fill('44');
  await page.getByTestId('save-grip_strength').click();
  await expect(page.getByText('Saved 44 kg.')).toBeVisible();
  const line = 'Age 25 · 39 · your age, at 55 · 37.5 kg';
  await page.goto('/#/markers/values');
  await expect(page.getByTestId('m-grip_strength').getByTestId('ageref-grip_strength')).toHaveText(line);
  await page.goto('/#/library/system/mtor');
  await expect(page.getByTestId('foryou-grip_strength').getByTestId('ageref-grip_strength')).toHaveText(line);
  await expect(page.getByTestId('foryou-grip_strength')).toContainText('44 kg');
  await page.goto('/#/train/goal');
  await expect(page.getByTestId('measure-grip_strength').getByTestId('ageref-grip_strength')).toHaveText(line);
  // A study of young adults says so beside its grade for a 56-year-old.
  await expect(page.getByTestId('goal-do').getByTestId('outside-ages')).toHaveText(' You are 56, outside the ages studied.');
  await page.goto('/#/library/system/mito');
  await expect(page.getByTestId('ageref-vo2max_fitness_test')).toHaveText('Age 25 · 42.8 · your age, 50–59 · 28 mL/kg/min');
});

test('the Statistics Canada values are flagged as being checked and as typical, not healthy, values', async ({ page }) => {
  await birthDate(page, bornYearsAgo(56));
  await page.goto('/#/library/system/ampk');
  await expect(page.getByTestId('ageref-glucose')).toHaveText('Typical at 25 · 4.8 · your age, 40–59 · 5.2 mmol/L · being checked');
  await expect(page.getByTestId('ageref-hba1c')).toHaveText('Age 25 · 5.2 · your age, 55–59 · 5.44 %');
});

test('the power goal path: chair-rise power is logged and shows what has moved, with no age reference', async ({ page }) => {
  await page.goto('/#/train/rfd');
  await page.getByTestId('goal-link').click();
  await expect(page.getByTestId('goal-path')).toContainText('Stay Explosive');
  await expect(page.getByTestId('goal-why')).toContainText('force produced quickly');
  await expect(page.getByTestId('goal-drives').getByRole('link', { name: 'mTOR' })).toHaveAttribute('href', '#/library/system/mtor');
  await expect(page.getByTestId('goal-do')).toContainText('Grade A, low certainty');
  const sts = page.getByTestId('goal-path').getByTestId('chair-rise');
  await sts.getByTestId('sts-rises').fill('15');
  await sts.getByTestId('sts-chair').fill('45');
  await sts.getByTestId('sts-height').fill('180');
  await sts.getByTestId('save-sts').click();
  await expect(sts.getByRole('status')).toContainText('Saved 15 stands, 3.97 W/kg.');
  await expect(page.getByTestId('measure-sts_power_rel')).toContainText('3.97 W/kg');
  // Height is now known, and the chair height remembered: the next test needs only the rises.
  await expect(sts.getByTestId('sts-height')).toHaveCount(0);
  await expect(sts.getByTestId('sts-chair')).toHaveValue('45');
  await page.waitForTimeout(1100);
  await sts.getByTestId('sts-rises').fill('17');
  await sts.getByTestId('save-sts').click();
  await expect(page.getByTestId('moved-sts_power_rel')).toContainText('+0.53 W/kg since');
  await expect(page.getByTestId('measure-sts_power_rel')).toContainText('No age reference: your own trend.');
  // 1.10.0-alpha.26: the same test's count of stands is compared with published values by age (Suetta 2019).
  await expect(page.getByTestId('measure-sts_30s')).toContainText('17 stands');
  await expect(page.getByTestId('measure-sts_30s').getByTestId('ageref-sts_30s')).toContainText('Age 25 · 26.6');
  // Study ages and counts stay ("aged 65–89"); no fixed comparison age does.
  await expect(page.getByTestId('goal-path')).not.toContainText(/\b(at|vs) (33|65)\b|\b33\b/);
});

test('recovery: cold water on a strength day is pointed out, with the evidence one tap away', async ({ page }) => {
  await page.goto('/#/train/recovery');
  await expect(page.getByTestId('cold-rule')).toContainText('Cold Water After Matches, Not After Lifting');
  await expect(page.getByTestId('cold-ok')).toBeVisible();
  for (const id of ['strength', 'cold']) {
    await page.getByTestId('add-protocol').click();
    await page.getByTestId(`add-${id}`).click();
    await page.getByTestId(`log-${id}`).click();
    await expect(page.getByTestId(`undo-log-${id}`)).toBeVisible();
    // Sessions are keyed by their start second: two logs in the same second would be one session.
    await page.waitForTimeout(1100);
  }
  await expect(page.getByTestId('cold-strength-days')).toContainText('Cold water on a strength day in the last 30 days');
  await page.getByTestId('cold-science').locator('summary').click();
  await expect(page.getByTestId('cold-science')).toContainText('52 randomised trials');
  await expect(page.getByTestId('cold-science').getByRole('link', { name: 'Piñero 2024' })).toBeVisible();
});

test('the science content is kept for offline use', async ({ page }) => {
  await page.goto('/');
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          await navigator.serviceWorker.ready;
          for (const name of await caches.keys()) {
            const keys = await (await caches.open(name)).keys();
            if (keys.some((r) => /science-v1[^/]*\.js/.test(r.url))) return true;
          }
          return false;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);
});
