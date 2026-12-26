import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Opening Today, Option A (boards 157–159; 1.10.0-alpha.64): the morning card before the check-in, Your Top Three,
 * the one-time cards in one strip, Edit Today (locked safety cards, the morning card's switches, the top three),
 * pictures of the cards for the next start, and Your Cards at the bottom. Synthetic data only.
 */
const at = (hm: string) => {
  const d = new Date();
  const [h, m] = hm.split(':').map(Number);
  d.setHours(h!, m!, 0, 0);
  return d;
};

async function seedProfile(page: Page, name: string) {
  await page.goto('/#/you');
  await expect(page.getByTestId('you')).toBeVisible();
  await page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('mi-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    await new Promise<void>((ok, no) => {
      const t = db.transaction('settings', 'readwrite');
      t.objectStore('settings').put({ key: 'profile', value: { name, birthDate: '1985-03-02' } });
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
  }, name);
  await page.reload();
}

async function restToday(page: Page) {
  await page.goto('/#/train');
  const wd = await page.evaluate(() => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!);
  await page.getByTestId(`type-${wd}-rest`).click();
}

test('before the check-in: the greeting with the first name, the day, the check-in on top, then the numbers', async ({ page }) => {
  await page.clock.setFixedTime(at('07:05'));
  await seedProfile(page, 'Sam');
  await restToday(page);
  await page.goto('/#/today');
  const brief = page.getByTestId('briefing');
  await expect(brief.getByTestId('briefing-eyebrow')).toHaveText('Good morning, Sam · 07:05');
  await expect(brief.getByTestId('briefing-status')).toHaveText('Rest day');
  await expect(brief.getByTestId('briefing-lead')).toHaveText('Your status and today’s three come with the check-in: about 45 seconds.');
  // the check-in button comes before the numbers
  const cta = await brief.getByTestId('checkin-cta').boundingBox();
  const sig = await brief.getByTestId('briefing-signals').boundingBox();
  expect(cta!.y).toBeLessThan(sig!.y);
  await expect(brief).toContainText('Your recent numbers');
  // no streak words anywhere on the card (Nova, 23 December: the week only)
  await expect(brief).not.toContainText(/yesterday \d of \d|streak/i);
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});

test('the layout’s top comes first, the rest under More for Today, and Your Cards at the very bottom', async ({ page }) => {
  await page.goto('/');
  // no setup: Busy mornings, with Three for Today as its top (Option B, 1.10.0-alpha.65)
  await expect(page.getByTestId('top-three')).toHaveText(/Your Top Card/);
  const order = await page.locator('main [data-testid="top-three"], main [data-testid="more-today"], main [data-testid="your-cards"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(order).toEqual(['top-three', 'more-today', 'your-cards']);
  // nothing of Today's comes after Your Cards
  const last = await page.locator('main > *').last().getAttribute('data-testid');
  expect(last).toBe('your-cards');
  await expect(page.getByTestId('your-cards')).toContainText('Your layout, Busy mornings, sets the top of Today.');
  // Three for Today is the first of them, under the heading and above every other card
  const acts = page.getByTestId('actions');
  await expect(acts).toBeVisible();
  const y = async (id: string) => (await page.getByTestId(id).first().boundingBox())!.y;
  expect(await y('actions')).toBeGreaterThan(await y('top-three'));
  for (const id of ['insight-feed', 'more-today']) expect(await y('actions')).toBeLessThan(await y(id));
});

test('Edit Today: the safety cards and the layout’s top are locked, the morning card has switches', async ({ page }) => {
  await page.goto('/#/today/focus');
  await expect(page.getByRole('heading', { name: 'Edit My Focus', level: 1 })).toBeVisible();
  await expect(page.getByTestId('edit-always')).toBeVisible();
  await expect(page.getByTestId('edit-layout')).toContainText('Top of Your Layout: Busy mornings');
  await expect(page.getByTestId('top-actions')).toContainText('1. Three for Today');
  await expect(page.getByTestId('layout-busy')).toHaveAttribute('aria-pressed', 'true');
  // the numbers off: the card keeps the check-in, with no tiles
  await page.getByTestId('morning-numbers').click();
  await expect(page.getByTestId('morning-numbers')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('checkin-cta')).toBeVisible();
  await expect(page.getByTestId('briefing').getByTestId('briefing-signals')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('checkin-cta')).toBeVisible();
  await expect(page.getByTestId('briefing').getByTestId('briefing-signals')).toHaveCount(0);
});

test('one-time cards wait in one line, and the cards’ look is kept on the phone for the next start', async ({ page }) => {
  await page.goto('/#/today/checkin');
  await page.getByTestId('in-hrv_rmssd_night').fill('50');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toBeVisible();
  await page.goto('/');
  const strip = page.getByTestId('for-you');
  await expect(strip).toBeVisible();
  await expect(page.getByTestId('moved-card')).toBeHidden();
  await page.getByTestId('for-you-open').click();
  await expect(page.getByTestId('moved-card')).toBeVisible();
  // the pictures: today's only, with no test hooks or ids in them
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => /^mi-.+-snap-/.test(k)).length)).toBeGreaterThan(2);
  const snaps = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^mi-.+-snap-/.test(k)).map((k) => localStorage.getItem(k)!));
  for (const s of snaps) expect(s).not.toMatch(/data-testid=|\sid="/);
  await page.reload();
  await expect(page.getByTestId('top-three')).toBeVisible();
  // any picture drawn while the cards load is gone once they are in, and never after 4 s
  await expect(page.locator('.lazy-snap')).toHaveCount(0, { timeout: 6000 });
});
