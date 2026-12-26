import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** After a Continue: the next step's button is enabled, or the last step's Start is there (a first install may still be writing the data pack). */
const settled = (page: Page) => page.waitForFunction(() => !!document.querySelector('[data-testid=ob-start]') || !document.querySelector('[data-testid=ob-continue]')?.hasAttribute('disabled'));


/**
 * Onboarding (design boards 54–60, 1.10.0-alpha.21; the welcome and boards 72–78, 1.10.0-alpha.31). These tests start as a fresh install: the mark the other
 * tests carry (playwright.config.ts, storageState) is cleared here.
 */
test.use({ storageState: { cookies: [], origins: [] } });

async function axe(page: Page) {
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

// Do Next (1.10.0-alpha.49) is left out: in the first week it stays out of the way until a reading lights the map, so
// whether it draws depends on the data, not the card choice. e2e/first-week.spec.ts tests it.
// My Focus's cards in order, directly in the feed or in a loaded card's wrapper (1.10.0-alpha.64); the fixed parts and the
// cards that draw nothing without data are left out, as before
const NOT_CARDS = ['group-tiles', 'myfocus-head', 'today-switch', 'today-date', 'your-cards', 'setup-line', 'moved-card', 'day-one', 'weekly-due', 'unwell-card', 'briefing', 'actions', 'staff-card', 'values', 'values-back', 'youth-mode', 'do-next', 'motion-card', 'motion-slim', 'top-three', 'more-today', 'for-you'];
const focusIds = (page: Page) => page.locator('main > [data-testid], main > .lazy-snapwrap > [data-testid]').evaluateAll((els, not) => els.map((e) => e.getAttribute('data-testid')).filter((id) => !not.includes(id ?? '')), NOT_CARDS);

/** My Focus once its lazily loaded cards have all drawn: the same list twice, 300 ms apart. */
async function steadyFocus(page: Page): Promise<(string | null)[]> {
  let last = await focusIds(page);
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(300);
    const now = await focusIds(page);
    if (JSON.stringify(now) === JSON.stringify(last)) return now;
    last = now;
  }
  return last;
}

