import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

/**
 * 1.10 insight cards: the feed in My Focus, the picker's groups, a card's detail with Show in My Focus,
 * and the weekly review by domain. Made-up readings dated around today, so the 7-day rules apply.
 */

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** A Withings export with 4 days of morning and evening blood pressure, 142/88 on average. */
function withingsBp(): Buffer {
  const rows = [0, 1, 2, 3].flatMap((ago) => [`"${day(ago)} 07:30:00",60,141,88,`, `"${day(ago)} 21:00:00",62,143,88,`]);
  const files = {
    'README.txt': "Below are the details of the data you've exported from Health Mate:\n",
    'weight.csv': ['Date,"Weight (kg)","Fat mass (kg)","Bone mass (kg)","Muscle mass (kg)","Hydration (kg)",Comments', `"${day(0)} 07:25:00",81.00,,,,,`].join('\n'),
    'bp.csv': ['Date,"Heart rate",Systolic,Diastolic,Comments', ...rows].join('\n')
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
}

const LABS = (date: string) => ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting', `${date},LifeLabs,hba1c,5.3,%,,,`, `${date},LifeLabs,glucose,5.0,mmol/L,,,yes`].join('\n');

async function importFile(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await page.goto('/#/you');
  await page.getByRole('link', { name: /Import a file/ }).click();
  await page.getByTestId('import-file').setInputFiles({ name, mimeType, buffer });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('check')).toBeVisible();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

test('with no data the feed says so, and the picker offers every insight card by domain', async ({ page }) => {
  await page.goto('/');
  const feed = page.getByTestId('insight-feed');
  await expect(feed).toContainText('Insights for You');
  await expect(feed).toContainText('Nothing to report today');
  await page.getByTestId('focus-edit-link').click();
  await expect(page.getByTestId('focus-insight-note')).toContainText('every insight card can go in My Focus');
  for (const g of ['Recovery and Wellbeing', 'Fitness and Performance', 'Body Composition', 'Metabolic and Heart', 'More Cards']) await expect(page.getByTestId(`pickgroup-${g}`)).toBeVisible();
  await expect(page.getByTestId('pickgroup-Metabolic and Heart')).toContainText('Blood Pressure');
  await expect(page.getByTestId('pickgroup-Metabolic and Heart')).toContainText('Strong evidence');
  await page.getByTestId('pick-bp').check();
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  const bp = page.getByTestId('insight-bp');
  await expect(bp).toContainText('Waiting for data');
  await expect(bp).toContainText('Waiting for a week of readings');
});

test('home readings over the line make a clinician card that agrees on every screen; labs in range make a win', async ({ page }) => {
  await importFile(page, 'Withings_data.zip', 'application/zip', withingsBp());
  await importFile(page, 'labs.csv', 'text/csv', Buffer.from(LABS(day(2))));
  await page.goto('/');
  const feed = page.getByTestId('insight-feed');
  const rows = feed.locator('.ifeed__row');
  await expect(rows.first()).toHaveAttribute('data-testid', 'feed-bp'); // clinician cards come first
  await expect(page.getByTestId('feed-bp')).toContainText('Talk to a clinician');
  await expect(page.getByTestId('feed-bp')).toContainText('Above the home threshold');
  await expect(page.getByTestId('feed-glucose')).toContainText('Accomplishment');

  await page.getByTestId('insight-feed-all').click();
  await expect(page).toHaveURL(/#\/today\/insights$/);
  const card = page.getByTestId('insight-bp');
  await expect(card).toContainText('142/88');
  await expect(card).toContainText('7-day home average 142/88 mmHg from 8 readings on 4 days');
  await expect(card).toContainText('Book a check with your doctor');
  await expect(card).toContainText('Strong evidence');
  await card.click();
  await expect(page).toHaveURL(/#\/today\/insight\/bp$/);
  const detail = page.getByTestId('insight-detail');
  await expect(detail.getByRole('heading', { level: 1 })).toHaveText('Blood Pressure');
  await expect(detail).toContainText('142/88 mmHg');
  await expect(detail).toContainText('stage 1 starts at 130/80');
  await page.getByTestId('insight-pin').check();
  // The box ticks before the choice is stored; a reload before then dropped it (about 1 run in 4).
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<unknown>((res) => {
            const open = indexedDB.open('mi-personal');
            open.onsuccess = () => {
              const r = open.result.transaction('settings').objectStore('settings').get('today.focus');
              r.onsuccess = () => res(r.result?.value ?? null);
            };
          })
      )
    )
    .toContain('bp');
  await page.goto('/');
  // Picked: on My Focus with its data only (state, headline, value, source); what to do stays in the detail.
  const focusBp = page.getByTestId('insight-bp');
  await expect(focusBp).toContainText('142/88');
  await expect(focusBp).toContainText('Talk to a clinician');
  await expect(focusBp).toContainText('Above the home threshold');
  await expect(focusBp).not.toContainText('Book a check with your doctor');
  await expect(focusBp).not.toContainText('Next check');
  await expect(focusBp).not.toContainText('7-day home average 142/88 mmHg from 8 readings');
  await expect(page.getByTestId('insight-feed')).not.toContainText('Up to 3 to work on');

  await page.goto('/#/insights/cards');
  await expect(page.getByTestId('row-bp')).toContainText('Talk to a clinician');
  await expect(page.getByTestId('row-glucose')).toContainText('Accomplishment');
  await expect(page.getByTestId('row-glucose')).toContainText('In range');
  await expect(page.getByTestId('domain-recovery')).toContainText('Recovery Status');

  // The values the cards read are the ones Map › Your Values lists.
  await page.goto('/#/markers/values');
  await expect(page.getByTestId('m-hba1c')).toContainText('5.3');
});

// ---------------- 1.10.0-alpha.27: the last reading on every card, the same as elsewhere ----------------

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A day as the app writes it: "14 Dec 2026". */
const shownDay = (ago: number) => {
  const [y, m, d] = day(ago).split('-').map(Number);
  return `${d} ${MON[m! - 1]} ${y}`;
};

/** Made-up Withings readings: blood pressure on 2 days (the card waits for 3), PWV and the visceral fat index twice, one weigh-in. */
function withingsLast(): Buffer {
  const files = {
    'README.txt': "Below are the details of the data you've exported from Health Mate:\n",
    'weight.csv': ['Date,"Weight (kg)","Fat mass (kg)","Bone mass (kg)","Muscle mass (kg)","Hydration (kg)",Comments', `"${day(1)} 07:25:00",81.35,,,62.40,,`].join('\n'),
    'bp.csv': ['Date,"Heart rate",Systolic,Diastolic,Comments', `"${day(2)} 07:30:00",60,121,77,`, `"${day(1)} 07:30:00",61,126,81,`].join('\n'),
    'pwv.csv': ['date,value', `"${day(9)} 07:25:00",7.42`, `"${day(2)} 07:25:00",7.61`].join('\n'),
    'other.csv': ['type,date,value,unit,position', `"Visceral fat","${day(10)} 07:25:00",9,`, `"Visceral fat","${day(1)} 07:25:00",10,`].join('\n')
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
}

async function pin(page: Page, id: string) {
  await page.goto(`/#/today/insight/${id}`);
  await page.getByTestId('insight-pin').check();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<unknown>((res) => {
            const open = indexedDB.open('mi-personal');
            open.onsuccess = () => {
              const r = open.result.transaction('settings').objectStore('settings').get('today.focus');
              r.onsuccess = () => res(r.result?.value ?? null);
            };
          })
      )
    )
    .toContain(id);
}

