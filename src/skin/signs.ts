import type { Pixels } from './gates';

/**
 * Skin, Phase 2: four sign measures read from the aligned 512 × 512 face crop (eyes at x 0.32 and 0.68, y 0.40).
 * Plain TypeScript on the pixel buffer: deterministic, no library, nothing leaves the phone. The regions are fixed
 * on the aligned crop, so the same patch of skin is read each week. Bump SIGN_RULES whenever a region, scale or
 * threshold changes: values under different rules are not compared.
 */
export const SIGN_RULES = 'signs-1';

type Rect = readonly [x0: number, y0: number, x1: number, y1: number];
/** Regions as fractions of the crop. R and L are the subject's right and left (image left and right). */
export const REGIONS = {
  forehead: [0.32, 0.12, 0.68, 0.26],
  brows: [0.45, 0.27, 0.55, 0.37],
  eyeR: [0.12, 0.36, 0.22, 0.48],
  eyeL: [0.78, 0.36, 0.88, 0.48],
  cheekR: [0.18, 0.52, 0.36, 0.68],
  cheekL: [0.64, 0.52, 0.82, 0.68]
} as const satisfies Record<string, Rect>;
export type RegionId = keyof typeof REGIONS;

/** Scales and thresholds (pixels of the 512 crop, CIE L* and a* units). My picks; versioned by SIGN_RULES. */
export const SIGN = {
  lineSigma: 1.5,
  textureFine: 1,
  textureCoarse: 6,
  spotBackground: 12,
  spotContrast: 5,
  spotMinArea: 8,
  spreadSigma: 4
};

export interface Signs {
  rules: string;
  /** Fine lines: mean line strength (scale-normalised valley depth, L*) over forehead, between the brows, eye corners. */
  lines: number;
  /** Texture: cheek roughness, the standard deviation of L* between fine and coarse scales. */
  texture: number;
  /** Spots: dark-spot area as % of the cheeks and forehead. */
  spots: number;
  /** Redness: mean a* of the cheeks minus the forehead's, so a colour cast on the whole photo cancels. */
  redness: number;
  detail: { spotCount: number; spread: number; linesForehead: number; linesBrows: number; linesEyes: number; aCheeks: number; aForehead: number };
}

// ---------- colour ----------

const LIN = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
const fLab = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);

/** sRGB (0–255) to CIE L*a*b* (D65). */
export function srgbToLab(r: number, g: number, b: number): [number, number, number] {
  const R = LIN[r]!, G = LIN[g]!, B = LIN[b]!;
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const fx = fLab(x), fy = fLab(y), fz = fLab(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIE L*a*b* (D65) to sRGB 0–255, clamped, rounded unless `round` is false. Used to draw test skin of known colour. */
export function labToSrgb(L: number, a: number, b: number, round = true): [number, number, number] {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (f: number) => (f ** 3 > 216 / 24389 ? f ** 3 : (116 * f - 16) / (24389 / 27));
  const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
  const lin = [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z
  ];
  return lin.map((c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
    const out = Math.max(0, Math.min(255, v * 255));
    return round ? Math.round(out) : out;
  }) as [number, number, number];
}

// ---------- region buffers ----------

/** A region's channel with a margin around it, coordinates clamped to the image. */
interface Buf { v: Float64Array; w: number; h: number; pad: number; rw: number; rh: number }

function rectPx(px: Pixels, r: Rect) {
  const x0 = Math.round(r[0] * px.width), y0 = Math.round(r[1] * px.height);
  return { x0, y0, w: Math.round(r[2] * px.width) - x0, h: Math.round(r[3] * px.height) - y0 };
}

function channel(px: Pixels, r: Rect, which: 0 | 1, pad: number): Buf {
  const { x0, y0, w: rw, h: rh } = rectPx(px, r);
  const w = rw + 2 * pad, h = rh + 2 * pad;
  const v = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(px.height - 1, Math.max(0, y0 - pad + y));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(px.width - 1, Math.max(0, x0 - pad + x));
      const i = (sy * px.width + sx) * 4;
      v[y * w + x] = srgbToLab(px.data[i]!, px.data[i + 1]!, px.data[i + 2]!)[which];
    }
  }
  return { v, w, h, pad, rw, rh };
}

