import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Design Phase 4's leftovers (1.10.0-alpha.45; boards 86–92): each screen opens where the profile needs it first, the
 * next best reading on your capacity, the Library graded for it, and coach mode: Explore, See It As and the evidence
 * by category. A sample profile's preview changes nothing on the phone.
 */

async function axe(page: Page) {
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

const pad = (n: number) => String(n).padStart(2, '0');
const d = new Date();
const TODAY = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

interface Profile { picks: string[]; polar?: string[]; has?: string[]; focus?: string[] }

/** As if onboarding had finished with these answers; readings are optional, as if typed. */
async function setUp(page: Page, p: Profile, readings: { metric: string; value: number; unit: string }[] = []) {
  await page.goto('/#/you');
  await expect(page.getByTestId('you')).toBeVisible();
  await page.evaluate(async ({ p, readings, today }) => {
    const req = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
    const setup = { v: 1, picks: p.picks, tags: {}, sports: [], polar: p.polar ?? [], has: p.has ?? [], matchSport: {}, science: true, at: today };
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings', 'markerLogs'], 'readwrite');
      t.objectStore('settings').put({ key: 'setup', value: setup });
      // My Focus as onboarding saves it, with the cards added since already known
      if (p.focus) for (const [key, value] of [['today.focus', p.focus], ['today.focus.feed', true], ['today.focus.workout', true], ['today.focus.metabolism', true], ['today.focus.cardio', true]] as const) t.objectStore('settings').put({ key, value });
      for (const r of readings) t.objectStore('markerLogs').add({ ...r, date: today, source: 'manual', tier: 'F' });
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
    for (const mode of ['production', 'staging']) localStorage.setItem(`mi-${mode}-setup`, 'done');
  }, { p, readings, today: TODAY });
  await page.reload();
  await expect(page.getByTestId('you')).toBeVisible();
}

const current = (page: Page, nav: string) => page.getByRole('navigation', { name: nav }).locator('[aria-current="page"]');

test('a longevity profile: Library opens on the evidence, Training on Recovery, Stack on the Audit, and You says so', async ({ page }) => {
  await setUp(page, { picks: ['longevity'], polar: ['walking'], has: ['labs'] });
  await page.goto('/#/library');
  await expect(current(page, 'Library sections')).toHaveText('Evidence map');
  await expect(page.getByTestId('lib-behind')).toContainText('Evidence Behind Recovery Capacity');
  await expect(page.getByTestId('lib-evidence')).toContainText('1204 sources screened, 1045 qualify'); // pack v11 (workbook v05)
  await expect(page.getByTestId('verdict-Keep')).toContainText('2'); // pack v10
  await axe(page);
  await page.getByTestId('lib-by-category').click();
  await expect(page).toHaveURL(/#\/library\/categories$/);
  await expect(page.getByTestId('bycat-count')).toHaveText('29 of 32 categories have graded foods or supplements'); // pack v10
  await expect(page.getByTestId('bycat-none')).toContainText('Not graded:');
  await axe(page);
  // the tab named in the address always wins
  await page.goto('/#/library/ingredients');
  await expect(current(page, 'Library sections')).toHaveText('Ingredients');
  await expect(page.getByTestId('lib-graded')).toContainText('Graded for Recovery Capacity');
  await page.goto('/#/library/biology');
  await expect(page.getByTestId('lib-systems')).toContainText('Cell Systems Behind Recovery Capacity');
  await page.goto('/#/train');
  await expect(current(page, 'Training sections')).toHaveText('Recovery');
  await page.goto('/#/train/week');
  await expect(current(page, 'Training sections')).toHaveText('Week');
  await page.goto('/#/stack');
  await expect(current(page, 'Stack sections')).toHaveText('Audit');
  await page.getByRole('navigation', { name: 'Stack sections' }).getByText('Builder').click();
  await expect(page).toHaveURL(/#\/stack\/builder$/);
  await expect(current(page, 'Stack sections')).toHaveText('Builder');
  await page.goto('/#/you');
  await page.getByTestId('opens-link').click();
  await expect(page).toHaveURL(/#\/you\/opens$/);
  await expect(page.getByTestId('opens-who')).toContainText('I track my biomarkers and aging');
  await expect(page.getByTestId('opens-library')).toContainText('Opens on the evidence map.');
  await expect(page.getByTestId('opens-train')).toContainText('Opens on Recovery.');
  await expect(page.getByTestId('opens-stack')).toContainText('Opens on Audit.');
  await expect(page.getByTestId('opens-cats')).toContainText('lab panels first');
  await axe(page);
});

test('an athlete: the next best reading on your capacity, then the two after it, and the Library graded for it', async ({ page }) => {
  await setUp(page, { picks: ['athlete'], polar: ['volleyball'], has: ['watch'] }, [{ metric: 'sts_30s', value: 18, unit: 'stands' }]);
  await page.goto('/#/markers');
  await expect(page.getByTestId('health-detail')).toHaveAttribute('data-cap', 'power');
  const card = page.getByTestId('next-best');
  await expect(card).toContainText('Your Next Best Reading');
  // the chair test is measured, so it is not suggested; grip comes first: a home test, direct, with values by age
  await expect(page.getByTestId('next-best-name')).toHaveText('Grip strength');
  await expect(page.getByTestId('next-best-why').locator('li')).toHaveCount(3);
  await expect(page.getByTestId('next-best-why')).toContainText('Measures Athletic Drive directly');
  await expect(page.getByTestId('next-best-why')).toContainText('A home or field test');
  await expect(page.getByTestId('next-best-why')).toContainText('Published values by age:');
  await expect(page.getByTestId('next-best-go')).toHaveText('Light This Node ›');
  await expect(page.getByTestId('next-best-go')).toHaveAttribute('href', '#/train/rfd');
  await expect(page.getByTestId('next-best-then').locator('.nbr__row')).toHaveCount(2);
  await expect(page.getByTestId('next-best-how')).toContainText('Research-only tests are never suggested');
  await expect(page.getByTestId('detail-first-node')).toHaveCount(0);
  await axe(page);
  await page.goto('/#/train');
  await expect(current(page, 'Training sections')).toHaveText(/Power|RFD/);
  await page.goto('/#/stack');
  await expect(current(page, 'Stack sections')).toHaveText('Timing');
  await page.goto('/#/library');
  await expect(current(page, 'Library sections')).toHaveText('Ingredients');
  const graded = page.getByTestId('lib-graded');
  await expect(graded).toContainText('Graded for Athletic Drive');
  await expect(graded.locator('a.row').first()).toHaveAttribute('href', /#\/library\/ingredient\/I\d+$/);
  await axe(page);
});

test('before any reading, the first-node card leads and the list follows it', async ({ page }) => {
  await setUp(page, { picks: ['athlete'], polar: ['volleyball'] });
  await page.goto('/#/markers');
  await expect(page.getByTestId('detail-first-node')).toBeVisible();
  await expect(page.getByTestId('next-best')).toHaveCount(0);
  const then = page.getByTestId('next-best-then');
  await expect(then).toContainText('Your Next Best Readings');
  await expect(then.locator('.nbr__row')).toHaveCount(3);
});

test('coach mode: All 8 and All 32, Explore in the feed, See It As previews a sample without changing anything', async ({ page }) => {
  await setUp(page, { picks: ['coach'], focus: ['explore'] });
  await page.goto('/#/markers');
  await expect(page.getByTestId('map-caps')).toBeVisible();
  await page.goto('/#/markers/cats');
  await expect(page.getByTestId('cats-switch')).toHaveCount(0);
  await page.goto('/#/library');
  await expect(current(page, 'Library sections')).toHaveText('Evidence map');
  await expect(page.getByTestId('lib-behind')).toHaveCount(0);
  await page.goto('/#/today');
  const hero = page.getByTestId('explore-hero');
  await expect(hero).toContainText('Coach Mode');
  await expect(hero).toContainText('Science on');
  await expect(page.getByTestId('explore-playbooks')).toBeVisible();
  await page.getByTestId('explore-open').click();
  await expect(page).toHaveURL(/#\/today\/explore$/);
  await expect(page.getByTestId('explore-map')).toContainText('The Map · 8 Capacities');
  await expect(page.getByTestId('explore-map').locator('a.row')).toHaveCount(8);
  await expect(page.getByTestId('explore-clients')).toContainText('nothing about anyone else');
  await expect(page.getByTestId('lib-evidence')).toBeVisible();
  await axe(page);
  await page.getByTestId('explore-see').click();
  await expect(page).toHaveURL(/#\/today\/see$/);
  await expect(page.getByTestId('see-runner')).toContainText('Test: Resting Heart Rate · map: Aerobic Capacity · first bars: Overnight HRV');
  await axe(page);
  await page.getByTestId('see-go-runner').click();
  await expect(page).toHaveURL(/#\/today\/see\/runner$/);
  await expect(page.getByTestId('see-note')).toHaveText('A sample profile, not a real person. Nothing here changes your setup or your data.');
  await expect(page.getByTestId('see-bp-test')).toContainText('Resting Heart Rate');
  await expect(page.getByTestId('see-opens-train')).toContainText('Opens on Workouts.');
  await expect(page.getByTestId('see-next')).toBeVisible();
  await axe(page);
  // nothing changed: the coach's own app still opens on all 8
  await page.goto('/#/you/opens');
  await expect(page.getByTestId('opens-map')).toContainText('Opens on all 8 capacities.');
  await expect(page.getByTestId('opens-stack')).toContainText('Opens on Audit.');
  await page.goto('/#/markers');
  await expect(page.getByTestId('map-caps')).toBeVisible();
});

test('without a profile every place opens on its first tab, and You says why', async ({ page }) => {
  await page.goto('/#/library');
  await expect(current(page, 'Library sections')).toHaveText('Ingredients');
  await expect(page.getByTestId('lib-graded')).toHaveCount(0);
  await page.goto('/#/train');
  await expect(current(page, 'Training sections')).toHaveText('Week');
  await page.goto('/#/stack');
  await expect(current(page, 'Stack sections')).toHaveText('Builder');
  await page.goto('/#/you/opens');
  await expect(page.getByTestId('opens-who')).toContainText('As the app came');
  await expect(page.getByTestId('opens-map')).toContainText('Opens on all 8 capacities.');
});
