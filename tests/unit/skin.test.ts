import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, personalDbName, type PersonalDB } from '../../src/data/db';
import { checkBackupFile, exportBackup, restoreBackup } from '../../src/data/backup';
import {
  allPass, alignTransform, applyT, baselineState, CROP, gates, laplacianVariance, LM, median, poseOf,
  type FaceResult, type Landmark, type Pixels
} from '../../src/skin/gates';
import { baselineOf, deleteCheck, latestSession, listChecks, photoOf, saveCheck, saveSession, setDrivers, setSigns } from '../../src/skin/store';
import { SIGN_RULES, type Signs } from '../../src/skin/signs';

// Synthetic faces only: 478 made-up landmarks and generated pixels. No real photo is used.

const rad = (d: number) => (d * Math.PI) / 180;
/** Column-major 4×4 for R = Ry(yaw)·Rx(pitch)·Rz(roll), times a scale, as MediaPipe returns it. */
function matrix(yaw = 0, pitch = 0, roll = 0, s = 1): number[] {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(rad(yaw)), Math.sin(rad(yaw)), Math.cos(rad(pitch)), Math.sin(rad(pitch)), Math.cos(rad(roll)), Math.sin(rad(roll))];
  const ryrx = [[cy, sy * sp, sy * cp], [0, cp, -sp], [-sy, cy * sp, cy * cp]];
  const rz = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
  const R = ryrx.map((row) => [0, 1, 2].map((j) => row.reduce((a, v, k) => a + v * rz[k]![j]!, 0) * s));
  const m = new Array(16).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[j * 4 + i] = R[i]![j]!;
  m[15] = 1;
  return m;
}

interface Opts { span?: number; yaw?: number; pitch?: number; matrix?: boolean; blend?: Record<string, number> }
function face(o: Opts = {}): FaceResult {
  const span = o.span ?? 0.34;
  const lm: Landmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  lm[LM.eyeOuterR] = { x: 0.5 - span / 2, y: 0.45 };
  lm[LM.eyeOuterL] = { x: 0.5 + span / 2, y: 0.45 };
  lm[LM.irisR] = { x: 0.5 - span * 0.36, y: 0.45 };
  lm[LM.irisL] = { x: 0.5 + span * 0.36, y: 0.45 };
  lm[LM.cheekR] = { x: 0.38, y: 0.6 };
  lm[LM.cheekL] = { x: 0.62, y: 0.6 };
  lm[LM.faceR] = { x: 0.28, y: 0.52 };
  lm[LM.faceL] = { x: 0.72, y: 0.52 };
  lm[LM.forehead] = { x: 0.5, y: 0.22 };
  lm[LM.chin] = { x: 0.5, y: 0.84 };
  return { landmarks: lm, blendshapes: o.blend ?? {}, ...(o.matrix === false ? {} : { matrix: matrix(o.yaw ?? 0, o.pitch ?? 0) }) };
}

/** A grey frame: `level` 0–255, ± `texture` in a checkerboard (skin-like detail), the left part darker by `leftDrop`. */
function frame({ w = 240, h = 320, level = 140, texture = 20, leftDrop = 0 } = {}): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = level + ((x + y) % 2 ? texture : -texture) - (x < w / 2 ? leftDrop : 0);
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

const gate = (f: FaceResult | null, px: Pixels, id: string) => gates(f, px).find((g) => g.id === id)!;