test('a fresh install opens the welcome, then onboarding; athlete with longevity sets My Focus, profile, week and sport', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/#\/today\/setup$/);

  // The welcome (boards 68–71, 1.10.0-alpha.31; redrawn in 1.10.0-alpha.77, boards 183–185): four screens, one
  // headline and one sentence each, the rest folded; the first one's map starts from You and redraws for the capacity tapped
  const welcome = page.getByTestId('welcome');
  await expect(welcome).toHaveAttribute('data-page', '1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Decode your biology. Direct your tomorrow.');
  await expect(page.getByTestId('welcome-lead')).toHaveText('We unify multi-domain longevity science into clear models, helping you monitor what matters and turn today’s choices into steps toward lasting vitality.');
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0); // no tab bar while it runs
  const map = page.getByTestId('welcome-map');
  await expect(map).toHaveAttribute('data-cap', 'power');
  await expect(map.locator('[data-wcap="power"]')).toHaveAttribute('aria-label', 'Athletic Drive, selected');
  await map.locator('[data-wcap="aerobic"]').click();
  await expect(map).toHaveAttribute('data-cap', 'aerobic');
  await map.locator('[data-wcap="injury"]').focus();
  await page.keyboard.press('Enter');
  await expect(map).toHaveAttribute('data-cap', 'injury');
  await expect(map.locator('[data-wcap="injury"]')).toBeFocused(); // focus stays on the capacity picked by keyboard
  // How it works is folded; open, it gives the pack's numbers
  const how = page.getByTestId('welcome-how');
  await expect(how.locator('.wl__how')).toBeHidden();
  await how.locator('summary').click();
  await expect(how.locator('.wl__how')).toContainText('368 markers in 32 categories');
  await axe(page);
  for (const [n, head, fold] of [
    ['2', 'Only what holds up.', 'Of 3,221 studies screened, 1,045 qualify: published 2024 to 2026 and not paid for by industry.'],
    ['3', 'Your morning, lined up.', 'patterns to test, not proof'],
    ['4', 'What you’ll know, and when.', 'No account and no analytics.']
  ] as const) {
    await page.getByTestId('welcome-next').click();
    await expect(welcome).toHaveAttribute('data-page', n);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(head);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(how.locator('.wl__how')).toBeHidden(); // each screen opens folded
    await how.locator('summary').click();
    await expect(how.locator('.wl__how')).toContainText(fold);
  }
  await expect(page.getByRole('img', { name: /^What the app shows as your data grows/ })).toBeVisible();
  await expect(page.getByTestId('welcome-skip')).toHaveCount(0); // the last screen has only its call to action
  await axe(page);
  await expect(page.getByTestId('welcome-start')).toHaveText('Make It Mine ›');
  await page.getByTestId('welcome-start').click();

  // Step 1 (board 72): up to three picks (1.10.0-alpha.33), the first is main; a fourth is greyed out
  await expect(page.getByRole('heading', { name: 'Which best describes you?', level: 1 })).toBeVisible();
  await expect(page.getByText('Pick up to three that fit. The first is your main: it sets your headline and leads My Focus.')).toBeVisible();
  await expect(page.getByText('You can change this anytime. Everything you enter stays on this phone.')).toBeVisible();
  await expect(page.getByTestId('ob-continue')).toBeDisabled();
  await expect(page.getByTestId('ob-tagline-athlete')).toHaveText('Yesterday’s sleep and fuel, lined up with today’s performance.');
  await expect(page.getByTestId('ob-tagline-coach')).toHaveText('The map, and the study behind every number.');
  await page.getByTestId('ob-pick-athlete').click();
  await expect(page.getByTestId('ob-status')).toHaveText('1 picked: it leads My Focus. You can add two more.');
  // Back returns to the welcome's last screen; the pick is kept
  await page.getByTestId('ob-back').click();
  await expect(welcome).toHaveAttribute('data-page', '4');
  await page.getByTestId('welcome-start').click();
  await expect(page.getByTestId('ob-pick-athlete')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('ob-pick-longevity').click();
  await expect(page.getByTestId('ob-main-athlete')).toHaveText('Main · leads My Focus');
  await expect(page.getByTestId('ob-status')).toHaveText('2 picked. Main: I train or compete in a sport. You can add one more.');
  await expect(page.getByTestId('ob-pick-everyday')).toBeEnabled();
  await page.getByTestId('ob-pick-everyday').click(); // a third goal
  await expect(page.getByTestId('ob-status')).toHaveText('3 picked. Main: I train or compete in a sport.');
  await expect(page.getByTestId('ob-pick-coach')).toBeDisabled(); // a fourth waits
  await expect(page.getByTestId('ob-make-main-everyday')).toBeVisible();
  await page.getByTestId('ob-pick-everyday').click(); // and off again: this run goes on with two
  await expect(page.getByTestId('ob-pick-coach')).toBeEnabled();
  await expect(page.getByTestId('ob-depends-athlete')).toHaveText('Depends on power, recovery between matches, and sleep.');
  // Up to three focus tags a pick (1.10.0-alpha.32): the athlete's three can all be on
  await page.getByTestId('ob-tag-athlete-power').click();
  await page.getByTestId('ob-tag-athlete-sport').click();
  await expect(page.getByTestId('ob-tag-athlete-mix')).toHaveAttribute('aria-disabled', 'false');
  await page.getByTestId('ob-tag-athlete-mix').click();
  await expect(page.locator('[data-testid^="ob-tag-athlete-"][aria-pressed="true"]')).toHaveCount(3);
  await page.getByTestId('ob-tag-athlete-mix').click(); // and off again
  await expect(page.getByTestId('ob-tag-athlete-mix')).toHaveAttribute('aria-pressed', 'false');
  // Longevity has four: a fourth waits until one of three is off
  await page.getByTestId('ob-tag-longevity-labs').click();
  await page.getByTestId('ob-tag-longevity-ages').click();
  await page.getByTestId('ob-tag-longevity-dexa').click();
  await expect(page.getByTestId('ob-tag-longevity-timing')).toHaveAttribute('aria-disabled', 'true'); // three tags at most
  await page.getByTestId('ob-tag-longevity-timing').click({ force: true }); // a tap does nothing
  await expect(page.getByTestId('ob-tag-longevity-timing')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('ob-tag-longevity-dexa').click();
  await expect(page.getByTestId('ob-tag-longevity-timing')).toHaveAttribute('aria-disabled', 'false');
  await axe(page);
  await page.getByTestId('ob-continue').click();

  // Step 2 (board 73): your age picks the band; the main sport picks the quick test and the map
  await expect(page.getByRole('heading', { name: 'Your Sports and You' })).toBeVisible();
  await page.getByTestId('ob-birth').fill('1970-04-05');
  await expect(page.getByTestId('ob-age')).toHaveText(/^Age \d+: your values come from the \d+–\d+ age band\. They move on with your birthday\.$/);
  await page.getByTestId('ob-sex-male').click();
  await expect(page.getByText('Used only by the KDM age model and the muscle card’s cut-offs. Reference values are the same for everyone.')).toBeVisible();
  await expect(page.getByTestId('ob-polar-live')).toHaveText('No sport yet: your main goal picks the test and the map.');
  await expect(page.getByTestId('ob-polar-0').locator('optgroup')).toHaveCount(2);
  await expect(page.getByTestId('ob-polar-0').locator('optgroup[label="Sport groups"] option')).toHaveCount(18);
  await expect(page.getByTestId('ob-polar-0').locator('optgroup[label="Single sports"] option')).toHaveCount(81);
  await page.getByTestId('ob-polar-0').selectOption('tennis');
  await expect(page.getByTestId('ob-polar-live')).toHaveText('Main: Tennis. Your quick test: quick jump test; your map starts at Athletic Drive.');
  await expect(page.getByTestId('ob-polar-1').locator('option[value="tennis"]')).toBeDisabled(); // each sport once
  await expect(page.getByTestId('ob-week-sum')).toHaveText('3 training days · 2 match days · 2 rest days');
  await page.getByTestId('ob-day-1').click(); // Tuesday: rest → training
  await expect(page.getByTestId('ob-week-sum')).toHaveText('4 training days · 2 match days · 1 rest day');
  await expect(page.getByTestId('ob-science')).toHaveAttribute('aria-checked', 'true');
  await axe(page);
  await page.getByTestId('ob-continue').click();

  // Step 3 (board 74): pick what you have; on an Android phone the watch comes through Health Connect's export
  await expect(page.getByRole('heading', { name: 'What Does Your Data Already Know?' })).toBeVisible();
  await expect(page.getByTestId('ob-has-none')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('ob-first-bars')).toContainText('Chair stands in 30 s');
  await expect(page.getByTestId('ob-android-browser')).toHaveCount(0);
  await page.getByTestId('ob-has-watch').click();
  await expect(page.getByTestId('ob-has-none')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('ob-android-browser')).toContainText('A web app can’t read Health Connect directly, but it can read Health Connect’s own export');
  await expect(page.getByTestId('ob-android-browser')).not.toContainText('Android app');
  await expect(page.getByTestId('ob-android-browser').getByTestId('hc-export-how')).toContainText('How to turn on Health Connect’s export');
  await expect(page.getByTestId('ob-hc-export')).toHaveText('Import the export');
  await expect(page.getByTestId('ob-first-bars')).toContainText('Overnight HRV');
  await page.getByTestId('ob-has-labs').click();
  await expect(page.getByTestId('ob-first-bars')).toContainText('Fasting glucose');
  await expect(page.getByTestId('ob-files')).toBeVisible();
  await axe(page);
  await expect(page.getByTestId('ob-continue')).toHaveText('Build My Blueprint ›');
  await page.getByTestId('ob-continue').click();

  // The blueprint (board 75), built from the three answers
  await expect(page.getByRole('heading', { name: 'Your Blueprint Is Ready' })).toBeVisible();
  await expect(page.getByTestId('ob-bp-main')).toContainText('Sport · also biomarkers and ageing');
  await expect(page.getByTestId('ob-bp-sports')).toContainText('Main: Tennis');
  await expect(page.getByTestId('ob-bp-capacity')).toContainText('Athletic Drive · fed by 5 categories');
  await expect(page.getByTestId('ob-bp-test')).toContainText('Quick Jump Test · Daily in week one, then Mon and Thu · 1 min');
  await expect(page.getByTestId('ob-bp-bars')).toContainText(/Fasting glucose · age 25, you, \d+–\d+/);
  await expect(page.getByTestId('ob-bp-pairs')).toContainText('morning HRV, with jump height on test days, beside yesterday’s food, doses and sleep');
  // The day-one test (board 184): an offer on a first setup, the quick test of the plan
  await expect(page.getByTestId('ob-first-reading')).toContainText('Optional · about a minute');
  await expect(page.getByTestId('ob-first-reading')).toContainText('Quick Jump Test now: your first reading fills your first category.');
  await expect(page.getByTestId('ob-first-take')).toHaveAttribute('href', '#/today/checkin');
  await axe(page);
  await expect(page.getByTestId('ob-start')).toHaveText('Open My Day ›');
  await page.getByTestId('ob-start').click();

  // Today on day one (boards 57 and 76): the blueprint card and the quick test lead My Focus
  await expect(page.getByTestId('setup-line')).toContainText('Set up for: athlete (main), with longevity.');
  await expect(page.getByTestId('day-one-hero')).toContainText('A single morning rarely tells the whole story.');
  await expect(page.getByTestId('day-one-hero')).toContainText('with today’s explosive power');
  await expect(page.getByTestId('day-one-hero')).toContainText('Day 1');
  await expect(page.getByTestId('day-one-test')).toContainText('Quick Jump Test');
  await expect(page.getByTestId('day-one-count')).toHaveText('Your first week · 0 of 7 tests. Day pairs line up each morning from day one; a pattern line comes after 14 mornings.');
  // 1.10.0-alpha.65 (Option B): the Athlete layout's top, Cardio Load and Night Signals after Three for Today, then the rest in order
  await expect.poll(() => focusIds(page)).toEqual(['focus-cardio', 'focus-signals', 'yesterday-today', 'focus-plan', 'focus-readiness', 'focus-workout', 'this-week', 'insight-feed', 'focus-body', 'insight-jump', 'insight-matchday']);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  // Today in Motion (board 117, 1.10.0-alpha.51) is one of the cards since 1.10.0-alpha.64, one line before a workout
  await expect(page.locator('[data-testid="motion-slim"], [data-testid="motion-card"]').first()).toContainText('Today in Motion');
  await axe(page);

  // The capacity it starts at (board 77; Map › a capacity, board 95, since 1.10.0-alpha.43): what Tennis leans on,
  // the overview graph, and the first node to light
  await page.getByTestId('day-one-see').click();
  await expect(page).toHaveURL(/#\/markers\/cap\/power$/);
  await expect(page.getByTestId('map-crumb')).toHaveText('Map › Athletic Drive');
  await expect(page.getByTestId('detail-leans')).toContainText('The capacity Tennis leans on.');
  await expect(page.getByTestId('map-graph').locator('[data-lit]')).toHaveCount(5);
  await expect(page.getByTestId('map-graph').locator('[data-lit="yes"]')).toHaveCount(0);
  await expect(page.getByTestId('cap-lit')).toHaveText('0 of 5');
  await expect(page.getByTestId('detail-first-node')).toContainText('Quick Jump Test: Three countermovement jumps');
  await axe(page);
  await page.getByTestId('detail-first-go').click();

  // The morning check-in (board 78): the quick test first; the best of three jumps is saved
  await expect(page.getByTestId('quick-test')).toContainText('For Tennis');
  await expect(page.getByTestId('qt-best')).toHaveText('Test 1 of your first week · day pairs show a pattern line after 14 mornings.');
  await page.getByTestId('qt-0').fill('34.8');
  await page.getByTestId('qt-1').fill('36,2');
  await expect(page.getByTestId('qt-best')).toHaveText('Best so far: 36.2 cm · test 1 of your first week · day pairs show a pattern line after 14 mornings.');
  await expect(page.getByTestId('yesterday')).toContainText('Usual diet not set');
  await axe(page);
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toContainText('1 value saved');
  await page.goto('/#/today');
  await expect(page.getByTestId('day-one-count')).toHaveText('Your first week · 1 of 7 tests. Day pairs line up each morning from day one; a pattern line comes after 14 mornings.');
  await expect(page.getByTestId('day-one-done')).toBeVisible();
  await page.goto('/#/markers');
  await expect(page.getByTestId('health-detail')).toHaveAttribute('data-cap', 'power'); // Map opens on your capacity
  await expect(page.getByTestId('graph-cat-22')).toHaveAttribute('data-lit', 'yes'); // the node lit
  await expect(page.getByTestId('detail-cat-22-fresh')).toHaveText(/^Measured today · 1 of \d+ markers$/);
  await expect(page.getByTestId('detail-categories').locator('.maprow').first()).toHaveAttribute('data-testid', 'detail-cat-22'); // measured first
  // Map › Categories opens on the ones behind your capacity (board 88); All 32 beside it
  await page.getByTestId('lens-cats').click();
  await expect(page.getByTestId('cats-mine')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('cats-mine')).toHaveText('Your Categories · 5');
  await expect(page.getByTestId('cats-mine-list').locator('a.maprow')).toHaveCount(5);
  await expect(page.getByTestId('cat-22')).toContainText('Measures Athletic Drive directly');
  await page.getByTestId('cat-22').click();
  await expect(page.getByTestId('sub-crumb')).toHaveText('Map › Categories › Neuromuscular');
  await page.goto('/#/markers/cats');
  await page.getByTestId('cats-all').click();
  await expect(page).toHaveURL(/#\/markers\/cats\/all$/);
  await expect(page.locator('a.maprow')).toHaveCount(32);
  await expect(page.getByTestId('detail-first-node')).toHaveCount(0);

  // The answers reach their screens: Profile, Train's week, a match day's sport
  await page.goto('/#/markers/profile');
  await expect(page.getByTestId('birth-date')).toHaveValue('1970-04-05');
  await page.goto('/#/plan');
  await page.getByTestId('change-day').click();
  await page.getByTestId('day-match').click();
  await expect(page.getByTestId('plan-sport')).toContainText('General court-and-field plan · Tennis');

  // You: the setup, Show the science, and the welcome again; a reload keeps it all and does not ask again
  await page.goto('/#/you');
  await expect(page.getByTestId('your-setup')).toContainText('Set up for: athlete (main), with longevity.');
  await expect(page.getByTestId('science-switch')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('replay-welcome').click();
  await expect(welcome).toHaveAttribute('data-page', '1');
  await page.getByTestId('welcome-skip').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('setup-line')).toContainText('Set up for: athlete (main), with longevity.'); // the replay wrote nothing
  await page.goto('/');
  await page.reload();
  await expect(page).toHaveURL(/\/(#\/?)?(today)?$/);
  await page.getByTestId('for-you-open').click(); // the setup line waits in "things for you" since 1.10.0-alpha.64
  await expect(page.getByTestId('setup-line')).toBeVisible();
});

// The other tests run with Reduce Motion on (playwright.config.ts), so they see the drawn map; this one turns it off.
test.describe('welcome in 3D', () => {
test.use({ reducedMotion: 'no-preference' });
test('welcome screen 1 in 3D (1.10.0-alpha.60): the same links, still buttons, the drawn map without WebGL2 or with Reduce Motion', async ({ page, browser }) => {
  await page.goto('/');
  const map = page.getByTestId('welcome-map');
  await expect(map).toHaveAttribute('data-mode', '3d');
  await expect(map).toHaveAttribute('aria-label', 'Athletic Drive: linked to 5 cell systems and 5 biomarker categories. Tap another capacity to see its links.');
  // the drawing has light in it once it has grown in
  await page.waitForTimeout(1800);
  const png = (await map.locator('canvas').screenshot()).toString('base64');
  const lit = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const g = document.createElement('canvas');
    g.width = img.width; g.height = img.height;
    const x = g.getContext('2d')!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, g.width, g.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i]! + d[i + 1]! + d[i + 2]! > 300) n++;
    return n;
  }, png);
  expect(lit).toBeGreaterThan(200);
  // the chosen capacity's systems and categories are named, as on the drawn map
  expect((await map.locator('.w3d__lab').allInnerTexts()).sort()).toEqual(['Calcium signalling', 'Hormonal', 'Hormonal milieu', 'MAPK/ERK', 'Mito & aerobic', 'Mitochondrial dynamics', 'Muscle protein', 'Myokines', 'Neuromuscular', 'mTOR'].sort());
  // the buttons do not move while the drawing turns
  const box = async () => (await map.locator('[data-wcap="recovery"]').boundingBox())!;
  const a = await box();
  await page.waitForTimeout(600);
  expect(await box()).toEqual(a);
  await map.locator('[data-wcap="recovery"]').click();
  await expect(map).toHaveAttribute('aria-label', /^Recovery Capacity: linked to 7 cell systems and 5 biomarker categories/);
  expect((await map.locator('.w3d__lab').allInnerTexts()).sort()).toEqual(['Antioxidant', 'Autonomic & recovery', 'Autophagy', 'Cell homeostasis', 'FOXO', 'Hormonal', 'Hormonal milieu', 'Inflammation', 'NAD⁺ metabolism', 'NF-κB', 'Nrf2', 'Sirtuins'].sort());
  await axe(page);

  // no WebGL2: the drawn map, unchanged
  const ctx = await browser.newContext({ ...test.info().project.use, storageState: { cookies: [], origins: [] }, reducedMotion: 'no-preference' });
  const flat = await ctx.newPage();
  await flat.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind === 'webgl2' ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof get;
  });
  await flat.goto('/');
  await expect(flat.getByTestId('welcome-map')).not.toHaveAttribute('data-mode', '3d');
  await expect(flat.getByTestId('welcome-map').locator('svg.w1')).toBeVisible();
  await ctx.close();

  // Reduce Motion: the drawn map too
  const calm = await browser.newContext({ ...test.info().project.use, storageState: { cookies: [], origins: [] }, reducedMotion: 'reduce' });
  const still = await calm.newPage();
  await still.goto('/');
  await expect(still.getByTestId('welcome-map').locator('svg.w1')).toBeVisible();
  await calm.close();
});
});