function gaussian(b: Buf, sigma: number): Float64Array {
  const rad = Math.ceil(3 * sigma), k = new Float64Array(2 * rad + 1);
  let s = 0;
  for (let i = -rad; i <= rad; i++) s += k[i + rad] = Math.exp(-(i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i]! /= s;
  const { w, h } = b, tmp = new Float64Array(w * h), out = new Float64Array(w * h);
  const cl = (n: number, m: number) => (n < 0 ? 0 : n >= m ? m - 1 : n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -rad; i <= rad; i++) a += k[i + rad]! * b.v[y * w + cl(x + i, w)]!;
    tmp[y * w + x] = a;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -rad; i <= rad; i++) a += k[i + rad]! * tmp[cl(y + i, h) * w + x]!;
    out[y * w + x] = a;
  }
  return out;
}

/** Visit the region's own pixels (inside the margin). */
function eachInner(b: Buf, f: (i: number) => void) {
  for (let y = b.pad; y < b.pad + b.rh; y++) for (let x = b.pad; x < b.pad + b.rw; x++) f(y * b.w + x);
}
function meanOf(b: Buf, v: Float64Array) {
  let s = 0;
  eachInner(b, (i) => { s += v[i]!; });
  return s / (b.rw * b.rh);
}
function sdOf(b: Buf, v: Float64Array) {
  const m = meanOf(b, v);
  let s = 0;
  eachInner(b, (i) => { s += (v[i]! - m) ** 2; });
  return Math.sqrt(s / (b.rw * b.rh));
}

// ---------- the four signs ----------

/** Line strength: dark, elongated valleys. Hessian at lineSigma, λmax − |λmin| kept when positive, scale-normalised. */
export function lineStrength(px: Pixels, r: Rect): number {
  const s = SIGN.lineSigma, pad = Math.ceil(3 * s) + 2;
  const b = channel(px, r, 0, pad), g = gaussian(b, s), w = b.w;
  let sum = 0;
  eachInner(b, (i) => {
    const xx = g[i + 1]! - 2 * g[i]! + g[i - 1]!;
    const yy = g[i + w]! - 2 * g[i]! + g[i - w]!;
    const xy = (g[i + w + 1]! - g[i + w - 1]! - g[i - w + 1]! + g[i - w - 1]!) / 4;
    const m = (xx + yy) / 2, d = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
    const hi = m + d, lo = m - d;
    const v = hi - Math.abs(lo);
    if (v > 0) sum += v * s * s;
  });
  return sum / (b.rw * b.rh);
}

/** Roughness: SD of L* in the band between textureFine and textureCoarse. */
export function roughness(px: Pixels, r: Rect): number {
  const pad = Math.ceil(3 * SIGN.textureCoarse) + 1;
  const b = channel(px, r, 0, pad);
  const fine = gaussian(b, SIGN.textureFine), coarse = gaussian(b, SIGN.textureCoarse);
  const band = new Float64Array(fine.length);
  for (let i = 0; i < band.length; i++) band[i] = fine[i]! - coarse[i]!;
  return sdOf(b, band);
}

/** Dark spots: pixels spotContrast L* below the local background, in 4-connected groups of spotMinArea or more. */
export function spotsIn(px: Pixels, r: Rect): { count: number; area: number; pixels: number; spread: number } {
  const pad = Math.ceil(3 * SIGN.spotBackground) + 1;
  const b = channel(px, r, 0, pad);
  const bg = gaussian(b, SIGN.spotBackground);
  const { rw, rh } = b, mask = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const i = (y + pad) * b.w + x + pad;
    if (bg[i]! - b.v[i]! > SIGN.spotContrast) mask[y * rw + x] = 1;
  }
  let count = 0, area = 0;
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue;
    let n = 0;
    mask[start] = 2;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!, x = p % rw, y = (p - x) / rw;
      n++;
      for (const q of [x > 0 ? p - 1 : -1, x < rw - 1 ? p + 1 : -1, y > 0 ? p - rw : -1, y < rh - 1 ? p + rw : -1]) {
        if (q >= 0 && mask[q] === 1) { mask[q] = 2; stack.push(q); }
      }
    }
    if (n >= SIGN.spotMinArea) { count++; area += n; }
  }
  return { count, area, pixels: rw * rh, spread: sdOf(b, gaussian(b, SIGN.spreadSigma)) };
}

export function meanA(px: Pixels, r: Rect): number {
  const b = channel(px, r, 1, 0);
  return meanOf(b, b.v);
}

const areaOf = (px: Pixels, r: Rect) => { const p = rectPx(px, r); return p.w * p.h; };