describe('skin gates', () => {
  it('passes a centred, straight, neutral, evenly lit, sharp face', () => {
    const g = gates(face(), frame());
    expect(g.map((x) => x.id)).toEqual(['face', 'distance', 'pose', 'expression', 'light', 'sharpness']);
    expect(g.filter((x) => !x.ok)).toEqual([]);
    expect(allPass(g)).toBe(true);
  });

  it('with no face says so, and nothing passes', () => {
    const g = gates(null, frame());
    expect(g).toEqual([{ id: 'face', ok: false, say: 'Show your whole face inside the oval' }]);
    expect(allPass(g)).toBe(false);
    expect(allPass([{ id: 'face', ok: true, say: '' }])).toBe(false);
  });

  it('distance: too far, too near, right', () => {
    expect(gate(face({ span: 0.2 }), frame(), 'distance')).toMatchObject({ ok: false, say: 'Move closer' });
    expect(gate(face({ span: 0.5 }), frame(), 'distance')).toMatchObject({ ok: false, say: 'Move back a little' });
    expect(gate(face({ span: 0.3 }), frame(), 'distance').ok).toBe(true);
  });

  it('pose: turned or tilted past 10° fails, within passes, no matrix waits', () => {
    expect(gate(face({ yaw: 15 }), frame(), 'pose')).toMatchObject({ ok: false, say: 'Face the camera straight on' });
    expect(gate(face({ yaw: -12 }), frame(), 'pose').ok).toBe(false);
    expect(gate(face({ pitch: 12 }), frame(), 'pose')).toMatchObject({ ok: false, say: 'Hold your chin level' });
    expect(gate(face({ yaw: 8, pitch: -8 }), frame(), 'pose').ok).toBe(true);
    expect(gate(face({ matrix: false }), frame(), 'pose')).toMatchObject({ ok: false, say: 'Hold still a moment' });
  });

  it('poseOf recovers yaw, pitch and roll from a scaled column-major matrix', () => {
    const p = poseOf(matrix(7, -4, 3, 2.5));
    expect(p.yaw).toBeCloseTo(7, 9);
    expect(p.pitch).toBeCloseTo(-4, 9);
    expect(p.roll).toBeCloseTo(3, 9);
  });

  it('expression: smile, open mouth and closed eyes each fail with their own words', () => {
    expect(gate(face({ blend: { mouthSmileLeft: 0.5 } }), frame(), 'expression').say).toBe('Relax your face, no smile');
    expect(gate(face({ blend: { jawOpen: 0.3 } }), frame(), 'expression').say).toBe('Close your mouth gently');
    expect(gate(face({ blend: { eyeBlinkRight: 0.8 } }), frame(), 'expression').say).toBe('Eyes open, look at the lens');
    expect(gate(face({ blend: { mouthSmileLeft: 0.2, jawOpen: 0.1, eyeBlinkLeft: 0.3 } }), frame(), 'expression').ok).toBe(true);
  });

  it('light: uneven, too dark and too bright fail; the cheek ratio is kept', () => {
    const uneven = gate(face(), frame({ leftDrop: 40 }), 'light');
    expect(uneven).toMatchObject({ ok: false, say: 'Light uneven: face the light square on' });
    expect(uneven.value!).toBeGreaterThan(1.15); // the subject's right cheek sits on the image's darker left
    expect(gate(face(), frame({ level: 50 }), 'light').say).toBe('More light on your face');
    expect(gate(face(), frame({ level: 235 }), 'light').say).toBe('Too bright: step out of direct light');
    expect(gate(face(), frame({ leftDrop: 10 }), 'light').ok).toBe(true);
  });

  it('sharpness: a featureless (blurred) face fails, texture passes', () => {
    expect(gate(face(), frame({ texture: 0 }), 'sharpness')).toMatchObject({ ok: false, say: 'Hold the phone still', value: 0 });
    expect(gate(face(), frame({ texture: 3 }), 'sharpness').ok).toBe(true);
  });

  it('laplacianVariance of a ±a checkerboard is 64·a²', () => {
    const px = frame({ texture: 20 });
    expect(laplacianVariance(px, { x: 10, y: 10, w: 50, h: 50 })).toBeCloseTo(64 * 400, 1);
    expect(laplacianVariance(frame({ texture: 0 }), { x: 10, y: 10, w: 50, h: 50 })).toBe(0);
  });
});

describe('skin crop alignment', () => {
  const S = CROP.size;
  it('puts the irises on the same crop points whatever the face size and tilt', () => {
    for (const [cx, cy, d, tilt] of [[0.5, 0.45, 0.25, 0], [0.42, 0.5, 0.18, 9], [0.55, 0.4, 0.3, -6]] as const) {
      const lm: Landmark[] = Array.from({ length: 478 }, () => ({ x: 0, y: 0 }));
      const w = 720, h = 960;
      const dx = (d / 2) * Math.cos(rad(tilt)), dy = (d / 2) * Math.sin(rad(tilt)) * (w / h);
      lm[LM.irisR] = { x: cx - dx, y: cy - dy };
      lm[LM.irisL] = { x: cx + dx, y: cy + dy };
      const t = alignTransform(lm, w, h);
      const r = applyT(t, lm[LM.irisR]!.x * w, lm[LM.irisR]!.y * h);
      const l = applyT(t, lm[LM.irisL]!.x * w, lm[LM.irisL]!.y * h);
      expect(r.x).toBeCloseTo(CROP.eyeR * S, 6);
      expect(r.y).toBeCloseTo(CROP.eyeY * S, 6);
      expect(l.x).toBeCloseTo(CROP.eyeL * S, 6);
      expect(l.y).toBeCloseTo(CROP.eyeY * S, 6);
      // A similarity: canvas's a, b, c, d with c = −b and d = a (no shear, no flip).
      expect(t[2]).toBeCloseTo(-t[1], 12);
      expect(t[3]).toBeCloseTo(t[0], 12);
    }
  });

  it('baseline is the first 3 checks', () => {
    expect(baselineState(0)).toEqual({ done: false, have: 0, need: 3 });
    expect(baselineState(2)).toEqual({ done: false, have: 2, need: 3 });
    expect(baselineState(5)).toEqual({ done: true, have: 3, need: 3 });
  });
});