test('three goals (1.10.0-alpha.33): sport, biomarkers, and energy and fitness, the first main', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('welcome-skip').click();
  for (const g of ['athlete', 'longevity', 'everyday']) await page.getByTestId(`ob-pick-${g}`).click();
  await expect(page.getByTestId('ob-status')).toHaveText('3 picked. Main: I train or compete in a sport.');
  await expect(page.getByTestId('ob-pick-coach')).toBeDisabled();
  await page.getByTestId('ob-continue').click();
  // Step 2 asks what any of the three needs: sports, the full week with match days, wake and sleep times
  await expect(page.getByTestId('ob-polar-0')).toBeVisible();
  await expect(page.getByTestId('ob-day-0')).toBeVisible();
  await expect(page.getByTestId('ob-wake')).toBeVisible();
  await expect(page.getByTestId('ob-science')).toHaveAttribute('aria-checked', 'true'); // biomarkers turn it on
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-continue').click();
  await expect(page.getByTestId('ob-bp-main')).toContainText('Sport · also biomarkers and ageing · energy and fitness');
  await axe(page);
  await page.getByTestId('ob-start').click();
  await expect(page.getByTestId('setup-line')).toContainText('Set up for: athlete (main), with longevity, plus energy and fitness.');
  // My Focus: the sport cards, then biomarkers' first two, then energy's Daily Line, then the sport insights
  await expect.poll(() => focusIds(page)).toEqual(['focus-cardio', 'focus-signals', 'yesterday-today', 'focus-plan', 'focus-readiness', 'focus-workout', 'this-week', 'insight-feed', 'focus-body', 'daily-line', 'insight-matchday', 'insight-jump']);
  await page.goto('/#/you');
  await expect(page.getByTestId('your-setup')).toContainText('Set up for: athlete (main), with longevity, plus energy and fitness.');
});

