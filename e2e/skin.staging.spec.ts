import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Skin, Phase 3 (staging build): the Skin card on Bio-age, the tile in My Focus, the insight card in the weekly
 * review and the detail all show the same state. Made-up sign values written straight into the staging database:
 * a noise session where lines, texture and spots are steady and redness too noisy to follow, a 3-check baseline,
 * then two checks. No real face: the crops are plain grey JPEGs.
 */

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const go = (page: Page, hash: string) => page.goto(`./#${hash}`);
type V = { lines: number; texture: number; spots: number; redness: number };
const BASE: V = { lines: 0.4, texture: 3, spots: 0.3, redness: 1 };

interface Seed { checks: { ago: number; v?: Partial<V>; drivers?: object }[]; session: boolean; profile?: object }

async function seed(page: Page, s: Seed) {
  await go(page, '/markers/bioage');
  await expect(page.locator('main')).toBeVisible();
  const rows = s.checks.map((c) => ({ date: `${day(c.ago)}T08:00:00`, v: { ...BASE, ...c.v }, drivers: c.drivers }));
  const session = s.session
    ? [-1, 1, -1, 1, 0, 0, -1, 1, 0, 0].map((d) => ({ lines: 0.4 + d * 0.01, texture: 3 + d * 0.05, spots: 0.3 + d * 0.01, redness: 1 + d * 2 }))
    : null;
  await page.evaluate(async ({ rows, session, profile, started }) => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d')!;
    x.fillStyle = '#b08a72';
    x.fillRect(0, 0, 512, 512);
    const jpeg = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9));
    const db = await new Promise<IDBDatabase>((ok, fail) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
    const tx = db.transaction(['skinChecks', 'skinPhotos', 'skinSessions', 'settings'], 'readwrite');
    for (const r of rows) {
      const p = tx.objectStore('skinPhotos').add({ blob: jpeg });
      p.onsuccess = () => {
        tx.objectStore('skinChecks').add({
          date: r.date, gates: { eyeSpan: 0.34, turn: 1, lightRatio: 1.02, sharpness: 200 }, frame: { w: 960, h: 1280 }, detector: 'test', app: 'test', photoId: p.result,
          signs: { rules: 'signs-1', ...r.v, detail: { spotCount: 1, spread: 1, linesForehead: r.v.lines, linesBrows: 0, linesEyes: 0, aCheeks: 13, aForehead: 12 } },
          ...(r.drivers ? { drivers: r.drivers } : {})
        });
      };
    }
    if (session) tx.objectStore('skinSessions').add({ startedAt: `${started}T08:00:00`, endedAt: `${started}T08:06:00`, rules: 'signs-1', values: session, app: 'test' });
    if (profile) tx.objectStore('settings').put({ key: 'skin.profile', value: profile });
    await new Promise((ok) => { tx.oncomplete = ok; });
    db.close();
  }, { rows, session, profile: s.profile ?? null, started: day(30) });
  await page.reload();
}

/** Birth date and a DEXA scan, so My Focus has a Biological age card with tiles. */
async function bioCard(page: Page) {
  const born = new Date();
  born.setFullYear(born.getFullYear() - 56, born.getMonth() - 6);
  await go(page, '/markers/profile');
  await page.getByTestId('birth-date').fill(`${born.getFullYear()}-${String(born.getMonth() + 1).padStart(2, '0')}-01`);
  await page.getByTestId('save-personal').click();
  await go(page, '/markers/profile/dexa');
  await page.getByTestId('entry-date').fill(day(20));
  const typed: [string, string][] = [
    ['dexa_bmd_spine', '1.1'], ['dexa_bmd_hip', '0.95'], ['dexa_t_score', '-0.5'], ['dexa_tbs', '1.3'], ['dexa_alm', '24.5'],
    ['dexa_lean_sym', '96'], ['dexa_vat', '0.8'], ['dexa_ag_ratio', '0.9'], ['dexa_fmi', '5'], ['height', '1.75']
  ];
  for (const [id, v] of typed) await page.getByTestId(`in-${id}`).fill(v);
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 10 Values');
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}
const shot = async (page: Page, name: string) => {
  if (process.env.SKIN_SHOTS) await page.screenshot({ path: `${process.env.SKIN_SHOTS}/p3-${name}.png`, fullPage: true });
};

