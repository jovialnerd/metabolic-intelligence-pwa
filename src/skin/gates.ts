/**
 * Skin check, Phase 1: the quality gates a selfie must pass before it is kept, and the alignment that cuts
 * the same face crop every week. Pure functions over landmarks and pixels, so they test without a camera.
 * Design: the "Skin Age for Bio-age: feasibility and strategy" doc (12 Dec 2026), requirements F1–F3.
 * Thresholds marked (pick) are starting settings, to tune on your own captures in the spike.
 */

/** One MediaPipe face landmark, normalised to the frame (0–1). */
export interface Landmark { x: number; y: number; z?: number }

/** What a face detector returns for one frame. */
export interface FaceResult {
  landmarks: Landmark[];
  /** Blendshape scores by name, 0–1 (MediaPipe's 52 expression coefficients). */
  blendshapes?: Record<string, number>;
  /** 4×4 facial transformation matrix, 16 numbers (MediaPipe gives it column-major). */
  matrix?: number[];
}

/** A frame's pixels, RGBA, as a canvas ImageData holds them. */
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }

/** MediaPipe Face Mesh indices used here (478-point topology with irises). */
export const LM = {
  eyeOuterR: 33, eyeOuterL: 263, irisR: 468, irisL: 473, nose: 1, cheekR: 50, cheekL: 280,
  faceR: 234, faceL: 454, forehead: 10, chin: 152
} as const;

export const GATE = {
  /** Eye outer-corner distance as a share of the frame's width: the face fills the oval (pick). */
  eyeSpan: [0.28, 0.42] as [number, number],
  /** Head turn and tilt, degrees either way (the PDF's ±10°). */
  maxYaw: 10,
  maxPitch: 10,
  /** Neutral face: blendshape scores at or under these (pick). */
  smile: 0.35,
  jawOpen: 0.15,
  blink: 0.5,
  /** Left and right cheek brightness within 15% of each other (the PDF's 0.85–1.15). */
  cheekRatio: [0.85, 1.15] as [number, number],
  /** Mean face brightness, 0–1: not too dark, not blown out (pick). */
  brightness: [0.3, 0.85] as [number, number],
  /** Variance of the Laplacian on the face, 0–255 grey levels (pick; the spike shows the value). */
  sharpness: 40,
  /** All gates must hold this many frames in a row before the shutter fires (pick). */
  holdFrames: 12
};

export type GateId = 'face' | 'distance' | 'pose' | 'expression' | 'light' | 'sharpness';
export interface GateResult { id: GateId; ok: boolean; say: string; value?: number }

const deg = (r: number) => (r * 180) / Math.PI;
const dist = (a: Landmark, b: Landmark, w = 1, h = 1) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);

/** Yaw, pitch and roll in degrees from a 4×4 transformation matrix; the gates use only their size. */
export function poseOf(m: number[]): { yaw: number; pitch: number; roll: number } {
  // Column-major: R[i][j] = m[j * 4 + i]. For R = Ry(yaw)·Rx(pitch)·Rz(roll): R02 = sin(yaw)cos(pitch), R22 = cos(yaw)cos(pitch), R12 = −sin(pitch).
  const r = (i: number, j: number) => m[j * 4 + i]!;
  const sx = Math.hypot(r(0, 0), r(1, 0), r(2, 0)) || 1; // undo any scale in the matrix
  const yaw = deg(Math.atan2(r(0, 2), r(2, 2)));
  const pitch = deg(Math.asin(Math.max(-1, Math.min(1, -r(1, 2) / sx))));
  const roll = deg(Math.atan2(r(1, 0), r(1, 1)));
  return { yaw, pitch, roll };
}