test('Not sure yet: the everyday set, science off, plain words; the line hides; Change runs it again', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('welcome-skip').click();
  await page.getByTestId('ob-simple').click();
  await expect(page.getByTestId('ob-simple-note')).toBeVisible();
  await expect(page.getByText('Your training days')).toBeVisible();
  await page.getByTestId('ob-wake').fill('06:00');
  await expect(page.getByTestId('ob-science')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-skip').click();
  // The blueprint: no sport, so the everyday goal picks the chair test and Recovery
  await expect(page.getByTestId('ob-bp-main')).toContainText('Energy and fitness');
  await expect(page.getByTestId('ob-bp-sports')).toContainText('None picked: the plan follows your goal');
  await expect(page.getByTestId('ob-bp-test')).toContainText('Chair Stands · Once a week · 1 min');
  await expect(page.getByTestId('ob-bp-pairs')).toContainText('energy beside yesterday’s food, doses and sleep');
  await axe(page);
  await page.getByTestId('ob-start').click();
  await expect(page.getByTestId('day-one-hero')).toContainText('A value means little without context.');
  await expect(page.getByTestId('day-one-hero')).toContainText('No device needed to start: a 30-second chair test is enough.');

  await expect(page.getByTestId('setup-line')).toHaveText(/Set up to keep it simple\./);
  await expect.poll(() => focusIds(page)).toEqual(['yesterday-today', 'focus-readiness', 'daily-line', 'focus-signals', 'this-week']);
  // Show the science off: the jargon leaves the main screens
  await page.goto('/#/train');
  await expect(page.getByRole('navigation', { name: 'Training sections' }).getByRole('link')).toHaveText(['Week', 'Workouts', 'Power', 'Match day', 'Recovery']);
  await page.goto('/#/today/focus');
  await expect(page.getByTestId('pick-bioage').locator('..')).toContainText('Several age models, from labs and scans');
  // Settings turns it on again
  await page.goto('/#/you');
  await page.getByTestId('science-switch').click();
  await page.goto('/#/train');
  await expect(page.getByRole('navigation', { name: 'Training sections' }).getByRole('link').nth(2)).toHaveText('RFD');

  // The line can be dismissed; Change runs onboarding again with a note
  await page.goto('/#/today');
  await page.getByTestId('for-you-open').click();
  await page.getByTestId('setup-hide').click();
  await expect(page.getByTestId('setup-line')).toHaveCount(0);
  await page.goto('/#/you');
  await page.getByTestId('setup-change-settings').click();
  await expect(page.getByTestId('ob-rerun')).toContainText('Your data stays as it is. Step 2 shows what changes');
  await page.getByTestId('ob-pick-coach').click();
  await page.getByTestId('ob-continue').click();
  await expect(page.getByText('Step 2 of 2')).toBeVisible(); // Coach asks nothing personal
  await expect(page.getByTestId('ob-birth')).toHaveCount(0);
  await expect(page.getByTestId('ob-continue')).toHaveText('Build My Blueprint ›'); // coach goes straight to the blueprint
  await page.getByTestId('ob-continue').click();
  await expect(page.getByTestId('ob-first-reading')).toHaveCount(0); // the day-one test is offered on a first setup only
  await page.getByTestId('ob-start').click();
  await expect.poll(() => focusIds(page)).toEqual(['explore-hero', 'explore-playbooks']); // coach mode (1.10.0-alpha.45)
});

