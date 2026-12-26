import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * 1.10 Skin check, Phase 1: protocol, live quality gates, auto-capture, the aligned crop, the baseline and
 * delete. The camera is a made-up canvas stream (grey, with skin-like texture) and the face detector a
 * stand-in that returns fixed landmarks, so no real face is used and no model is needed. The real
 * MediaPipe detector is checked on a phone (release notes' spike checklist).
 */

interface Cam { leftDrop?: number; level?: number; deny?: boolean; face?: boolean; slowCalls?: number }

async function fakeCamera(page: Page, cam: Cam) {
  await page.addInitScript((cfg: Cam) => {
    const W = 640, H = 480;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(W, H);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const blocks: number[] = [];
    for (let i = 0; i < (W / 4) * (H / 4); i++) blocks.push(rnd() * 50 - 25);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = (cfg.level ?? 140) + blocks[(y >> 2) * (W / 4) + (x >> 2)]! - (x < W / 2 ? cfg.leftDrop ?? 0 : 0);
        const i = (y * W + x) * 4;
        img.data[i] = v; img.data[i + 1] = v * 0.86; img.data[i + 2] = v * 0.76; img.data[i + 3] = 255;
      }
    }
    let t = 0;
    const draw = () => {
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = t++ % 2 ? '#000' : '#010101'; // a changing pixel keeps frames flowing
      ctx.fillRect(0, 0, 1, 1);
      requestAnimationFrame(draw);
    };
    const getUserMedia = async () => {
      if (cfg.deny) throw new DOMException('Permission denied', 'NotAllowedError');
      draw();
      return canvas.captureStream(30);
    };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = getUserMedia;
    else Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia } });

    if (cfg.face !== false) {
      const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
      const set = (i: number, x: number, y: number) => { lm[i] = { x, y }; };
      set(33, 0.33, 0.45); set(263, 0.67, 0.45); set(468, 0.378, 0.45); set(473, 0.622, 0.45);
      set(50, 0.38, 0.6); set(280, 0.62, 0.6); set(234, 0.28, 0.52); set(454, 0.72, 0.52); set(10, 0.5, 0.22); set(152, 0.5, 0.84);
      const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -40, 1];
      let slow = cfg.slowCalls ?? 0;
      (window as unknown as { __miFakeFace: () => unknown }).__miFakeFace = () => {
        if ((window as unknown as { __miFaceAway?: boolean }).__miFaceAway) return null; // phone lowered
        if (slow > 0) { slow--; const end = performance.now() + 450; while (performance.now() < end) { /* a detector warming up */ } }
        return { landmarks: lm, blendshapes: { mouthSmileLeft: 0.05, jawOpen: 0.02 }, matrix };
      };
    }
  }, cam);
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}
const shot = async (page: Page, name: string) => {
  if (process.env.SKIN_SHOTS) await page.screenshot({ path: `${process.env.SKIN_SHOTS}/${name}.png`, fullPage: true });
};

