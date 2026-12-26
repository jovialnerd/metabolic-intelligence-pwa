import { expect, type Page } from '@playwright/test';

/**
 * What the demo person's data shows: the Biological age tiles and Map's capacities and categories. Shared by the demo
 * kit (e2e/demo-kit.staging.spec.ts) and the Baseline 2 restore (e2e/baseline2.staging.spec.ts) from 1.10.0-alpha.63.
 */
const go = (page: Page, hash: string) => page.goto(`./#${hash}`);

/** The 2 categories with no test a person can get (biopsy or research only): no file can light them. */
export const NO_MARKER = [6, 9, 35]; // pack v10: whole-blood NAD+ left the workbook, so 9 has no marker the app can store

/**
 * Map: all 8 capacities measured, each reading better than the published value at the person's age; 30 of the 32
 * categories measured (all but NO_MARKER; 23 before 1.10.0-alpha.57). Returns what the capacities and categories say.
 */
export async function mapState(page: Page): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await go(page, '/markers/caps');
  await expect(page.getByTestId('health-score')).toHaveText(/^8\s*of 8 measured$/);
  for (let i = 0; i < 8; i++) {
    const cap = page.getByTestId(`cap-${i}`);
    const text = (await cap.locator('.fcard__line').innerText()).replace(/\s+/g, ' ').trim();
    const val = async (k: string) => { const t = cap.locator(`.hs-bar--${k} .hs-bar__value`); return (await t.count()) ? Number((await t.innerText()).trim()) : NaN; };
    const [you, peer] = [await val('you'), await val('peer')];
    out[`cap-${i}`] = `${text} | you ${you} · your age ${peer}`;
  }
  await go(page, '/markers/cats/all');
  await expect(page.getByTestId('cats-count')).toContainText('29 of 32 measured');
  // the "needs" categories, measured: no "needs a test" left (1.10.0-alpha.57)
  await expect(page.getByTestId('cat-line-19')).not.toContainText('needs a test');
  await expect(page.getByTestId('cat-line-21')).not.toContainText('needs a test');
  const rows = await page.locator('[data-testid^="cat-"][data-measured]').evaluateAll((els) => els.map((e) => [Number(e.getAttribute('data-testid')!.slice(4)), e.getAttribute('data-measured'), (e.textContent ?? '').replace(/\s+/g, ' ').trim()] as const));
  expect(rows.filter(([, m]) => m === 'no').map(([id]) => id).sort((x, y) => x - y)).toEqual(NO_MARKER);
  for (const [id, m, text] of rows) out[`cat-${id}`] = `${m === 'yes' ? 'measured' : 'not measured'} · ${text}`;
  return out;
}

/** The five tiles on Today and the four methods and two cards on Markers › Bio-age; returns what each tile reads. */
export async function allTiles(page: Page): Promise<Record<string, string>> {
  await go(page, '/markers/bioage');
  for (const id of ['method-phenoage', 'method-kdm']) await expect(page.getByTestId(id).locator('.pill')).toHaveText(/^\d+\.\d y$/);
  await expect(page.getByTestId('method-dexa')).not.toContainText('LOCKED');
  await expect(page.getByTestId('insight-skin')).toContainText('Accomplishment');
  await go(page, '/today/group/health') // Biological Age lives in Home › Health (1.10.0-alpha.70);
  const card = page.getByTestId('bioage-card');
  await card.scrollIntoViewIfNeeded();
  const out: Record<string, string> = {};
  for (const id of ['bio-phenoage', 'bio-kdm', 'bio-dexa', 'bio-vascular', 'bio-skin']) {
    await expect(card.getByTestId(id)).toBeVisible();
    out[id] = (await card.getByTestId(id).innerText()).replace(/\s+/g, ' ').trim();
  }
  expect(out['bio-skin']).toContain('Fine lines down on your last 2 checks');
  // 1.10.0-alpha.58: no tile cuts its words; "Accomplishment" takes two columns instead
  await expect(card.getByTestId('bio-skin')).toHaveClass(/btile--wide/);
  // cut = any part of a tile reaching past the tile's own edge (its padding may take a few pixels of a long line)
  const cut = await card.locator('.btile').evaluateAll((els) => els.filter((e) => {
    const edge = e.getBoundingClientRect().right - parseFloat(getComputedStyle(e).borderRightWidth);
    return [...e.querySelectorAll('*')].some((k) => k.getBoundingClientRect().right > edge + 0.5);
  }).map((e) => e.getAttribute('data-testid')));
  expect(cut).toEqual([]);
  return out;
}