/** Continue through onboarding to Go to Today. */
async function finishRun(page: Page) {
  for (let i = 0; i < 6; i++) {
    if (await page.getByTestId('ob-start').isVisible()) return page.getByTestId('ob-start').click();
    await page.getByTestId('ob-continue').click();
    await settled(page);
  }
  throw new Error('onboarding did not finish');
}

/** Rows in every table that holds what a person entered or imported. */
const dataTables = (page: Page) =>
  page.evaluate(async () => {
    const open = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((res) => (open.onsuccess = () => res(open.result)));
    const out: Record<string, number> = {};
    for (const name of Array.from(db.objectStoreNames).filter((n) => n !== 'settings')) {
      const r = db.transaction(name).objectStore(name).count();
      out[name] = await new Promise((res) => (r.onsuccess = () => res(r.result)));
    }
    db.close();
    return out;
  });

async function importLabs(page: Page) {
  const csv = ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting', '2026-11-03,LifeLabs,hba1c,5.3,%,,,', '2026-11-03,LifeLabs,glucose,5.0,mmol/L,,,yes', '2026-11-03,LifeLabs,apob,0.82,g/L,,,'].join('\n');
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'labs.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

/** A screen's text once it has drawn and stopped changing (lazy screens draw after navigation). */
async function settledText(page: Page): Promise<string> {
  let last = '';
  await expect
    .poll(async () => {
      const now = await page.locator('main').innerText();
      const same = now !== '' && now === last;
      last = now;
      return same;
    }, { intervals: [300] })
    .toBe(true);
  return last;
}

const matchDaySport = async (page: Page) => {
  await page.goto('/#/plan');
  await page.getByTestId('change-day').click();
  await page.getByTestId('day-match').click();
  return page.getByTestId('plan-sport');
};

test('running onboarding again keeps your data, match days and sports; You goes back and forth', async ({ page }) => {
  // First run: athlete; strength training first, then beach volley. Gym is training, so match days take beach.
  await page.goto('/');
  await page.getByTestId('welcome-skip').click();
  await page.getByTestId('ob-pick-athlete').click();
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-polar-0').selectOption('strength-training');
  await page.getByTestId('ob-polar-1').selectOption('beach-volley');
  await expect(page.getByTestId('ob-polar-live')).toHaveText('Main: Strength training. Your quick test: quick jump test; your map starts at Maximal Strength.');
  await expect(page.getByTestId('ob-match-sports')).toHaveCount(0); // only one of the two has matches
  await expect(page.getByTestId('ob-week-sum')).toHaveText('3 training days · 2 match days · 2 rest days');
  await expect(page.getByTestId('ob-changes')).toHaveCount(0); // a first run has nothing to compare
  await finishRun(page);
  await expect(page.getByTestId('setup-line')).toContainText('Set up for: athlete.');
  await expect.poll(() => focusIds(page)).not.toEqual([]);
  const athleteFocus = await steadyFocus(page);
  await expect(await matchDaySport(page)).toHaveText('Beach volleyball');

  // Data, as weeks of use leave it, and what two screens show of it
  await importLabs(page);
  const before = await dataTables(page);
  expect(before.markerLogs).toBeGreaterThan(0);
  await page.goto('/#/markers/values');
  const markersBefore = await settledText(page);
  await page.goto('/#/markers/bioage');
  const bioBefore = await settledText(page);

  // Run it again: energy and fitness instead of athlete
  await page.goto('/#/you');
  await expect(page.getByTestId('setup-back')).toHaveCount(0); // nothing to go back to yet
  await page.getByTestId('setup-change-settings').click();
  await expect(page.getByTestId('ob-rerun')).toHaveText('Your data stays as it is. Step 2 shows what changes, and You › Your setup can go back to the setup you have now.');
  await page.getByTestId('ob-pick-athlete').click();
  await page.getByTestId('ob-pick-everyday').click();
  await page.getByTestId('ob-continue').click();
  await expect(page.getByTestId('ob-week-sum')).toHaveText('3 training days · 2 match days · 2 rest days'); // match days stay
  await expect(page.getByTestId('ob-change-focus')).toHaveText('Starts again from your picks: 8 cards.'); // Do Next joined in 1.10.0-alpha.49; Three for Today and Today in Motion in 1.10.0-alpha.64
  await expect(page.getByTestId('ob-change-week')).toHaveText('Stays as it is.');
  await expect(page.getByTestId('ob-change-sports')).toHaveText('Stay as they are: Gym, Beach volleyball.');
  await expect(page.getByTestId('ob-change-data')).toHaveText(
    `Stays as it is: ${before.markerLogs} values, ${before.sessions} workouts, ${before.checkIns} check-ins, ${before.doseLog} supplement doses. Nothing you entered or imported changes.`
  );
  await finishRun(page);
  await expect(page.getByTestId('setup-line')).toContainText('Set up for: energy and fitness.');
  expect(await dataTables(page)).toEqual(before);
  await page.goto('/#/markers/values');
  expect(await settledText(page)).toBe(markersBefore);
  await page.goto('/#/markers/bioage');
  expect(await settledText(page)).toBe(bioBefore);
  await expect(await matchDaySport(page)).toHaveText('Beach volleyball');

  // You goes back to athlete; the setup just left becomes the one to go back to
  await page.goto('/#/you');
  await expect(page.getByTestId('setup-back')).toContainText('Set up for: athlete. Your data stays as it is.');
  await page.getByTestId('setup-back-go').click();
  await expect(page.getByTestId('setup-back-go')).toHaveText('Tap again');
  await page.getByTestId('setup-back-go').click();
  await expect(page.getByTestId('setup-back-done')).toHaveText('Back to your previous setup. Set up for: athlete. Go back again returns to the one you just left.');
  await expect(page.getByTestId('setup-back')).toContainText('Set up for: energy and fitness.');
  await page.goto('/#/today');
  await expect(page.getByTestId('setup-line')).toContainText('Set up for: athlete.');
  await expect.poll(() => focusIds(page)).toEqual(athleteFocus);
  expect(await dataTables(page)).toEqual(before);

  // My Focus arranged by hand is kept when it runs again, unless you choose to start it again
  await page.goto('/#/today/focus');
  await page.getByTestId('pick-workout').uncheck();
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/); // back on My Focus before its cards are read (the editor's own ids differ too)
  await expect(page.getByTestId('focus-edit')).toHaveCount(0);
  await expect.poll(() => focusIds(page)).not.toEqual(athleteFocus);
  const mine = await focusIds(page);
  await page.goto('/#/you');
  await page.getByTestId('setup-change-settings').click();
  await page.getByTestId('ob-continue').click();
  await expect(page.getByTestId('ob-polar-0')).toHaveValue('strength-training'); // the sports come back
  await expect(page.getByTestId('ob-polar-1')).toHaveValue('beach-volley');
  await expect(page.getByTestId('ob-focus-keep')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('ob-change-focus')).toContainText('Stays as you arranged it. Edit still changes it.');
  await page.getByTestId('ob-focus-new').click();
  await expect(page.getByTestId('ob-change-focus')).toContainText('Starts again from your picks:');
  await page.getByTestId('ob-focus-keep').click();
  await axe(page);
  await finishRun(page);
  await expect.poll(() => focusIds(page)).toEqual(mine);
  expect(await dataTables(page)).toEqual(before);
});