for (const scheme of ['light', 'dark'] as const) {
  test(`skin check (${scheme}): gates pass, the photo is taken by itself, kept, counted, backed up apart and deleted`, async ({ page, baseURL }) => {
    const outside: string[] = [];
    page.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
    await page.emulateMedia({ colorScheme: scheme });
    await fakeCamera(page, {});
    await page.goto('/#/markers/bioage/skin-check');
    await expect(page.getByTestId('skin-protocol')).toContainText('The Same Way Every Week');
    await expect(page.getByTestId('skin-baseline')).toHaveText('Baseline: 0 of 3');
    await axe(page);

    await page.getByTestId('skin-start').click();
    const live = page.getByTestId('skin-live');
    await expect(live.or(page.getByTestId('skin-review'))).toBeVisible();
    // Every gate passes on this frame, so after 12 frames in a row the photo is taken with no tap.
    const review = page.getByTestId('skin-review');
    await expect(review).toBeVisible({ timeout: 10_000 });
    const crop = page.getByTestId('skin-crop');
    await expect.poll(() => crop.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(512);
    expect(await crop.evaluate((i: HTMLImageElement) => i.naturalHeight)).toBe(512);
    // The boxes where the signs are read can be shown over the crop.
    await page.getByTestId('skin-show-regions').click();
    await expect(page.getByTestId('skin-regions').locator('rect')).toHaveCount(6);
    await shot(page, `${scheme}-review`);
    await axe(page);
    await page.getByTestId('skin-keep').click();

    // The week's three taps.
    await expect(page.getByTestId('skin-taps')).toBeVisible();
    await page.getByTestId('sun-1-3').click();
    await page.getByTestId('spf-3').click();
    await page.getByTestId('sym-dry').click();
    await expect(page.getByTestId('sun-1-3')).toHaveAttribute('aria-pressed', 'true');
    await shot(page, `${scheme}-taps`);
    await axe(page);
    await page.getByTestId('skin-taps-save').click();

    await expect(page.getByTestId('skin-item')).toHaveCount(1);
    await expect(page.getByTestId('skin-baseline')).toHaveText('Baseline: 1 of 3');
    const signs = page.getByTestId('skin-signs');
    await expect(signs).toContainText(/Fine lines \d+\.\d\d · Texture \d+\.\d\d · Spots \d+\.\d\d% · Redness [+-]\d+\.\d/);
    await expect(page.getByTestId('skin-drivers')).toHaveText('Sun 1–3 h · SPF 3 of 7 · dry');
    await expect(page.getByTestId('skin-noise')).toContainText('not measured yet');
    await expect(page.getByTestId('skin-measures')).toContainText('test');
    await shot(page, `${scheme}-list`);
    await axe(page);

    // Determinism: drop the stored signs, reload, and the app reads them again from the stored crop: identical.
    const first = await signs.textContent();
    await page.evaluate(() => new Promise<void>((done, fail) => {
      const req = indexedDB.open('mi-personal');
      req.onerror = () => fail(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('skinChecks', 'readwrite');
        tx.objectStore('skinChecks').openCursor().onsuccess = (e) => {
          const cur = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
          if (!cur) return;
          const { signs: _gone, ...rest } = cur.value as Record<string, unknown>;
          void _gone;
          cur.update(rest);
          cur.continue();
        };
        tx.oncomplete = () => { req.result.close(); done(); };
      };
    }));
    await page.reload();
    await expect(page.getByTestId('skin-item')).toHaveCount(1);
    await expect(signs).toHaveText(first!);
    await expect.poll(() => page.locator('.skin-thumb').first().evaluate((i) => (i as HTMLImageElement).naturalWidth ?? 0)).toBe(512);

    // Data shows the check; the backup offers the photo as a tick-in, off by default.
    await page.goto('/#/today/data');
    await expect(page.getByTestId('table-counts')).toContainText('Skin checks');
    const tick = page.getByTestId('backup-photos');
    await expect(tick).toContainText('Include skin-check photos (1)');
    await expect(tick.locator('input')).not.toBeChecked();

    // Delete takes two taps and removes the photo too.
    await page.goto('/#/markers/bioage/skin-check');
    await page.getByTestId('skin-delete').click();
    await page.getByTestId('skin-delete-yes').click();
    await expect(page.getByTestId('skin-item')).toHaveCount(0);
    await expect(page.getByTestId('skin-baseline')).toHaveText('Baseline: 0 of 3');
    await page.goto('/#/today/data');
    await expect(page.getByTestId('backup')).toBeVisible();
    await expect(page.getByTestId('backup-photos')).toHaveCount(0);

    expect(outside).toEqual([]);
  });
}

test('skin check: uneven light holds the shutter and says what to fix', async ({ page }) => {
  await fakeCamera(page, { leftDrop: 70 });
  await page.goto('/#/markers/bioage/skin-check');
  await page.getByTestId('skin-start').click();
  const light = page.getByTestId('gate-light');
  await expect(light).toContainText('To fix: Light uneven: face the light square on');
  await expect(page.getByTestId('gate-distance')).toContainText('Distance right');
  await expect(page.getByTestId('skin-say')).toHaveText('Light uneven: face the light square on'); // the first thing to fix, large, on the camera
  await shot(page, 'light-live');
  await axe(page);
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('skin-review')).toHaveCount(0);
  await page.getByTestId('skin-cancel').click();
  await expect(page.getByTestId('skin-protocol')).toBeVisible();
});