test('every card in My Focus shows its last reading, worded and rounded as on Markers, Night Signals and the Health Score', async ({ page }) => {
  await importFile(page, 'Withings_data.zip', 'application/zip', withingsLast());
  // Two mornings, the last 2 days ago: nothing was recorded last night.
  await importFile(page, 'polar_daily.csv', 'text/csv', Buffer.from(`date,hrv_rmssd_ms,hr_night_bpm,sleep_h\n${day(3)},52,54,7.5\n${day(2)},48.6,52.4,7.0833\n`));

  await page.goto('/#/markers/values');
  await expect(page.getByTestId('m-bp_systolic').locator('.value')).toHaveText('126 mmHg');
  await expect(page.getByTestId('m-bp_diastolic').locator('.value')).toHaveText('81 mmHg');
  await expect(page.getByTestId('m-pwv').locator('.value')).toHaveText('7.6 m/s');
  await expect(page.getByTestId('m-visceral_fat').locator('.value')).toHaveText('10 index');
  await expect(page.getByTestId('m-hrv_rmssd_night').locator('.value')).toHaveText('49 ms');
  await expect(page.getByTestId('m-hr_night').locator('.value')).toHaveText('52 bpm');
  await expect(page.getByTestId('m-weight').locator('.value')).toHaveText('81.35 kg');

  for (const id of ['bp', 'recovery', 'sleeptime', 'visceral', 'pwv']) await pin(page, id);
  await page.goto('/');
  // 1.10.0-alpha.69 (Phase 12, option B): the big number is what the card judges where it has one, else the last
  // reading; the last reading's day is on the last line
  const expected: Record<string, [string, number]> = {
    bp: ['126/81 mmHg', 1],
    recovery: ['49 ms', 2],
    sleeptime: ['7 h 05 min', 2],
    visceral: ['9.5 index, 30-day average', 1], // what the card judges, named; the last reading (index 10) is the graph's newest dot
    pwv: ['7.5 m/s, 4-week average', 2]
  };
  for (const [id, [text, ago]] of Object.entries(expected)) {
    await expect(page.getByTestId(`mini-${id}`)).toHaveText(text);
    await expect(page.getByTestId(`last-${id}`)).toHaveText(new RegExp(` · ${shownDay(ago)}$`));
  }
  // Blood pressure waits for a week of readings, and still shows the last one.
  await expect(page.getByTestId('insight-bp')).toContainText('Waiting for a week of readings');
  // Night Signals: no reading last night, so the last one and its day, as on Markers.
  const signals = page.getByTestId('focus-signals');
  await expect(signals.getByTestId('signals-hrv')).toHaveText('49 ms HRV');
  await expect(signals.getByTestId('signals-hr')).toHaveText('52 bpm');
  await expect(signals.getByTestId('signals-sleep')).toHaveText('7 h 05 min');
  await expect(signals).toContainText(`Last reading · ${shownDay(2)}`);
  await expect(signals.locator('.fcard__title')).toHaveText('Night Signals');

  // The same line on the card's page, and in Insights for You.
  await page.goto('/#/today/insight/bp');
  await expect(page.getByTestId('last-bp')).toHaveText(`Last reading 126/81 mmHg · ${shownDay(1)}`);
  await page.goto('/#/today/insight/pwv');
  await expect(page.getByTestId('last-pwv')).toHaveText(`Last reading 7.6 m/s · ${shownDay(2)}`);

  // The Health Score reads the same HRV, under its new heading.
  await page.goto('/#/today/health');
  await expect(page.getByTestId('cap-heading')).toHaveText('Core Metabolic Capacities');
  await expect(page.getByTestId('cap-3')).toContainText('Recovery Capacity');
  await expect(page.getByTestId('cap-3')).toContainText(`Overnight HRV (RMSSD) 49 ms · ${shownDay(2)}`);
  // Body: the weigh-in as Markers shows it.
  await page.goto('/#/today/body');
  await expect(page.getByTestId('focus-weight')).toHaveText('81.35 kg');
});