test('running is raced: a race-day line; gym, hiking, walking and HIIT never take a match day', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('welcome-skip').click();
  await page.getByTestId('ob-pick-athlete').click();
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-polar-0').selectOption('high-intensity-interval-training');
  await page.getByTestId('ob-polar-1').selectOption('running');
  await page.getByTestId('ob-polar-2').selectOption('cycling');
  // Two sports with races: each match day offers those two, not HIIT
  await expect(page.getByTestId('ob-match-sports').getByRole('button')).toHaveText(['Running', 'Cycling', 'Running', 'Cycling']);
  await finishRun(page);
  await expect(await matchDaySport(page)).toHaveText('General plan · Running race. Its timing was written for volleyball matches; a race-day plan of its own is not written yet.');
});

test('a phone that already has data keeps its setup and never sees onboarding', async ({ page }) => {
  await page.goto('/#/markers/profile');
  await expect(page).toHaveURL(/#\/markers\/profile$/); // onboarding opens only on Today
  await page.getByTestId('birth-date').fill('1990-04-05');
  await page.getByTestId('save-personal').click();
  await page.goto('/');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your Cards', level: 2 })).toBeVisible();
  await expect(page).not.toHaveURL(/setup/);
  await expect(page.getByTestId('setup-line')).toHaveCount(0);
  await page.goto('/#/you');
  await expect(page.getByTestId('your-setup')).toContainText('This phone kept its setup from before onboarding.');
  await expect(page.getByTestId('science-switch')).toHaveAttribute('aria-checked', 'true');
});

/**
 * The Android app, faked over a real MessageChannel. "sleep": Polar writes one night, Fitbit two; Withings one
 * weigh-in. "other": only apps other than Polar and Withings (made-up package names), a workout, a night and a weigh-in.
 */
async function connectApp(page: Page, set: 'sleep' | 'other' = 'sleep') {
  await page.evaluate((set) => {
    const night = (daysAgo: number) => {
      const end = new Date();
      end.setDate(end.getDate() - daysAgo);
      end.setHours(6, 0, 0, 0);
      const start = new Date(end.getTime() - 7 * 3_600_000).toISOString();
      return { start, end: end.toISOString(), offset: '+00:00', stages: [{ start, end: end.toISOString(), stage: 4 }] };
    };
    const now = new Date().toISOString();
    const pad = (n: number) => String(n).padStart(2, '0');
    const offMin = -new Date().getTimezoneOffset();
    const off = `${offMin < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offMin) / 60))}:${pad(Math.abs(offMin) % 60)}`;
    const start = new Date();
    start.setHours(0, 5, 0, 0);
    const records = set === 'sleep' ? [
      { id: 'p1', origin: 'fi.polar.polarflow', method: 2, type: 'SleepSession', ...night(1) },
      { id: 'f1', origin: 'com.fitbit.FitbitMobile', method: 2, type: 'SleepSession', ...night(1) },
      { id: 'f2', origin: 'com.fitbit.FitbitMobile', method: 2, type: 'SleepSession', ...night(2) },
      { id: 'w1', origin: 'com.withings.wiscale2', method: 2, device: { type: 3 }, type: 'Weight', time: now, offset: '+00:00', kg: 80.5 }
    ] : [
      { id: 'o1', origin: 'com.example.watch', method: 1, device: { type: 1 }, type: 'ExerciseSession', start: start.toISOString(), end: new Date(start.getTime() + 45 * 60_000).toISOString(), offset: off, exerciseType: 76, title: 'Tennis', hrAvg: 131, activeKcal: 410 },
      { id: 'o2', origin: 'com.example.watch', method: 2, type: 'SleepSession', ...night(0), offset: off },
      { id: 'o3', origin: 'com.example.scale', method: 2, device: { type: 3 }, type: 'Weight', time: now, offset: off, kg: 72.4 }
    ];
    const app = { syncs: [] as { full: boolean }[], allowed: false };
    (window as unknown as { __app: typeof app }).__app = app;
    const ch = new MessageChannel();
    (window as unknown as { __port: MessagePort }).__port = ch.port1;
    const reply = (x: object) => ch.port1.postMessage(JSON.stringify({ v: 2, ...x }));
    ch.port1.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.op === 'sync') {
        app.syncs.push({ full: m.full });
        if (!app.allowed) return reply({ op: 'error', id: m.id, code: 'noAccess', message: 'No Health Connect access is allowed yet.' });
        reply({ op: 'records', sync: m.id, seq: 0, records });
        reply({ op: 'syncDone', id: m.id, count: records.length, deletedIds: [] });
      } else if (m.op === 'ack') reply({ op: 'acked', id: m.id });
      else if (m.op === 'requestPermissions') {
        app.allowed = true;
        reply({ op: 'permissions', id: m.id, granted: ['SLEEP', 'WEIGHT'] });
      } else if (m.op === 'ping') reply({ op: 'pong', id: m.id });
      else reply({ op: 'error', id: m.id, code: 'unknownOp' });
    };
    const hello = { op: 'hello', shell: '1.0.3', hc: 'available', history: false, background: false, granted: [], asked: 20, ops: ['ping', 'status', 'requestPermissions', 'sync', 'ack'], features: ['hrCurve'] };
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ v: 2, ...hello }), origin: `android-app://${location.host}`, ports: [ch.port2] }));
  }, set);
}