/** All four signs of one aligned crop. */
export function signsOf(px: Pixels): Signs {
  const R = REGIONS;
  const lf = lineStrength(px, R.forehead), lb = lineStrength(px, R.brows);
  const le = (lineStrength(px, R.eyeR) * areaOf(px, R.eyeR) + lineStrength(px, R.eyeL) * areaOf(px, R.eyeL)) / (areaOf(px, R.eyeR) + areaOf(px, R.eyeL));
  const wf = areaOf(px, R.forehead), wb = areaOf(px, R.brows), we = areaOf(px, R.eyeR) + areaOf(px, R.eyeL);
  const lines = (lf * wf + lb * wb + le * we) / (wf + wb + we);

  const texture = (roughness(px, R.cheekR) + roughness(px, R.cheekL)) / 2;

  const sp = [spotsIn(px, R.cheekR), spotsIn(px, R.cheekL), spotsIn(px, R.forehead)];
  const pix = sp.reduce((s, x) => s + x.pixels, 0);
  const spots = (100 * sp.reduce((s, x) => s + x.area, 0)) / pix;
  const spread = sp.reduce((s, x) => s + x.spread * x.pixels, 0) / pix;

  const aCheeks = (meanA(px, R.cheekR) + meanA(px, R.cheekL)) / 2, aForehead = meanA(px, R.forehead);
  return {
    rules: SIGN_RULES, lines, texture, spots, redness: aCheeks - aForehead,
    detail: { spotCount: sp.reduce((s, x) => s + x.count, 0), spread, linesForehead: lf, linesBrows: lb, linesEyes: le, aCheeks, aForehead }
  };
}

// ---------- noise (repeat-capture mode) ----------

export const SIGN_KEYS = ['lines', 'texture', 'spots', 'redness'] as const;
export type SignKey = (typeof SIGN_KEYS)[number];
export const SIGN_LABEL: Record<SignKey, string> = { lines: 'Fine lines', texture: 'Texture', spots: 'Spots', redness: 'Redness' };
/** How each sign's value and its smallest change are written, on every screen. */
export const SIGN_FMT: Record<SignKey, (v: number) => string> = {
  lines: (v) => v.toFixed(2),
  texture: (v) => v.toFixed(2),
  spots: (v) => `${v.toFixed(2)}%`,
  redness: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`
};
export const SIGN_STEP: Record<SignKey, (v: number) => string> = {
  lines: (v) => `±${v.toFixed(2)}`, texture: (v) => `±${v.toFixed(2)}`, spots: (v) => `±${v.toFixed(2)}%`, redness: (v) => `±${v.toFixed(1)} a*`
};

/**
 * The smallest change a card may report is twice the noise (sample SD of a repeat session). A sign is kept only
 * if that step is small against the sign itself: at most 20% of its mean, or, for redness (a difference near 0),
 * at most 2 a* units, about one just-noticeable colour difference. My picks, set before any real session.
 */
export const NOISE = { minCaptures: 5, sessionCaptures: 10, maxStepShare: 0.2, maxRednessStep: 2 };

export interface Band { mean: number; sd: number; step: number; n: number; keep: boolean; why: string }

export function noiseBand(key: SignKey, values: readonly number[]): Band {
  const n = values.length;
  const mean = n ? values.reduce((s, v) => s + v, 0) / n : NaN;
  const sd = n > 1 ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : NaN;
  const step = 2 * sd;
  if (n < NOISE.minCaptures) return { mean, sd, step, n, keep: false, why: `needs ${NOISE.minCaptures} captures or more` };
  if (key === 'redness') {
    return step <= NOISE.maxRednessStep
      ? { mean, sd, step, n, keep: true, why: step < 0.1 ? 'a change of under 0.1 a* can be seen' : `a change of ${step.toFixed(1)} a* or more can be seen` }
      : { mean, sd, step, n, keep: false, why: `too noisy: ${step.toFixed(1)} a* between repeat photos` };
  }
  if (!(mean > 0)) return { mean, sd, step, n, keep: false, why: 'too little of it to follow' };
  const share = step / mean;
  return share <= NOISE.maxStepShare
    ? { mean, sd, step, n, keep: true, why: share < 0.01 ? 'a change of under 1% can be seen' : `a change of ${Math.round(share * 100)}% or more can be seen` }
    : { mean, sd, step, n, keep: false, why: `too noisy: repeat photos differ by ${Math.round(share * 100)}%` };
}