test('skin check: a dark room says more light', async ({ page }) => {
  await fakeCamera(page, { level: 45 });
  await page.goto('/#/markers/bioage/skin-check');
  await page.getByTestId('skin-start').click();
  await expect(page.getByTestId('gate-light')).toContainText('More light on your face');
});

test('skin check: camera refused and model missing each say what to do', async ({ page, browser, baseURL }) => {
  await fakeCamera(page, { deny: true });
  await page.goto('/#/markers/bioage/skin-check');
  await page.getByTestId('skin-start').click();
  await expect(page.getByTestId('skin-error')).toContainText('Camera access is off');

  // No model on the site: the host answers with its home page, as many do. (Service worker off, so the
  // test can stand in for the server.)
  const ctx = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  const other = await ctx.newPage();
  await other.route('**/models/face_landmarker.task', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body>' + ' '.repeat(4000) + '</body></html>' }));
  await fakeCamera(other, { face: false });
  await other.goto('/#/markers/bioage/skin-check');
  await other.getByTestId('skin-start').click();
  await expect(other.getByTestId('skin-error')).toContainText('The face model is not on this site yet');
  await ctx.close();
});

test('skin check: the production build shows no entry on Bio-age', async ({ page }) => {
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('method-phenoage')).toBeVisible();
  await expect(page.getByTestId('skin-entry')).toHaveCount(0);
  await expect(page.getByTestId('bioage-skin')).toHaveCount(0); // the Skin card shows in staging builds only, until Phase 3 passes
});

// The real MediaPipe detector and model, when the model is in public/models: it loads, runs on the
// made-up frame (no face in it), reports its measures, and the library sends nothing to Google.
const HAS_MODEL = (await import('node:fs')).existsSync('public/models/face_landmarker.task');
test('skin check: the real face detector loads and runs on this browser, with no outside requests', async ({ page, baseURL }) => {
  test.skip(!HAS_MODEL, 'face model not in public/models');
  test.setTimeout(60_000);
  const outside: string[] = [];
  const chunks: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  page.on('response', async (r) => { if (/\/assets\/SkinCheck-[^/]+\.js$/.test(r.url())) chunks.push(await r.text()); });
  await fakeCamera(page, { face: false });
  await page.goto('/#/markers/bioage/skin-check');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller); // as on a phone after its first visit
  await page.getByTestId('skin-start').click();
  await expect(page.getByTestId('skin-live')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId('gate-face')).toContainText('Show your whole face inside the oval');
  const measures = page.getByTestId('skin-measures');
  await measures.locator('summary').click();
  await expect(measures).toContainText(/mediapipe \((GPU|CPU)\)/);
  await expect(measures).toContainText(/First detection\s*\d+ ms/);
  await expect(measures).toContainText(/Whole frame, typical\s*—/); // no face in this frame, so no typical times yet
  await expect(measures).toContainText('model saved on this phone'); // kept by the service worker for offline checks
  await shot(page, 'real-detector');
  expect(chunks.length).toBe(1);
  expect(chunks[0]).not.toContain('odml.pa.googleapis.com');
  await page.getByTestId('skin-cancel').click();
  expect(outside).toEqual([]);
});

