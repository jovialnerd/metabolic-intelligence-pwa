import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Phase 1 spike: inside the Android app the page gets a MessagePort in the app's first message.
 * Here a page script plays the Android side over a real MessageChannel.
 */

async function connect(page: Page, granted: string[] = ['SLEEP', 'EXERCISE']) {
  await page.evaluate((g) => {
    const ch = new MessageChannel();
    const hello = { v: 1, shell: '0.1.0', hc: 'available', history: true, background: false, granted: g, asked: 21 };
    ch.port1.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      const answer =
        m.op === 'ping' ? { v: 1, op: 'pong', id: m.id, at: new Date().toISOString() }
        : m.op === 'status' ? { ...hello, op: 'status', id: m.id }
        : m.op === 'requestPermissions' ? { v: 1, op: 'permissions', id: m.id, granted: [...g, 'WEIGHT'] }
        : { v: 1, op: 'error', id: m.id, code: 'unknownOp' };
      ch.port1.postMessage(JSON.stringify(answer));
    };
    (window as unknown as { __androidSide: MessagePort }).__androidSide = ch.port1; // keep it alive
    // Chrome sends the app's messages from android-app://<this site's host> once assetlinks.json checks out
    window.dispatchEvent(
      new MessageEvent('message', { data: JSON.stringify({ ...hello, op: 'hello' }), origin: `android-app://${location.host}`, ports: [ch.port2] })
    );
  }, granted);
}

test('no Android card in a browser; once the app connects, the card shows its status and the link answers', async ({ page }) => {
  await page.goto('/#/you');
  await expect(page.getByTestId('data-link')).toBeVisible();
  await expect(page.getByTestId('android-app')).toHaveCount(0);

  await connect(page);
  await expect(page.getByTestId('android-status')).toContainText('Android app 0.1.0 · Health Connect ready');
  await expect(page.getByTestId('android-access')).toContainText('2 of 21 data types allowed · older than 30 days: yes');

  await page.getByTestId('android-ping').click();
  await expect(page.getByTestId('android-note')).toContainText(/Answered in \d+ ms\./);
  await page.getByTestId('android-ask').click();
  await expect(page.getByTestId('android-note')).toHaveText('3 data types allowed.');
  await expect(page.getByTestId('android-access')).toContainText('3 of 21 data types allowed');
});

test('a port from another origin is refused and said so', async ({ page }) => {
  await page.goto('/#/you');
  await expect(page.getByTestId('data-link')).toBeVisible();
  // a message posted to this window always has this origin, so the refusal is driven through the same handler
  await page.evaluate(() => {
    const ch = new MessageChannel();
    window.dispatchEvent(new MessageEvent('message', { data: '{}', origin: 'https://evil.example', ports: [ch.port2] }));
  });
  await expect(page.getByTestId('android-refused')).toContainText('https://evil.example');
  await expect(page.getByTestId('android-status')).toHaveCount(0);
  // an app's package name proves nothing
  await page.evaluate(() => {
    const ch = new MessageChannel();
    window.dispatchEvent(new MessageEvent('message', { data: '{}', origin: 'android-app://com.intelisoftconsulting.mi.spike', ports: [ch.port2] }));
  });
  await expect(page.getByTestId('android-refused')).toContainText('android-app://com.intelisoftconsulting.mi.spike');
  await expect(page.getByTestId('android-status')).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`accessibility (${scheme}): the Android card`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/#/you');
    await expect(page.getByTestId('data-link')).toBeVisible();
    await connect(page);
    await page.getByTestId('android-ping').click();
    await expect(page.getByTestId('android-note')).toBeVisible();
    const r = await new AxeBuilder({ page }).include('[data-testid="android-app"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  });
}