/** Mean luminance (0–1) of a square patch centred on a point, in a frame's pixels. */
export function patchLuma(px: Pixels, cx: number, cy: number, half: number): number {
  const x0 = Math.max(0, Math.round(cx - half)), x1 = Math.min(px.width - 1, Math.round(cx + half));
  const y0 = Math.max(0, Math.round(cy - half)), y1 = Math.min(px.height - 1, Math.round(cy + half));
  let sum = 0, n = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * px.width + x) * 4;
      sum += 0.2126 * px.data[i]! + 0.7152 * px.data[i + 1]! + 0.0722 * px.data[i + 2]!;
      n++;
    }
  }
  return n ? sum / n / 255 : 0;
}

/** Variance of the 4-neighbour Laplacian of the grey image inside a box: higher is sharper. */
export function laplacianVariance(px: Pixels, box: { x: number; y: number; w: number; h: number }): number {
  const x0 = Math.max(1, Math.round(box.x)), x1 = Math.min(px.width - 2, Math.round(box.x + box.w));
  const y0 = Math.max(1, Math.round(box.y)), y1 = Math.min(px.height - 2, Math.round(box.y + box.h));
  const g = (x: number, y: number) => {
    const i = (y * px.width + x) * 4;
    return 0.2126 * px.data[i]! + 0.7152 * px.data[i + 1]! + 0.0722 * px.data[i + 2]!;
  };
  let sum = 0, sum2 = 0, n = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const v = g(x - 1, y) + g(x + 1, y) + g(x, y - 1) + g(x, y + 1) - 4 * g(x, y);
      sum += v;
      sum2 += v * v;
      n++;
    }
  }
  if (n < 2) return 0;
  const mean = sum / n;
  return sum2 / n - mean * mean;
}

