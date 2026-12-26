import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The daily layer (lifestyle phase 4, boards 151–155; 1.10.0-alpha.62), staging builds only. Synthetic data: a
 * 65-year-old with the safety check answered No, ten nights of bedtime 23:00 and wake 07:00, and made-up mornings.
 */
const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (back: number) => {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const TODAY = dayOf(0);
const go = (page: Page, hash: string) => page.goto(`./#${hash}`);
const SAFETY = ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin'];

async function seed(page: Page, o: { nights?: number } = {}) {
  await go(page, '/you');
  await expect(page.getByTestId('you')).toBeVisible();
  const nights = Array.from({ length: o.nights ?? 0 }, (_, i) => dayOf(i));
  await page.evaluate(async ({ keys, today, nights }) => {
    const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings', 'lifestyleAnswers', 'markerLogs'], 'readwrite');
      t.objectStore('settings').put({ key: 'profile', value: { birthDate: '1961-05-04', sex: 'female' } });
      for (const key of keys) t.objectStore('lifestyleAnswers').add({ key, value: 'No', date: today });
      // bedtime 23:00 (minutes from the morning's midnight: −60) and wake 07:00 (420)
      for (const d of nights) {
        t.objectStore('markerLogs').add({ metric: 'sleep_start', date: d, value: -60, unit: 'min', source: 'polar', tier: 'F' });
        t.objectStore('markerLogs').add({ metric: 'sleep_end', date: d, value: 420, unit: 'min', source: 'polar', tier: 'F' });
      }
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
  }, { keys: SAFETY, today: TODAY, nights });
  await page.reload();
}

async function dayTypeToday(page: Page, type: 'training' | 'rest') {
  await go(page, '/train');
  const wd = await page.evaluate(() => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!);
  await page.getByTestId(`type-${wd}-${type}`).click();
}

const HEADER = 'date,hrv_rmssd_ms,hr_night_bpm,breathing_rate_per_min,ans_charge,nightly_recharge_1to6,sleep_h,sleep_score,soreness_1to5,joints_1to5,energy_1to5,stress_1to5,note';
/** 48 mornings: HRV 57, 60, 63 in turn, a steady last week, check-ins of energy 4 and soreness 2, today 3 and 2. */
async function steadyMornings(page: Page) {
  const rows = Array.from({ length: 48 }, (_, i) => {
    const d = dayOf(47 - i);
    const feel = i === 47 ? { energy: 3, soreness: 2 } : i >= 19 ? { energy: 4, soreness: 2 } : null;
    return `${d},${60 + 3 * ((i % 3) - 1)},${50 + 2 * ((i % 3) - 1)},,,,7.5,,${feel?.soreness ?? ''},,${feel?.energy ?? ''},,`;
  });
  await go(page, '/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'polar_daily.csv', mimeType: 'text/csv', buffer: Buffer.from(`${HEADER}\n${rows.join('\n')}\n`) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Morning Check-In CSV');
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

async function axe(page: Page, where: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${where}: ${v.id}`)).toEqual([]);
}

test('Three for Today and Plan › Day follow the Playbook and your measured bedtime (boards 151, 152)', async ({ page }) => {
  await seed(page, { nights: 10 });
  await dayTypeToday(page, 'training');
  await steadyMornings(page);

  await go(page, '/today');
  const acts = page.getByTestId('actions');
  await expect(acts.getByTestId('act-0')).toBeVisible();
  await expect(acts.locator('.act__tag')).toHaveText([/^(Train|Move)$/, /^(Fuel|Food)$/, 'Sleep']);
  // the session names the best-ranked workout of your Playbook (with these mornings the engine ranks intervals or strength first)
  await expect(acts.getByTestId('act-from-0')).toHaveText(/^.+ · grade [A-D] · \d+(st|nd|rd|th) in your Playbook$/);
  const served = (await acts.getByTestId('act-from-0').textContent())!.split(' · ')[0]!;
  await expect(acts.getByTestId('act-from-1')).toContainText('in your Playbook');
  // sleep 7 h 30 is on target here, so dim evenings ranks above enough sleep; both run on the measured 23:00
  await expect(acts.getByTestId('act-2')).toContainText('by 23:00');
  await expect(acts).not.toContainText(/alcohol/i);
  await expect(acts.getByTestId('acts-ai')).toHaveText('Grades made by AI agents, not yet reviewed by a human expert.');
  await axe(page, 'Three for Today');
  await acts.getByTestId('act-from-0').click();
  await expect(page.getByTestId('pb-action-name')).toHaveText(served);

  await go(page, '/plan');
  await expect(page.getByTestId('day-bedtime-time')).toHaveText('Your bedtime 23:00');
  await expect(page.getByTestId('day-bedtime-from')).toContainText('Median of the last 10 nights');
  const timed = page.getByTestId('day-timed');
  await expect(timed.getByTestId('timed-wake')).toContainText('07:00');
  await expect(timed.getByTestId('timed-caffeine')).toContainText('14:00');
  await expect(timed.getByTestId('timed-caffeine')).toContainText('9 h before bed');
  await expect(timed.getByTestId('timed-dim')).toContainText('20:00');
  await expect(timed.getByTestId('timed-eat')).toContainText('21:00');
  await expect(timed.getByTestId('timed-bed')).toContainText('23:00');
  await expect(timed.getByTestId('timed-session')).toContainText('17:30');
  await expect(timed).not.toContainText(/13 h|200 mg/);
  await expect(timed).toContainText('Grades made by AI agents, not yet reviewed by a human expert.');
  // the stack's day plan uses the same bedtime
  await expect(page.getByTestId('day-plan')).toBeVisible();
  await axe(page, 'Plan › Day');

  await go(page, '/stack/timing');
  await expect(page.getByTestId('anchor-measured')).toContainText('bedtime 23:00 (10 nights)');
});

test('Recovery grades and gates with Altitude, a category’s lifestyle three, and Today’s Priorities on a rest day (boards 153–155)', async ({ page }) => {
  await seed(page);
  await go(page, '/train/recovery');
  await page.getByTestId('add-protocol').click();
  await expect(page.getByTestId('add-altitude')).toBeVisible();
  await page.getByTestId('add-cold').click();
  await page.getByTestId('add-protocol').click();
  await page.getByTestId('add-altitude').click();
  await page.getByTestId('add-protocol').click();
  await page.getByTestId('add-sauna').click();
  await expect(page.getByTestId('rec-cold-T2')).toContainText('13 sources');
  await expect(page.getByTestId('rec-gate-T2')).toContainText('Ask a clinician first. No study in people over 65 was found');
  await expect(page.getByTestId('rec-care-T1')).toContainText('stand up slowly');
  await expect(page.getByTestId('rec-dose-T3')).toContainText('live high, train low');
  await expect(page.getByTestId('rec-ai-cold')).toHaveText('Grades made by AI agents, not yet reviewed by a human expert.');
  await expect(page.getByTestId('recovery')).not.toContainText(/alcohol/i);
  await axe(page, 'Recovery');

  await go(page, '/markers/cat/22');
  const ls = page.getByTestId('cat-lifestyle');
  await expect(ls.getByTestId('cat-ls-P8')).toContainText('A here, large effect');
  await expect(ls.getByTestId('cat-ls-P8')).toContainText('adapted');
  await expect(ls.locator('.pbcat')).toHaveCount(3);
  await expect(ls.getByTestId('cat-lifestyle-ai')).toContainText('not yet reviewed by a human expert');
  await axe(page, 'Map category');

  await dayTypeToday(page, 'rest');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    await new Promise<void>((ok) => { const t = db.transaction(['settings'], 'readwrite'); t.objectStore('settings').put({ key: 'today.focus', value: ['priorities', 'week'] }); t.oncomplete = () => ok(); });
    db.close();
  });
  await go(page, '/today');
  const card = page.getByTestId('focus-priorities');
  await expect(card.getByTestId('prio-day')).toHaveText('Rest day');
  await expect(card.locator('.pbline')).toHaveCount(3);
  await expect(card.getByTestId('prio-P8')).toBeVisible();
  await expect(card.getByTestId('prio-P3')).toHaveCount(0);
});

test('the morning card names the next timed step of the day before the check-in (1.10.0-alpha.64, board 157)', async ({ page }) => {
  const d = new Date();
  d.setHours(7, 5, 0, 0);
  await page.clock.setFixedTime(d);
  await seed(page, { nights: 10 });
  await dayTypeToday(page, 'training');
  await go(page, '/today');
  const next = page.getByTestId('briefing').getByTestId('morning-next');
  await expect(next).toHaveText(/^Next: .+ · \d\d:\d\d$/);
  await expect(page.getByTestId('briefing').getByTestId('morning-week')).toHaveCount(['Mon'].includes(d.toDateString().slice(0, 3)) ? 0 : 1);
});

test('the Healthy long life layout opens Today with Today’s Priorities, Biological Age and Do Next (1.10.0-alpha.65, board 160)', async ({ page }) => {
  await seed(page);
  await go(page, '/you/layout');
  await expect(page.getByTestId('layout-pick-longevity')).toContainText('Today’s Priorities');
  await page.getByTestId('layout-pick-longevity').click();
  await go(page, '/today');
  await expect(page.getByTestId('top-three')).toContainText('Your Top Three');
  const prio = page.getByTestId('focus-priorities');
  await expect(prio).toBeVisible();
  const y = async (l: ReturnType<Page['getByTestId']>) => (await l.first().boundingBox())!.y;
  expect(await y(page.getByTestId('top-three'))).toBeLessThan(await y(prio));
  expect(await y(prio)).toBeLessThan(await y(page.getByTestId('more-today')));
  expect(await y(page.getByTestId('actions'))).toBeGreaterThan(await y(page.getByTestId('more-today')));
});
