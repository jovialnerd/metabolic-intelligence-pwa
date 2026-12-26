import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Phase 5 build 4 (1.10.0-alpha.44; design boards 98–101): Search and ask from the header, Calm mode, Inbox with quiet
 * hours and at most two reminders a day, a side rail on wide screens, and what the build measures, on the phone.
 */

async function axe(page: Page) {
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

async function bellCount(page: Page): Promise<number> {
  const label = (await page.getByTestId('bell').getAttribute('aria-label')) ?? '';
  return Number(/, (\d+) new$/.exec(label)?.[1] ?? 0);
}

const pad = (n: number) => String(n).padStart(2, '0');
const d = new Date();
const TODAY = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

test('search from the header: the answer card is the data pack’s, with your data, the Map, the Library and the studies', async ({ page }) => {
  for (const at of ['/#/today', '/#/plan', '/#/markers', '/#/library']) {
    await page.goto(at);
    await expect(page.getByTestId('search-open'), at).toHaveAttribute('href', '#/search');
  }
  await page.goto('/#/today');
  await page.getByTestId('search-open').click();
  await expect(page).toHaveURL(/#\/search$/);
  await expect(page.getByTestId('search-input')).toBeFocused();
  await expect(page.getByTestId('search-try')).toBeVisible();
  await expect(page.getByTestId('nav-library')).toHaveAttribute('data-parent', 'search');
  await page.getByTestId('search-input').fill('magnesium');
  await expect(page).toHaveURL(/#\/search\/magnesium$/);
  const ans = page.getByTestId('search-answer');
  await expect(ans.getByRole('heading', { level: 2 })).toHaveText('Magnesium Glycinate');
  await expect(ans).toContainText('From data pack v11: written by the workbook’s rules, not generated.');
  await expect(page.getByTestId('search-answer-facts')).toContainText('Keep, fix dose');
  await expect(page.getByTestId('search-answer-facts')).toContainText(/\d+ of \d+ screened qualify \(2024–2026\)/);
  await expect(page.getByTestId('search-answer-facts')).toContainText('Magnesium: 250 mg a day from supplements');
  await expect(page.getByTestId('search-group-map')).toBeVisible();
  await expect(page.getByTestId('search-group-st')).toBeVisible();
  await expect(page.getByTestId('search-later')).toContainText('Later');
  await axe(page);
  // the chips narrow it: studies only, then yours only
  await page.getByTestId('search-chip-st').click();
  await expect(page.getByTestId('search-scope')).toHaveText('Searching the studies in the evidence ledger');
  await expect(page.getByTestId('search-answer')).toHaveCount(0);
  await expect(page.getByTestId('search-group-map')).toHaveCount(0);
  await page.getByTestId('search-chip-all').click();
  await page.getByTestId('search-answer-map').click();
  await expect(page).toHaveURL(/#\/markers\/cat\/\d+$/);
  await page.goto('/#/search/magnesium');
  await expect(page.getByTestId('search-input')).toHaveValue('magnesium');
  await page.getByTestId('search-answer-library').click();
  await expect(page).toHaveURL(/#\/library\/ingredient\/I\d+$/);

  // a marker you have no reading of offers Add; one you have shows your value
  await page.goto('/#/search/hba1c');
  await expect(page.getByTestId('hit-marker-hba1c')).toContainText('No reading yet');
  await expect(page.getByTestId('hit-marker-hba1c').getByRole('link', { name: 'Add HbA1c' })).toHaveAttribute('href', '#/markers/lab');
  await page.goto('/#/train/rfd');
  await page.getByTestId('log-grip_strength').fill('44');
  await page.getByTestId('save-grip_strength').click();
  await expect(page.getByText('Saved 44 kg.')).toBeVisible();
  await page.goto('/#/search/grip');
  await expect(page.getByTestId('hit-marker-grip_strength')).toContainText('44 kg');
  await page.goto('/#/search/xyzzy');
  await expect(page.getByTestId('search-none')).toContainText('Nothing on this phone matches “xyzzy”');
});

test('Calm mode hides the daily scores and shows your four weeks; guardrails and the briefing stay', async ({ page }) => {
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing-signals')).toBeVisible();
  await expect(page.getByTestId('focus-readiness')).toBeVisible();
  await page.goto('/#/you');
  await expect(page.getByTestId('calm-switch')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('calm-switch').click();
  await expect(page.getByTestId('calm-switch')).toHaveAttribute('aria-checked', 'true');
  await axe(page);
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing-status')).toBeVisible();
  await expect(page.getByTestId('briefing-calm')).toBeVisible();
  await expect(page.getByTestId('briefing-signals')).toHaveCount(0);
  for (const id of ['focus-readiness', 'focus-signals', 'focus-cardio']) await expect(page.getByTestId(id)).toHaveCount(0);
  // 1.10.0-alpha.58: the note names the hidden cards, in your order
  await expect(page.getByTestId('calm-note')).toContainText('Calm mode is on: Your Numbers, Night Signals and Cardio Load are hidden.');
  await expect(page.getByTestId('four-weeks')).toBeVisible();
  await expect(page.locator('[data-testid^="four-weeks-"]:not([data-testid="four-weeks-total"])')).toHaveCount(4);
  await expect(page.getByTestId('four-weeks-total')).toHaveText(/^Across the four weeks: 0 of \d+ days on plan\.$/);
  // kept after a reload, and on Week too
  await page.reload();
  await expect(page.getByTestId('briefing-calm')).toBeVisible();
  await page.getByTestId('tab-week').click();
  await expect(page.getByTestId('four-weeks')).toBeVisible();
  // off again: everything back
  await page.goto('/#/you');
  await page.getByTestId('calm-switch').click();
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing-signals')).toBeVisible();
  await expect(page.getByTestId('calm-note')).toHaveCount(0);
  await expect(page.getByTestId('four-weeks')).toHaveCount(0);
});

test('Inbox: grouped by time scale; warnings always light the bell, reminders at most two a day and not in quiet hours', async ({ page }) => {
  // a vitamin D under its range (a warning), and values on the phone, so a backup is due (a reminder)
  await page.goto('/#/markers/import');
  const csv = ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting', `${TODAY},LifeLabs,vitamin_d,30,nmol/L,,,yes`].join('\n');
  await page.getByTestId('import-file').setInputFiles({ name: 'labs.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();

  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await page.goto('/#/inbox');
  await expect(page.getByTestId('inbox-group-warn').getByTestId('alert-health')).toBeVisible();
  await expect(page.getByTestId('inbox-group-long').getByTestId('alert-backup')).toBeVisible();
  await expect(page.getByTestId('alert-health')).toHaveAttribute('data-lit', 'yes');
  await expect(page.getByTestId('alert-backup')).toHaveAttribute('data-lit', 'yes');
  await expect(page.getByTestId('inbox-rules')).toContainText('reminders at most 2 a day, and not from 22:00 to 07:00');
  await axe(page);
  await page.goto('/#/today');
  await expect(page.getByTestId('bell')).toHaveAttribute('aria-label', /, \d+ new$/);
  await expect.poll(() => bellCount(page)).toBeGreaterThanOrEqual(2);

  // late in the evening: the warning still lights the bell, the reminders wait
  await page.clock.setFixedTime(new Date(`${TODAY}T23:30:00`));
  await page.reload(); // the clock on screen moves each minute; a reload reads the new time at once
  await expect.poll(() => bellCount(page)).toBe(1);
  await page.goto('/#/inbox');
  await expect(page.getByTestId('alert-backup')).toHaveAttribute('data-lit', 'no');
  await expect(page.getByTestId('inbox-count')).toHaveText(/^1 new · \d+ in all\./);
  await expect(page.getByTestId('inbox-rules')).toContainText('Quiet hours now: reminders wait until 07:00.');

  // quiet hours off, in You: the reminders light the bell again
  await page.goto('/#/you');
  await page.getByTestId('quiet-switch').click();
  await expect(page.getByTestId('quiet-hours')).toHaveCount(0);
  await page.goto('/#/today');
  await expect.poll(() => bellCount(page)).toBeGreaterThanOrEqual(2);
  // and on again, from 21:00
  await page.goto('/#/you');
  await page.getByTestId('quiet-switch').click();
  await page.getByTestId('quiet-from').selectOption('21:00');
  await page.goto('/#/inbox');
  await expect(page.getByTestId('inbox-rules')).toContainText('not from 21:00 to 07:00');
});

test.describe('wide screen', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });

  test('a side rail: Add on top, then Today, Plan, Map, Library, Insights and Search', async ({ page }) => {
    await page.goto('/#/markers');
    const nav = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
    expect(nav!.x).toBeLessThan(40);
    expect(nav!.width).toBeLessThan(120);
    expect(nav!.height).toBeGreaterThan(600);
    const add = await page.getByTestId('nav-add').boundingBox();
    const today = await page.getByTestId('nav-today').boundingBox();
    const map = await page.getByTestId('nav-map').boundingBox();
    expect(add!.y).toBeLessThan(today!.y);
    expect(today!.y).toBeLessThan(map!.y);
    expect(Math.abs(today!.x - map!.x)).toBeLessThan(2);
    // the screen sits beside the rail, not under it
    const head = await page.getByRole('heading', { level: 1 }).boundingBox();
    expect(head!.x).toBeGreaterThan(nav!.x + nav!.width);
    await page.getByTestId('rail-search').click();
    await expect(page).toHaveURL(/#\/search$/);
    await expect(page.getByTestId('rail-search')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('nav-library')).not.toHaveAttribute('aria-current', 'page');
    await axe(page);
  });
});

test('on a phone the bar stays at the bottom, without the rail’s Search', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 1024, 'phone and tablet sizes only: from 1024 px the tabs are a side rail');
  await page.goto('/#/today');
  await expect(page.getByTestId('rail-search')).toBeHidden();
  const nav = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
  expect(nav!.y).toBeGreaterThan(page.viewportSize()!.height - 200);
});

test('what build 4 measures, counted on the phone: Map opens this week, taps to log a lab, first opened', async ({ page }) => {
  await page.goto('/#/today');
  await page.getByTestId('nav-map').click();
  await page.getByTestId('nav-library').click();
  await page.getByTestId('nav-map').click();
  await page.evaluate(() => { location.hash = '#/markers/lab'; }); // inside Map: not another opening
  await page.getByTestId('in-crp').click();
  await page.getByTestId('in-crp').fill('0.9');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 1 Value');
  await page.evaluate(() => { location.hash = '#/today/data'; });
  const card = page.getByTestId('usage-app');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('usage-first-opened')).not.toHaveText('Not counted yet');
  await expect(page.getByTestId('usage-map-opened-this-week')).toHaveText(/^2 · last week 0$/);
  await expect(page.getByTestId('usage-taps-to-log-a-lab-panel')).toHaveText(/^\d+ last time$/);
  await expect(page.getByTestId('usage-opened-on-day-7')).toHaveText('Not yet');
  await expect(page.getByTestId('usage-time-to-first-check-in')).toHaveText('None yet');
});
