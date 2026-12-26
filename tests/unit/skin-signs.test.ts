import { describe, expect, it } from 'vitest';
import type { Pixels } from '../../src/skin/gates';
import { labToSrgb, NOISE, noiseBand, REGIONS, SIGN_RULES, signsOf, srgbToLab } from '../../src/skin/signs';

// Synthetic 512 × 512 "skin" only: uniform colour plus drawn lines, noise, spots or tint of known amount.
// No real face photo is used. The pass mark (strategy doc, Testing): each index moves the right way, and in
// proportion to the drawn amount within 5%.

const S = 512;
const SKIN: [number, number, number] = [65, 12, 16];
type Rect = readonly [number, number, number, number];
const px = (r: Rect) => r.map((v) => Math.round(v * S)) as unknown as [number, number, number, number];

function skin(): Pixels {
  const data = new Uint8ClampedArray(S * S * 4);
  const [r, g, b] = labToSrgb(...SKIN);
  for (let i = 0; i < S * S; i++) { data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = 255; }
  return { data, width: S, height: S };
}
function set(p: Pixels, x: number, y: number, rgb: readonly number[]) {
  const i = (y * S + x) * 4;
  p.data[i] = rgb[0]!; p.data[i + 1] = rgb[1]!; p.data[i + 2] = rgb[2]!;
}
function rng(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/** k horizontal lines, 2 px wide, `dL` darker, evenly spaced across a region and running 20 px past its sides. */
function lines(p: Pixels, r: Rect, k: number, dL = 8) {
  const [x0, y0, x1, y1] = px(r), dark = labToSrgb(SKIN[0] - dL, SKIN[1], SKIN[2]);
  for (let j = 1; j <= k; j++) {
    const y = Math.round(y0 + (j * (y1 - y0)) / (k + 1));
    for (let x = x0 - 20; x < x1 + 20; x++) { set(p, x, y, dark); set(p, x, y + 1, dark); }
  }
}
/** k dark discs of radius 6 inside a region; returns the pixels drawn. */
function spots(p: Pixels, r: Rect, k: number, dL = 10) {
  const [x0, y0, x1, y1] = px(r), dark = labToSrgb(SKIN[0] - dL, SKIN[1], SKIN[2]);
  const cols = Math.min(k, 4), rows = Math.ceil(k / cols);
  let n = 0;
  for (let j = 0; j < k; j++) {
    const cx = Math.round(x0 + (((j % cols) + 1) * (x1 - x0)) / (cols + 1)), cy = Math.round(y0 + ((Math.floor(j / cols) + 1) * (y1 - y0)) / (rows + 1));
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 36) { set(p, cx + x, cy + y, dark); n++; }
  }
  return n;
}
/** Grey noise of amplitude a (sRGB levels) over a region, the same random stream for every a. */
function noise(p: Pixels, r: Rect, a: number) {
  const [x0, y0, x1, y1] = px(r), u = rng(11), base = labToSrgb(...SKIN);
  for (let y = y0 - 25; y < y1 + 25; y++) for (let x = x0 - 25; x < x1 + 25; x++) {
    const d = Math.round((u() * 2 - 1) * a);
    set(p, x, y, base.map((c) => c + d));
  }
}
/** A region tinted to a* + da, dithered so its mean colour is exact. */
function tint(p: Pixels, r: Rect, da: number) {
  const [x0, y0, x1, y1] = px(r), u = rng(5), c = labToSrgb(SKIN[0], SKIN[1] + da, SKIN[2], false);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(p, x, y, c.map((v) => Math.round(v + u() - 0.5)));
}
const near = (got: number, want: number) => expect(Math.abs(got / want - 1)).toBeLessThan(0.05);