test('skin check: the offline line finds the saved model even when the host sends a Vary header', async ({ page }) => {
  await fakeCamera(page, {});
  await page.goto('/#/markers/bioage/skin-check');
  // As some hosts do: the saved copy varies on a header that a plain lookup does not send.
  await page.evaluate(async () => {
    const c = await caches.open('mi-skin-v1');
    await c.put(new Request('/models/face_landmarker.task', { headers: { 'X-Host': 'a' } }),
      new Response(new Uint8Array(2048), { headers: { 'Content-Type': 'application/octet-stream', Vary: 'X-Host' } }));
  });
  const measures = page.getByTestId('skin-measures');
  await measures.locator('summary').click();
  await expect(measures).toContainText('model saved on this phone');
});

test('skin check: while the detector warms up it says so, and warm-up stays out of the typical times', async ({ page }) => {
  await fakeCamera(page, { slowCalls: 4 });
  await page.goto('/#/markers/bioage/skin-check');
  await page.getByTestId('skin-start').click();
  await expect(page.getByTestId('skin-say')).toHaveText('Getting the face detector ready…');
  await expect(page.getByTestId('skin-review')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('skin-keep').click();
  const measures = page.getByTestId('skin-measures');
  await measures.locator('summary').click();
  const text = (await measures.textContent()) ?? '';
  expect(Number(/First detection\s*(\d+) ms/.exec(text)?.[1])).toBeGreaterThanOrEqual(450);
  expect(Number(/Per frame, typical\s*(\d+) ms/.exec(text)?.[1])).toBeLessThan(50);
});

test('skin check: a noise session takes 10 photos, lowering the phone between each, and sets each sign\'s band', async ({ page }) => {
  await fakeCamera(page, {});
  await page.goto('/#/markers/bioage/skin-check');
  await expect(page.getByTestId('skin-noise')).toContainText('not measured yet');
  await page.getByTestId('skin-repeat').click();
  const say = page.getByTestId('skin-say');
  const count = page.getByTestId('skin-repeat-count');
  await expect(count).toContainText('photo 1 of 10');
  const away = (on: boolean) => page.evaluate((v) => { (window as unknown as { __miFaceAway?: boolean }).__miFaceAway = v; }, on);
  for (let i = 1; i <= 10; i++) {
    if (i < 10) {
      await expect(count).toContainText(`photo ${i + 1} of 10`, { timeout: 10_000 });
      // Until the phone is lowered, no new photo.
      await expect(say).toHaveText('Got it. Lower the phone, then aim again');
      await page.waitForTimeout(300);
      await expect(count).toContainText(`photo ${i + 1} of 10`);
      await away(true);
      await expect(say).toHaveText('Show your whole face inside the oval');
      await away(false);
      if (i === 5) { await shot(page, 'noise-live'); await expect(page.getByTestId('skin-cancel')).toHaveText('Stop and keep 5 photos'); }
    }
  }
  const noise = page.getByTestId('skin-noise');
  await expect(noise.locator('tbody tr')).toHaveCount(4, { timeout: 15_000 });
  await expect(noise).toContainText('10 photos');
  // The made-up camera gives the same frame every time, so nothing moves between photos: texture is followed.
  await expect(page.getByTestId('noise-texture')).toContainText('Yes');
  await expect(page.getByTestId('noise-texture')).toContainText('±0.00');
  await expect(page.getByTestId('skin-repeat')).toHaveText('Measure again');
  await shot(page, 'noise-card');
  await axe(page);
  // A session keeps numbers only, no photos.
  await page.goto('/#/today/data');
  await expect(page.getByTestId('table-counts')).toContainText('Skin noise sessions');
  await expect(page.getByTestId('backup-photos')).toHaveCount(0);
});

test('skin check: a noise session stopped before 5 photos is not kept', async ({ page }) => {
  await fakeCamera(page, {});
  await page.goto('/#/markers/bioage/skin-check');
  await page.getByTestId('skin-repeat').click();
  await expect(page.getByTestId('skin-repeat-count')).toContainText('photo 2 of 10', { timeout: 10_000 });
  await expect(page.getByTestId('skin-cancel')).toHaveText('Stop');
  await page.getByTestId('skin-cancel').click();
  await expect(page.getByTestId('skin-noise')).toContainText('not measured yet');
});