/** The face's bounding box in pixels, from the forehead, chin and both sides. */
export function faceBox(lm: Landmark[], w: number, h: number): { x: number; y: number; w: number; h: number } {
  const xs = [LM.faceR, LM.faceL].map((i) => lm[i]!.x * w);
  const ys = [LM.forehead, LM.chin].map((i) => lm[i]!.y * h);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Every gate for one frame. `px` is the frame the landmarks came from. Words say what to do, not only a colour. */
export function gates(face: FaceResult | null, px: Pixels): GateResult[] {
  if (!face || face.landmarks.length < 478) return [{ id: 'face', ok: false, say: 'Show your whole face inside the oval' }];
  const lm = face.landmarks;
  const out: GateResult[] = [{ id: 'face', ok: true, say: 'Face found' }];

  const span = dist(lm[LM.eyeOuterR]!, lm[LM.eyeOuterL]!);
  out.push(span < GATE.eyeSpan[0] ? { id: 'distance', ok: false, say: 'Move closer', value: span }
    : span > GATE.eyeSpan[1] ? { id: 'distance', ok: false, say: 'Move back a little', value: span }
    : { id: 'distance', ok: true, say: 'Distance right', value: span });

  if (face.matrix && face.matrix.length === 16) {
    const p = poseOf(face.matrix);
    const turn = Math.max(Math.abs(p.yaw), Math.abs(p.pitch));
    out.push(Math.abs(p.yaw) > GATE.maxYaw ? { id: 'pose', ok: false, say: 'Face the camera straight on', value: turn }
      : Math.abs(p.pitch) > GATE.maxPitch ? { id: 'pose', ok: false, say: 'Hold your chin level', value: turn }
      : { id: 'pose', ok: true, say: 'Facing straight on', value: turn });
  } else out.push({ id: 'pose', ok: false, say: 'Hold still a moment' });

  const b = face.blendshapes ?? {};
  const s = (k: string) => b[k] ?? 0;
  const smile = Math.max(s('mouthSmileLeft'), s('mouthSmileRight'));
  out.push(smile > GATE.smile ? { id: 'expression', ok: false, say: 'Relax your face, no smile' }
    : s('jawOpen') > GATE.jawOpen ? { id: 'expression', ok: false, say: 'Close your mouth gently' }
    : Math.max(s('eyeBlinkLeft'), s('eyeBlinkRight')) > GATE.blink ? { id: 'expression', ok: false, say: 'Eyes open, look at the lens' }
    : { id: 'expression', ok: true, say: 'Neutral face' });

  const fb = faceBox(lm, px.width, px.height);
  const half = Math.max(2, fb.w * 0.07);
  const l = patchLuma(px, lm[LM.cheekL]!.x * px.width, lm[LM.cheekL]!.y * px.height, half);
  const r = patchLuma(px, lm[LM.cheekR]!.x * px.width, lm[LM.cheekR]!.y * px.height, half);
  const ratio = r > 0 ? l / r : 0;
  const mean = (l + r) / 2;
  out.push(mean < GATE.brightness[0] ? { id: 'light', ok: false, say: 'More light on your face', value: ratio }
    : mean > GATE.brightness[1] ? { id: 'light', ok: false, say: 'Too bright: step out of direct light', value: ratio }
    : ratio < GATE.cheekRatio[0] || ratio > GATE.cheekRatio[1] ? { id: 'light', ok: false, say: 'Light uneven: face the light square on', value: ratio }
    : { id: 'light', ok: true, say: 'Light even', value: ratio });

  const sharp = laplacianVariance(px, { x: fb.x + fb.w * 0.2, y: fb.y + fb.h * 0.25, w: fb.w * 0.6, h: fb.h * 0.5 });
  out.push(sharp < GATE.sharpness ? { id: 'sharpness', ok: false, say: 'Hold the phone still', value: sharp } : { id: 'sharpness', ok: true, say: 'Sharp', value: sharp });
  return out;
}

export const allPass = (g: GateResult[]) => g.length > 1 && g.every((x) => x.ok);

/** The crop every check is cut to: the iris centres land on these points of a square of this size. */
export const CROP = { size: 512, eyeY: 0.4, eyeR: 0.32, eyeL: 0.68 };

/**
 * A similarity transform (scale, rotation, shift) taking frame pixels to the crop, as canvas setTransform's
 * a, b, c, d, e, f: the subject's right iris goes to (eyeR, eyeY) and the left to (eyeL, eyeY).
 */
export function alignTransform(lm: Landmark[], w: number, h: number): [number, number, number, number, number, number] {
  const S = CROP.size;
  const p1 = { x: lm[LM.irisR]!.x * w, y: lm[LM.irisR]!.y * h };
  const p2 = { x: lm[LM.irisL]!.x * w, y: lm[LM.irisL]!.y * h };
  const q1 = { x: CROP.eyeR * S, y: CROP.eyeY * S };
  const q2 = { x: CROP.eyeL * S, y: CROP.eyeY * S };
  const dpx = p2.x - p1.x, dpy = p2.y - p1.y;
  const dqx = q2.x - q1.x, dqy = q2.y - q1.y;
  const den = dpx * dpx + dpy * dpy || 1;
  // [a −b; b a] maps dp to dq.
  const a = (dqx * dpx + dqy * dpy) / den;
  const b = (dqy * dpx - dqx * dpy) / den;
  const e = q1.x - (a * p1.x - b * p1.y);
  const f = q1.y - (b * p1.x + a * p1.y);
  return [a, b, -b, a, e, f];
}

/** Where a frame point lands in the crop under a transform from alignTransform. */
export const applyT = (t: number[], x: number, y: number) => ({ x: t[0]! * x + t[2]! * y + t[4]!, y: t[1]! * x + t[3]! * y + t[5]! });

/** The baseline is the first 3 accepted checks; later checks are compared with it (F3). */
export const BASELINE_CHECKS = 3;
export function baselineState(n: number): { done: boolean; have: number; need: number } {
  return { done: n >= BASELINE_CHECKS, have: Math.min(n, BASELINE_CHECKS), need: BASELINE_CHECKS };
}

/** Median of a list of numbers (NaN when empty); the middle two averaged for an even count. */
export function median(xs: readonly number[]): number {
  if (!xs.length) return NaN;
  const a = [...xs].sort((p, q) => p - q), m = a.length >> 1;
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
}