test('in the Android app: no sync until onboarding, then Allow access and one source for each kind', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('welcome')).toBeVisible();
  await connectApp(page);
  await page.waitForTimeout(300);
  expect((await page.evaluate(() => (window as unknown as { __app: { syncs: unknown[] } }).__app.syncs)).length).toBe(0); // the opening sync waits
  await page.getByTestId('welcome-skip').click();

  await page.getByTestId('ob-pick-everyday').click();
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-continue').click();
  await expect(page.getByTestId('ob-hc')).toHaveCount(0); // asked once you say you have a watch
  await page.getByTestId('ob-has-watch').click();
  await expect(page.getByTestId('ob-hc')).toContainText('Found on this phone');
  await expect(page.getByTestId('ob-files')).toHaveCount(0); // the watch comes through Health Connect here
  await page.getByTestId('ob-allow').click();

  // Board 60: the app with the most data is picked; each kind can come from another app or none
  await expect(page.getByTestId('ob-sources')).toBeVisible();
  const sleep = page.getByTestId('kind-sleep');
  await expect(sleep).toContainText('Fitbit');
  await expect(sleep).toContainText('2 nights since you connected');
  await expect(sleep).toContainText('Most data');
  await expect(sleep.getByTestId('src-sleep-com.fitbit.FitbitMobile')).toBeChecked();
  await expect(page.getByTestId('kind-body').getByTestId('src-body-com.withings.wiscale2')).toBeChecked();
  await axe(page);
  await sleep.getByTestId('src-sleep-fi.polar.polarflow').check();
  await expect(page.getByTestId('sources-leaving')).toContainText('Fitbit’s 2 nights brought in through Health Connect will be taken out, so nothing is counted twice; Polar Flow’s come in at the next sync.');
  await page.getByTestId('sources-save').click();
  await expect(page.getByTestId('ob-blueprint')).toBeVisible();
  await expect(page.getByTestId('ob-bp-bars')).toContainText('Overnight HRV');
  await page.getByTestId('ob-start').click();

  // Markers › Inputs: the card says where each kind comes from; the next sync asks for everything again
  await page.goto('/#/markers/inputs');
  const card = page.getByTestId('source-health-connect');
  await expect(card.getByTestId('hc-last')).toContainText('Sleep from Polar Flow');
  await card.getByTestId('hc-sync').click();
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __app: { syncs: { full: boolean }[] } }).__app.syncs)).at(-1)?.full).toBe(true);
});