describe('skin signs on synthetic skin', () => {
  it('plain skin reads no lines, texture, spots or redness', () => {
    const s = signsOf(skin());
    expect(s.rules).toBe(SIGN_RULES);
    expect(s.lines).toBe(0);
    expect(s.texture).toBe(0);
    expect(s.spots).toBe(0);
    expect(s.redness).toBeCloseTo(0, 9);
  });

  it('fine lines rise in proportion to the number of lines drawn', () => {
    const at = (k: number) => { const p = skin(); lines(p, REGIONS.forehead, k); return signsOf(p); };
    const [two, four, six] = [at(2), at(4), at(6)];
    expect(two.lines).toBeGreaterThan(0);
    near(four.lines / two.lines, 2);
    near(six.lines / two.lines, 3);
    expect(two.detail.linesForehead).toBeGreaterThan(0);
    expect(two.detail.linesEyes).toBe(0);
  });

  it('fine lines rise in proportion to how deep the lines are', () => {
    const at = (dL: number) => { const p = skin(); lines(p, REGIONS.eyeR, 3, dL); lines(p, REGIONS.eyeL, 3, dL); return signsOf(p).lines; };
    near(at(12) / at(6), 2);
  });

  it('texture rises in proportion to the roughness drawn on the cheeks', () => {
    const at = (a: number) => { const p = skin(); noise(p, REGIONS.cheekR, a); noise(p, REGIONS.cheekL, a); return signsOf(p).texture; };
    const [t6, t12, t18] = [at(6), at(12), at(18)];
    expect(t6).toBeGreaterThan(0);
    near(t12 / t6, 2);
    near(t18 / t6, 3);
  });

  it('spots: the count is exact and the area within 5% of what was drawn', () => {
    const p = skin();
    const drawn = spots(p, REGIONS.cheekR, 4) + spots(p, REGIONS.cheekL, 3) + spots(p, REGIONS.forehead, 5);
    const s = signsOf(p);
    expect(s.detail.spotCount).toBe(12);
    const pixels = [REGIONS.cheekR, REGIONS.cheekL, REGIONS.forehead].reduce((a, r) => { const [x0, y0, x1, y1] = px(r); return a + (x1 - x0) * (y1 - y0); }, 0);
    near(s.spots, (100 * drawn) / pixels);
  });

  it('redness follows the a* added to the cheeks, within 5%', () => {
    for (const da of [4, 8]) {
      const p = skin();
      tint(p, REGIONS.forehead, 0); // dithered too, so both colours are exact
      tint(p, REGIONS.cheekR, da);
      tint(p, REGIONS.cheekL, da);
      near(signsOf(p).redness, da);
    }
  });

  it('a colour cast over the whole photo leaves redness unchanged', () => {
    const p = skin();
    tint(p, REGIONS.cheekR, 6);
    tint(p, REGIONS.cheekL, 6);
    const before = signsOf(p).redness;
    for (let i = 0; i < S * S; i++) p.data[i * 4] = Math.min(255, p.data[i * 4]! + 6); // a warmer white balance
    expect(Math.abs(signsOf(p).redness - before)).toBeLessThan(0.5);
  });

  it('is deterministic: the same pixels give identical numbers', () => {
    const p = skin();
    lines(p, REGIONS.forehead, 3);
    noise(p, REGIONS.cheekL, 8);
    spots(p, REGIONS.cheekR, 2);
    expect(signsOf(p)).toEqual(signsOf(p));
  });

  it('colour conversion round-trips', () => {
    const [L, a, b] = srgbToLab(...labToSrgb(62, 14, 18));
    expect(L).toBeCloseTo(62, 0);
    expect(a).toBeCloseTo(14, 0);
    expect(b).toBeCloseTo(18, 0);
  });
});

describe('noise band from a repeat session', () => {
  it('keeps a sign whose repeat photos agree, drops a noisy one, and says why', () => {
    const steady = noiseBand('texture', [10, 10.5, 9.5, 10, 10]);
    expect(steady.keep).toBe(true);
    expect(steady.step).toBeCloseTo(2 * Math.sqrt(0.125), 9);
    expect(steady.why).toBe('a change of 7% or more can be seen');
    const noisy = noiseBand('lines', [10, 14, 6, 12, 8]);
    expect(noisy.keep).toBe(false);
    expect(noisy.why).toBe('too noisy: repeat photos differ by 63%');
  });

  it('redness is judged in a* units; too few captures or too little of a sign is not kept', () => {
    expect(noiseBand('redness', [0.5, 0.7, 0.6, 0.4, 0.8]).keep).toBe(true);
    expect(noiseBand('redness', [0.5, 0.5, 0.5, 0.5, 0.5]).why).toBe('a change of under 0.1 a* can be seen');
    expect(noiseBand('texture', [3, 3, 3, 3, 3]).why).toBe('a change of under 1% can be seen');
    expect(noiseBand('redness', [-1, 2, 0, 3, -2]).keep).toBe(false);
    expect(noiseBand('spots', [0, 0, 0, 0, 0]).why).toBe('too little of it to follow');
    expect(noiseBand('texture', [10, 10, 10, 10])).toMatchObject({ keep: false, why: `needs ${NOISE.minCaptures} captures or more` });
  });
});