const SUNNY = { sun: '1-3', spfDays: 2, symptoms: [] };
const BASELINE = [{ ago: 28 }, { ago: 21 }, { ago: 14 }];

test('every Skin screen shows the same state: spots up on the last 2 checks', async ({ page }) => {
  await bioCard(page);
  await seed(page, { checks: [...BASELINE, { ago: 7, v: { spots: 0.36 } }, { ago: 0, v: { spots: 0.4 }, drivers: SUNNY }], session: true });
  const HEADLINE = 'Spots up on your last 2 checks';

  // Markers › Bio-age: the Skin card under Vascular age.
  await go(page, '/markers/bioage');
  const card = page.getByTestId('insight-skin');
  await expect(card).toContainText('Skin');
  await expect(card).toContainText('To be improved');
  await expect(card.locator('.icard__headline')).toHaveText(HEADLINE);
  await expect(card).toContainText('Try: Put on SPF 30 or higher every day you spend time outside');
  await expect(card).not.toContainText(/\d+ y\b/); // no age
  await expect(page.getByTestId('skin-entry')).toHaveCount(0);
  await shot(page, 'bioage');
  await axe(page);

  // My Focus: a tile in the Biological age card, which keeps its headline.
  await go(page, '/today/group/health') // Biological Age lives in Home › Health (1.10.0-alpha.70);
  const bio = page.getByTestId('bioage-card');
  const tile = bio.getByTestId('bio-skin');
  await expect(tile).toContainText('Skin');
  await expect(tile.locator('.btile__word')).toHaveText('To be improved');
  await expect(tile).toContainText(HEADLINE);
  await expect(tile).toContainText(/\d{1,2} \w{3} \d{4}/); // the date alone since 1.10.0-alpha.67
  await expect(bio.getByRole('heading', { level: 2 })).toHaveText('Your Biological Age');
  await expect(page.getByTestId('insight-skin')).toHaveCount(0);
  if (process.env.SKIN_SHOTS) await bio.screenshot({ path: `${process.env.SKIN_SHOTS}/p3-focus.png` });

  // The detail.
  await tile.click();
  await expect(page).toHaveURL(/#\/markers\/bioage\/skin$/);
  await expect(page.getByTestId('skin-state')).toHaveText('To be improved');
  await expect(page.getByTestId('skin-headline')).toHaveText(HEADLINE);
  await expect(page.getByTestId('skin-summary')).toContainText('Spots read 0.36% and 0.40% on your last 2 checks, above your baseline of 0.30%');
  await expect(page.getByTestId('skin-side-by-side').locator('img')).toHaveCount(2);
  await expect(page.getByTestId('sign-spots')).toContainText('Up');
  await expect(page.getByTestId('sign-lines')).toContainText('Steady');
  await expect(page.getByTestId('sign-redness')).toContainText('Not followed: too noisy');
  await expect(page.getByTestId('skin-drivers-card')).toContainText('sun 1–3 h · SPF 2 of 7 days');
  const actions = page.getByTestId('skin-actions').locator('li');
  await expect(actions.first()).toHaveText(/^Put on SPF 30/);
  await expect(actions).toHaveCount(2);
  await shot(page, 'detail');
  await axe(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await axe(page);
  await page.emulateMedia({ colorScheme: 'light' });

  // The routine (F10) changes the suggestions, never the state.
  await page.getByTestId('routine-smoking-yes').click();
  await page.getByTestId('routine-retinoid-true').click();
  await page.getByTestId('routine-save').click();
  await expect(page.getByTestId('routine-saved')).toBeVisible();
  await expect(actions).toHaveCount(2);
  await expect(actions.nth(1)).toHaveText(/^Stopping smoking/);
  await expect(page.getByTestId('skin-headline')).toHaveText(HEADLINE);
  await page.reload();
  await expect(page.getByTestId('routine-smoking-yes')).toHaveAttribute('aria-pressed', 'true');

  // The weekly review lists the insight card under Body composition, opening the same detail.
  await go(page, '/insights/cards');
  const row = page.getByTestId('domain-body').getByTestId('row-skin');
  await expect(row).toContainText(HEADLINE);
  await expect(row).toContainText('To be improved');
  await expect(row).toHaveAttribute('href', '#/markers/bioage/skin');

  // The capture screen links back to the Skin page.
  await go(page, '/markers/bioage/skin');
  await page.getByTestId('skin-take').click();
  await expect(page).toHaveURL(/#\/markers\/bioage\/skin-check$/);
  await expect(page.getByTestId('skin-item')).toHaveCount(5);
  await expect(page.getByTestId('skin-noise').locator('tbody tr')).toHaveCount(4);
  await page.getByRole('link', { name: 'Back to Skin' }).click();
  await expect(page).toHaveURL(/#\/markers\/bioage\/skin$/);
});

test('steady: the last two checks inside the band, on every screen', async ({ page }) => {
  await bioCard(page);
  await seed(page, { checks: [...BASELINE, { ago: 7, v: { spots: 0.31 } }, { ago: 0, v: { lines: 0.41 } }], session: true });
  await go(page, '/markers/bioage');
  await expect(page.getByTestId('insight-skin').locator('.icard__headline')).toHaveText('Steady over 4 weeks');
  await expect(page.getByTestId('insight-skin')).toContainText('Steady');
  await go(page, '/today/group/health');
  const tile = page.getByTestId('bio-skin');
  await expect(tile.locator('.btile__word')).toHaveText('Steady');
  await expect(tile.locator('.btile__note')).toHaveCount(1); // only the date: no headline while nothing moved
  await expect(tile).toContainText(/\d{1,2} \w{3} \d{4}/); // the date alone since 1.10.0-alpha.67
  await go(page, '/markers/bioage/skin');
  await expect(page.getByTestId('skin-headline')).toHaveText('Steady over 4 weeks');
  await expect(page.getByTestId('skin-summary')).toContainText('Fine lines, Texture and Spots within your noise of the baseline, over 2 checks since it. Not followed, too noisy: Redness.');
  await expect(page.getByTestId('skin-actions')).toHaveCount(0);
});

test('waiting: no noise session yet, then a baseline still filling', async ({ page }) => {
  await bioCard(page);
  await seed(page, { checks: [{ ago: 7 }, { ago: 0 }], session: false });
  await go(page, '/markers/bioage');
  await expect(page.getByTestId('insight-skin').locator('.icard__headline')).toHaveText('Measure your noise first');
  await expect(page.getByTestId('insight-skin')).toContainText('Waiting for data');
  await go(page, '/today/group/health');
  await expect(page.getByTestId('bio-skin').locator('.btile__word')).toHaveText('Waiting for data');
  await go(page, '/markers/bioage/skin');
  await expect(page.getByTestId('skin-headline')).toHaveText('Measure your noise first');
  await expect(page.getByTestId('skin-side-by-side').locator('img')).toHaveCount(2);
  await expect(page.getByTestId('skin-actions')).toContainText('Measure your noise in your usual place and light');
  await expect(page.getByTestId('sign-lines')).toContainText('Waiting');
  await axe(page);
});

test('before any check: the Bio-age card says so, and My Focus shows no Skin tile', async ({ page }) => {
  await bioCard(page);
  await go(page, '/markers/bioage');
  await expect(page.getByTestId('insight-skin').locator('.icard__headline')).toHaveText('No check yet');
  await page.getByTestId('insight-skin').click();
  await expect(page).toHaveURL(/#\/markers\/bioage\/skin$/);
  await expect(page.getByTestId('skin-take')).toBeVisible();
  await go(page, '/today/group/health');
  await expect(page.getByTestId('bio-dexa')).toBeVisible();
  await expect(page.getByTestId('bio-skin')).toHaveCount(0);
});