test('dark look: every onboarding step passes the accessibility check', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await axe(page);
  await page.getByTestId('welcome-skip').click();
  await page.getByTestId('ob-pick-longevity').click();
  await page.getByTestId('ob-pick-athlete').click();
  await page.getByTestId('ob-make-main-athlete').click();
  await expect(page.getByTestId('ob-main-athlete')).toBeVisible();
  await axe(page);
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-birth').fill('1990-05-04');
  await page.getByTestId('ob-polar-0').selectOption('beach-volley');
  await page.getByTestId('ob-polar-1').selectOption('volleyball');
  await expect(page.getByTestId('ob-match-sports')).toBeVisible();
  await axe(page);
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-has-watch').click();
  await page.getByTestId('ob-has-scale').click();
  await axe(page);
  await page.getByTestId('ob-continue').click();
  await expect(page.getByTestId('ob-blueprint')).toBeVisible();
  await axe(page);
  await page.getByTestId('ob-start').click();
  await expect(page.getByTestId('day-one-hero')).toBeVisible();
  await axe(page);
  await page.getByTestId('day-one-see').click();
  await expect(page.getByTestId('map-graph')).toBeVisible();
  await axe(page);
  await page.goto('/#/today/checkin');
  await expect(page.getByTestId('quick-test')).toBeVisible();
  await axe(page);
});

test('in the Android app, another watch and scale: their data reads the same on every screen', async ({ page }) => {
  await page.goto('/');
  await connectApp(page, 'other');
  await page.getByTestId('welcome-skip').click();
  await page.getByTestId('ob-pick-athlete').click();
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-has-watch').click();
  await page.getByTestId('ob-allow').click();
  await expect(page.getByTestId('kind-workouts').getByTestId('src-workouts-com.example.watch')).toBeChecked();
  await expect(page.getByTestId('kind-body').getByTestId('src-body-com.example.scale')).toBeChecked();
  await page.getByTestId('sources-save').click();
  await page.getByTestId('ob-start').click();

  // Today: the latest workout and last night
  await expect(page.getByTestId('focus-workout')).toContainText('Tennis');
  await page.goto('/#/today');
  await expect(page.getByTestId('signals-sleep')).toContainText('7 h');
  // Train: the week and the workout list (an athlete's Training opens on Power since 1.10.0-alpha.45, so ask for the week)
  await page.goto('/#/train/week');
  await expect(page.getByText(/1 sessions logged this week/)).toBeVisible();
  await page.goto('/#/train/workouts');
  await expect(page.getByText('Tennis').first()).toBeVisible();
  // Markers › Inputs: the watch and the scale are fresh; the card names the apps
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-polar')).toHaveText('FRESH');
  await expect(page.getByTestId('status-withings')).toHaveText('FRESH');
  await expect(page.getByTestId('source-health-connect').getByTestId('hc-last')).toContainText('Workouts and sleep from com.example.watch; body readings from com.example.scale; scale heart rate and blood pressure from the first app to share them');
  // The weekly review counts the same workout and weigh-in, named for the watch
  await page.goto('/#/insights');
  const next = page.getByTestId('week-next');
  await expect(next).toBeVisible();
  if (await next.isEnabled()) await next.click();
  await expect(page.getByTestId('data-polar')).toContainText('Watch workouts');
  await expect(page.getByTestId('data-polar')).toContainText('1 workout this week');
  await expect(page.getByTestId('data-withings')).toContainText('Reading this week');
  // Profile: the weigh-in
  await page.goto('/#/markers/profile');
  await expect(page.getByText('weight kg').locator('..')).toContainText('72.4');
});

test('under 18: the blueprint pairs training and sleep, without food or doses (board 115)', async ({ page }) => {
  const d = new Date();
  const birth = `${d.getFullYear() - 15}-01-15`;
  await page.goto('/');
  await page.getByTestId('welcome-skip').click();
  await page.getByTestId('ob-pick-athlete').click();
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-birth').fill(birth);
  await page.getByTestId('ob-continue').click();
  await page.getByTestId('ob-has-watch').click();
  await page.getByTestId('ob-continue').click();
  await expect(page.getByTestId('ob-bp-pairs')).toHaveText(/morning HRV.* beside yesterday’s training and sleep$/);
});