const opened: PersonalDB[] = [];
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
});
const open = (mode: string) => { const db = openPersonalDb(mode); opened.push(db); return db; };
const check = (date: string) => ({
  date, gates: { eyeSpan: 0.34, turn: 2.1, lightRatio: 1.02, sharpness: 180 }, frame: { w: 1280, h: 960 }, detector: 'test', app: 'test'
});
const jpeg = (n: number) => new Blob([new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9])], { type: 'image/jpeg' });

describe('skin store', () => {
  it('saves a check with its photo, lists newest first, and deletes both together', async () => {
    const db = open('skin-store');
    const a = await saveCheck(db, check('2026-12-05T08:00:00'), jpeg(1));
    const b = await saveCheck(db, check('2026-12-12T08:00:00'), jpeg(2));
    const list = await listChecks(db);
    expect(list.map((c) => c.id)).toEqual([b, a]);
    const photo = await photoOf(db, list[0]!);
    expect(photo).not.toBeNull();
    expect(new Uint8Array(await photo!.arrayBuffer())[2]).toBe(2);
    expect(await db.skinPhotos.count()).toBe(2);
    await deleteCheck(db, b);
    expect((await listChecks(db)).map((c) => c.id)).toEqual([a]);
    expect(await db.skinPhotos.count()).toBe(1);
  });

  it('versions 2 to 6 add the skin, workout, sleep-stage and lifestyle-answer tables and keep every version 1 row', async () => {
    const name = personalDbName('skin-upgrade');
    const v1 = new Dexie(name);
    v1.version(1).stores({
      markerLogs: '++id, [metric+date], metric, date, source, batchId',
      checkIns: '++id, date, source, batchId',
      sessions: '++id, start, source, batchId',
      nutritionLog: '++id, [date+source], date, batchId',
      stackConfig: '++id, [ingredientId+effectiveDate], effectiveDate, batchId',
      doseLog: '++id, [date+ingredientId+window], date',
      imports: '++id, createdAt, source',
      settings: 'key'
    });
    await v1.table('markerLogs').add({ metric: 'weight', date: '2026-12-01T08:00:00', value: 85, unit: 'kg', source: 'withings', tier: 'F' });
    await v1.table('settings').put({ key: 'profile', value: { sex: 'M' } });
    v1.close();
    const db = open('skin-upgrade');
    expect(db.verno).toBe(6);
    expect(await db.skinSessions.count()).toBe(0);
    expect(await db.sleepStages.count()).toBe(0);
    expect(await db.lifestyleAnswers.count()).toBe(0);
    expect(await db.markerLogs.count()).toBe(1);
    expect((await db.settings.get('profile'))?.value).toEqual({ sex: 'M' });
    expect(await db.skinChecks.count()).toBe(0);
    await saveCheck(db, check('2026-12-12T08:00:00'), jpeg(1));
    expect(await db.skinChecks.count()).toBe(1);
  });
});

