import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The staging baseline (1.10.0-alpha.23), against the staging build: a first install brings in the seed the server
 * holds at seed/staging-baseline.json, once, and every screen reads it as it reads an imported dashboard. Here the
 * server's seed is the synthetic one (tests/fixtures/staging-seed-synthetic.json, made from the test dashboards).
 */

const SEED = readFileSync(join(process.cwd(), 'tests/fixtures/staging-seed-synthetic.json'), 'utf8');

async function serveSeed(page: Page, body = SEED) {
  let asked = 0;
  await page.route('**/staging/seed/staging-baseline.json', (route) => {
    asked++;
    return route.fulfill({ status: 200, contentType: 'application/json', body });
  });
  return () => asked;
}

async function pastImports(page: Page): Promise<string[]> {
  await page.goto('./#/markers/import');
  await expect(page.getByRole('heading', { name: 'Choose a file' })).toBeVisible();
  // The list loads from the database a moment after the page.
  await page.waitForTimeout(400);
  const card = page.locator('section.card', { has: page.getByRole('heading', { name: 'Past imports' }) });
  if (!(await card.count())) return [];
  return (await card.locator('.row .label').allInnerTexts()).map((t) => t.split('\n')[0]!.trim());
}

test.describe('a first install', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('starts with the baseline: no onboarding, both pages imported once, every screen reads them', async ({ page }) => {
    const asked = await serveSeed(page);
    await page.goto('./');
    await expect.poll(asked).toBe(1);
    // Data on the phone: it keeps its setup, as a phone with data does, and stays on Today.
    await expect(page.getByTestId('focus-readiness')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page).not.toHaveURL(/#\/today\/setup/);
    await expect.poll(() => pastImports(page)).toEqual(['MetabolicIntelligence_Dashboard.html', 'Personalized_BioAge_CellHomeostasis.html']);
    // Stack › Audit checks the dashboard's protocol; Stack › Timing has its day-plan items.
    await page.goto('./#/stack/audit');
    await expect(page.getByTestId('audit-counts').locator('..')).toContainText('Your dashboard protocol, 3 items');
    await page.goto('./#/stack/timing');
    await expect(page.getByText(/Your imported Metabolic Intelligence dashboard names \d+ supplements across its day plans/)).toBeVisible();
    await expect(page.getByText('No Metabolic Intelligence dashboard imported yet')).toHaveCount(0);
    // Library › Biology uses the dashboard's own text, not the built-in reference.
    await page.goto('./#/library/biology');
    await expect(page.getByTestId('bio-source')).toContainText('Text from your dashboard (Personalized_BioAge_CellHomeostasis.html)');
    // Markers › Inputs: the labs and the scale's values from the dashboard.
    await page.goto('./#/markers/inputs');
    await expect(page.getByTestId('status-labs')).not.toHaveText('NONE YET');
    await expect(page.getByTestId('status-withings')).not.toHaveText('NONE YET');

    // Opening again brings in nothing more.
    await page.goto('./');
    await expect(page.getByTestId('focus-readiness')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await pastImports(page)).toHaveLength(2);
    expect(asked()).toBe(1);
  });

  test('without a seed on the server, onboarding opens as before', async ({ page }) => {
    await page.route('**/staging/seed/staging-baseline.json', (route) => route.fulfill({ status: 404, body: 'Not found' }));
    await page.goto('./');
    await expect(page).toHaveURL(/#\/today\/setup$/);
    expect(await pastImports(page)).toEqual([]);
  });

  test('a page served in the seed’s place is ignored', async ({ page }) => {
    await page.route('**/staging/seed/staging-baseline.json', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
    await page.goto('./');
    await expect(page).toHaveURL(/#\/today\/setup$/);
  });
});

test('a phone already set up never takes the seed', async ({ page }) => {
  const asked = await serveSeed(page);
  await page.goto('./');
  await expect(page.getByTestId('focus-readiness')).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await pastImports(page)).toEqual([]);
  expect(asked()).toBe(0);
});