describe('skin backup', () => {
  it('leaves photos out by default; a restore keeps the photos its checks use and drops the rest', async () => {
    const db = open('skin-backup');
    await saveCheck(db, check('2026-12-05T08:00:00'), jpeg(1));
    const blob = await exportBackup(db);
    const meta = await checkBackupFile(blob);
    expect(meta.ok).toBe(true);
    const names = meta.ok ? meta.tables.map((t) => t.name) : [];
    expect(names).toContain('skinChecks');
    expect(names).not.toContain('skinPhotos');
    // A check made after the backup: the restore removes it, and its photo with it.
    await saveCheck(db, check('2026-12-12T08:00:00'), jpeg(2));
    expect(await db.skinPhotos.count()).toBe(2);
    await restoreBackup(db, blob);
    const list = await listChecks(db);
    expect(list.map((c) => c.date)).toEqual(['2026-12-05T08:00:00']);
    expect(await db.skinPhotos.count()).toBe(1);
    expect(await photoOf(db, list[0]!)).not.toBeNull();
  });

  it('includes the photos when ticked in', async () => {
    const db = open('skin-backup-photos');
    await saveCheck(db, check('2026-12-05T08:00:00'), jpeg(7));
    const blob = await exportBackup(db, { photos: true });
    const meta = await checkBackupFile(blob);
    expect(meta.ok && meta.tables.find((t) => t.name === 'skinPhotos')?.rowCount).toBe(1);
    for (const t of db.tables) await t.clear();
    await restoreBackup(db, blob);
    const list = await listChecks(db);
    const photo = await photoOf(db, list[0]!);
    expect(new Uint8Array(await photo!.arrayBuffer())[2]).toBe(7);
  });
});

describe('skin model file check', () => {
  it('accepts a zip with or without leading padding, refuses HTML and short files', async () => {
    const { isTaskFile } = await import('../../src/skin/model');
    const zip = (pad: number) => { const b = new Uint8Array(4096); b.set([0x50, 0x4b, 0x03, 0x04], pad); return b; };
    expect(isTaskFile(zip(0))).toBe(true);
    expect(isTaskFile(zip(2))).toBe(true); // Google's face_landmarker.task starts with two zero bytes
    expect(isTaskFile(zip(100))).toBe(false);
    expect(isTaskFile(new TextEncoder().encode('<!doctype html><html>' + ' '.repeat(2000)))).toBe(false);
    expect(isTaskFile(zip(0).slice(0, 100))).toBe(false);
  });
});

describe('skin spike measures', () => {
  it('median: odd, even, unsorted, empty', () => {
    expect(median([70, 30, 31])).toBe(31);
    expect(median([40, 10, 20, 30])).toBe(25);
    expect(median([5000, 30, 31, 29, 32])).toBe(31); // one warm-up frame does not move it, unlike a mean
    expect(median([])).toBeNaN();
  });
});

const signs = (lines: number, rules = SIGN_RULES): Signs => ({
  rules, lines, texture: 2, spots: 0.5, redness: 1,
  detail: { spotCount: 1, spread: 1, linesForehead: lines, linesBrows: 0, linesEyes: 0, aCheeks: 13, aForehead: 12 }
});

describe('skin store, Phase 2', () => {
  it('keeps signs and the weekly taps on a check', async () => {
    const db = open('skin-p2');
    const id = await saveCheck(db, check('2026-12-12T08:00:00'), jpeg(1));
    await setSigns(db, id, signs(0.4));
    await setDrivers(db, id, { sun: '1-3', spfDays: 3, symptoms: ['dry'] });
    const [c] = await listChecks(db);
    expect(c!.signs!.lines).toBe(0.4);
    expect(c!.drivers).toEqual({ sun: '1-3', spfDays: 3, symptoms: ['dry'] });
  });

  it('baseline is the mean of the first 3 checks under the current rules', async () => {
    const mk = (date: string, lines: number, rules = SIGN_RULES) => ({ ...check(date), id: 1, signs: signs(lines, rules) });
    const cs = [mk('2026-12-26T08:00:00', 0.9), mk('2026-12-05T08:00:00', 0.3), mk('2026-12-12T08:00:00', 0.4), mk('2026-12-19T08:00:00', 0.5), mk('2026-11-28T08:00:00', 9, 'old')];
    expect(baselineOf(cs, SIGN_RULES)!.lines).toBeCloseTo(0.4, 12);
    expect(baselineOf(cs.slice(0, 2), SIGN_RULES)).toBeNull();
  });

  it('the newest noise session under the current rules is the one used', async () => {
    const db = open('skin-sessions');
    const v = { lines: 0.4, texture: 2, spots: 0.5, redness: 1 };
    await saveSession(db, { startedAt: '2026-12-12T08:00:00', endedAt: '2026-12-12T08:06:00', rules: SIGN_RULES, values: [v, v, v, v, v], app: 't' });
    await saveSession(db, { startedAt: '2026-12-13T08:00:00', endedAt: '2026-12-13T08:06:00', rules: 'signs-0', values: [v], app: 't' });
    expect((await latestSession(db, SIGN_RULES))!.startedAt).toBe('2026-12-12T08:00:00');
    expect(await latestSession(db, 'signs-9')).toBeNull();
  });
});
