import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decidePending, resetSyncForTests, runSync, stopSync, syncState, undoLastSync } from '../../src/app/hcsync';
import { requestSync, resetShellForTests, shellCanSync, startShellBridge } from '../../src/app/shell';
import { personalDb } from '../../src/data/personal';
import { liveRows } from '../../src/import/pipeline';
import { KEPT } from '../../src/setup/rules';
import { setup } from '../../src/setup/setup';
import type { HcRecord } from '../../src/import/sources/healthconnect';

/** Lets a test hold planImport, as if the database hung while a sync stored its records. */
const hold = vi.hoisted(() => ({ gate: null as Promise<void> | null }));
vi.mock('../../src/import/pipeline', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/import/pipeline')>();
  return {
    ...real,
    planImport: async (...args: Parameters<typeof real.planImport>) => {
      if (hold.gate) await hold.gate;
      return real.planImport(...args);
    }
  };
});

/**
 * The sync over a real MessageChannel, with a fake Metabolic Intelligence app on the other end
 * (protocol v2). Made-up records only.
 */

const ORIGIN = 'https://mi.example.org';
const APP_ORIGIN = 'android-app://mi.example.org';
const HELLO = { v: 2, op: 'hello', shell: '1.0.0', hc: 'available', history: false, background: false, granted: ['EXERCISE', 'SLEEP', 'WEIGHT'], asked: 14, ops: ['ping', 'status', 'requestPermissions', 'sync', 'ack'] };
const OFF = '-05:00';
const POLAR = 'fi.polar.polarflow';
const WITHINGS = 'com.withings.wiscale2';

function fakeWindow() {
  const target = new EventTarget() as EventTarget & { location: { origin: string } };
  target.location = { origin: ORIGIN };
  return Object.assign(target, {
    send(data: unknown, origin: string, port?: MessagePort) {
      const ev = new Event('message');
      Object.assign(ev, { data, origin, ports: port ? [port] : [] });
      target.dispatchEvent(ev);
    }
  }) as unknown as Window & { send(data: unknown, origin: string, port?: MessagePort): void };
}

const workout = (id: string, start: string, end: string): HcRecord => ({ id, origin: POLAR, method: 1, device: { type: 1, maker: 'Polar', model: 'Vantage V2' }, type: 'ExerciseSession', start, end, offset: OFF, exerciseType: 78, title: 'Beach volley', hrAvg: 120, hrMax: 160, activeKcal: 500 });
const weight = (id: string, kg: number): HcRecord => ({ id, origin: WITHINGS, method: 2, device: { type: 3, maker: 'Withings' }, type: 'Weight', time: '2026-12-11T15:04:31Z', offset: OFF, kg });

interface FakeApp {
  records: HcRecord[];
  deletedIds: string[];
  /** Records the app says it sends; differs from records.length to test a broken sync. */
  claim?: number;
  /** The app never answers a sync (a hang). */
  silent?: boolean;
  /** The app answers a sync with this error code. */
  refuse?: string;
  /** The app answers an ack with an error (it did not take the confirmation). */
  failAck?: boolean;
  syncs: { full: boolean }[];
  acks: { sync: string; ok: boolean; batchId?: number | null }[];
}

function fakeApp(port: MessagePort, app: FakeApp) {
  port.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    const reply = (x: object) => port.postMessage(JSON.stringify({ v: 2, ...x }));
    if (m.op === 'sync') {
      app.syncs.push({ full: m.full });
      if (app.silent) return;
      if (app.refuse) return reply({ op: 'error', id: m.id, code: app.refuse, message: 'No Health Connect access is allowed yet.' });
      // two batches, as the app sends at most 500 a message
      const half = Math.ceil(app.records.length / 2);
      reply({ op: 'records', sync: m.id, seq: 0, records: app.records.slice(0, half) });
      reply({ op: 'records', sync: m.id, seq: 1, records: app.records.slice(half) });
      reply({ op: 'syncDone', id: m.id, count: app.claim ?? app.records.length, deletedIds: app.deletedIds });
    } else if (m.op === 'ack') {
      app.acks.push({ sync: m.sync, ok: m.ok, batchId: m.batchId });
      if (app.failAck) return reply({ op: 'error', id: m.id, code: 'ackFailed' });
      reply({ op: 'acked', id: m.id });
    } else reply({ op: 'error', id: m.id, code: 'unknownOp' });
  };
}

const ports: MessagePort[] = [];
let app: FakeApp;

/** Connects the fake app. Its hello leaves "sync" out unless asked, so that the test drives each sync. */
async function connect(hello: object = { ...HELLO, ops: HELLO.ops.filter((o) => o !== 'sync') }) {
  const win = fakeWindow();
  startShellBridge(win);
  const ch = new MessageChannel();
  ports.push(ch.port1, ch.port2);
  fakeApp(ch.port1, app);
  win.send(JSON.stringify(hello), APP_ORIGIN, ch.port2);
}

beforeEach(() => {
  app = { records: [], deletedIds: [], syncs: [], acks: [] };
  // A phone that kept its setup from before onboarding (1.10.0-alpha.21): it syncs on opening, with the checked rule.
  setup.value = KEPT;
});
afterEach(async () => {
  resetShellForTests();
  resetSyncForTests();
  for (const p of ports.splice(0)) p.close();
  const db = personalDb();
  await Promise.all(db.tables.map((t) => t.clear()));
});

const until = async (ok: () => boolean, ms = 2000) => {
  const t0 = Date.now();
  while (!ok()) {
    if (Date.now() - t0 > ms) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
};

describe('sync over the bridge (protocol v2)', () => {
  it('collects the records of a sync across messages', async () => {
    app.records = [workout('a', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z'), weight('w', 81.2)];
    await connect();
    const got = await requestSync();
    expect(got.records).toHaveLength(2);
    expect(app.syncs).toEqual([{ full: false }]);
  });

  it('stores a sync as one batch, then acknowledges it with the batch id', async () => {
    app.records = [workout('a', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z'), weight('w', 81.234)];
    await connect();
    const s = await runSync('button');
    expect(s).toMatchObject({ readings: 1, workouts: 1, alreadyStored: 0, held: 0 });
    const db = personalDb();
    expect(liveRows(await db.sessions.toArray())).toEqual([expect.objectContaining({ kind: 'polar:Beach volley', externalId: 'hc:a', source: 'polar' })]);
    expect(await db.imports.toArray()).toEqual([expect.objectContaining({ source: 'health-connect', fileName: 'Health Connect sync', rowsAdded: 1, sessionsAdded: 1 })]);
    expect(app.acks).toEqual([{ sync: expect.any(String), ok: true, batchId: s!.batchId }]);
  });

  it('a sync with nothing new stores no batch and still acknowledges', async () => {
    app.records = [weight('w', 81.234)];
    await connect();
    await runSync('button');
    const again = await runSync('button');
    expect(again).toMatchObject({ batchId: null, readings: 0, alreadyStored: 1 });
    expect(await personalDb().imports.count()).toBe(1);
    expect(app.acks.map((a) => a.ok)).toEqual([true, true]);
  });

  it('a sync that loses records stores nothing and tells the app, which keeps its token', async () => {
    app.records = [weight('w', 81.234)];
    app.claim = 3;
    await connect();
    expect(await runSync('button')).toBeNull();
    expect(syncState.value.error).toBe('Only 1 of 3 records arrived.');
    expect(await personalDb().markerLogs.count()).toBe(0);
    expect(app.acks).toEqual([{ sync: expect.any(String), ok: false }]);
  });

  it('a changed value waits for you, worded for the sync; keeping it replaces the stored value', async () => {
    app.records = [weight('w', 81.234)];
    await connect();
    await runSync('button');
    app.records = [weight('w', 81.6)];
    await runSync('button');
    const [h] = syncState.value.pending;
    expect(h?.reason).toBe('Weight of 2026-12-11: stored 81.23 kg, Withings now has 81.6 kg.');
    await decidePending(new Set([h!.key]), new Set([h!.key]));
    expect(syncState.value.pending).toEqual([]);
    const live = liveRows(await personalDb().markerLogs.where('metric').equals('weight').toArray());
    expect(live.map((r) => r.value)).toEqual([81.6]);
  });

  it('a deletion waits for you; skipping it keeps the workout', async () => {
    app.records = [workout('a', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z')];
    await connect();
    await runSync('button');
    app.records = [];
    app.deletedIds = ['a'];
    await runSync('button');
    expect(syncState.value.pending.map((h) => h.kind)).toEqual(['removed']);
    await decidePending(new Set(), new Set([syncState.value.pending[0]!.key]));
    expect(liveRows(await personalDb().sessions.toArray())).toHaveLength(1);
  });

  it('Undo of the last sync removes its rows, and the next sync asks for everything again', async () => {
    app.records = [workout('a', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z'), weight('w', 81.234)];
    await connect();
    await runSync('button');
    await undoLastSync();
    expect(liveRows(await personalDb().sessions.toArray())).toHaveLength(0);
    expect(syncState.value.last?.undone).toBe(true);
    const s = await runSync('button');
    expect(app.syncs.map((x) => x.full)).toEqual([false, true]);
    expect(s).toMatchObject({ readings: 1, workouts: 1 });
    await runSync('button');
    expect(app.syncs.at(-1)).toEqual({ full: false });
  });

  it('asks an app that sends heart-rate curves for everything once, to fill in curves for workouts synced before', async () => {
    app.records = [workout('a', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z')];
    await connect();
    await runSync('button');
    await runSync('button');
    // 1.0.2 sends no curves: no second full read
    expect(app.syncs.map((x) => x.full)).toEqual([false, false]);
    resetShellForTests();
    await connect({ ...HELLO, shell: '1.0.3', ops: HELLO.ops.filter((o) => o !== 'sync'), features: ['hrCurve'] });
    await runSync('button');
    await runSync('button');
    expect(app.syncs.map((x) => x.full)).toEqual([false, false, true, false]);
  });

  it('labels the calories of a workout stored before they were labelled, with no new batch', async () => {
    app.records = [workout('a', '2026-12-12T12:02:00Z', '2026-12-12T14:06:00Z')];
    await connect();
    await runSync('button');
    const db = personalDb();
    const [stored] = liveRows(await db.sessions.toArray());
    // as stored by 1.10.0-alpha.14 and before
    await db.sessions.update(stored!.id!, { kcalKind: undefined });
    expect((await db.sessions.get(stored!.id!))?.kcalKind).toBeUndefined();
    const last = await runSync('button');
    expect(last?.workouts).toBe(0);
    expect(last?.batchId).toBeNull();
    expect(await db.imports.count()).toBe(1);
    expect(liveRows(await db.sessions.toArray())).toEqual([expect.objectContaining({ id: stored!.id, kcal: 500, kcalKind: 'active' })]);
  });

  it('the first full sync from an app that sends curves stores the curve and labels the calories', async () => {
    const w = workout('a', '2026-12-12T12:02:00Z', '2026-12-12T14:06:00Z');
    app.records = [w];
    await connect();
    await runSync('button');
    const db = personalDb();
    const [stored] = liveRows(await db.sessions.toArray());
    await db.sessions.update(stored!.id!, { kcalKind: undefined }); // as stored by alpha.14 and before
    resetShellForTests();
    app.records = [{ ...w, hrCurve: { step: 5, bpm: Array.from({ length: 1488 }, (_, i) => 100 + (i % 50)) } } as HcRecord];
    await connect({ ...HELLO, shell: '1.0.3', ops: HELLO.ops.filter((o) => o !== 'sync'), features: ['hrCurve'] });
    await runSync('button');
    expect(app.syncs.at(-1)?.full).toBe(true);
    expect(await db.workoutHr.count()).toBe(1);
    expect(liveRows(await db.sessions.toArray())).toEqual([expect.objectContaining({ id: stored!.id, kcalKind: 'active' })]);
  });

  it('asks once for everything when stored workouts lack their calorie label (stored before alpha.15)', async () => {
    app.records = [workout('a', '2026-12-12T12:02:00Z', '2026-12-12T14:06:00Z')];
    await connect({ ...HELLO, shell: '1.0.3', ops: HELLO.ops.filter((o) => o !== 'sync'), features: ['hrCurve'] });
    await runSync('button');
    await runSync('button');
    expect(app.syncs.map((x) => x.full)).toEqual([false, false]); // labelled from the start: no extra full sync
    // the phone as it was on alpha.16: an unlabelled workout and no check run yet
    const db = personalDb();
    const [stored] = liveRows(await db.sessions.toArray());
    await db.sessions.update(stored!.id!, { kcalKind: undefined });
    await db.settings.delete('hc.kcalLabels');
    await runSync('button');
    await runSync('button');
    expect(app.syncs.map((x) => x.full)).toEqual([false, false, true, false]);
    expect(liveRows(await db.sessions.toArray())).toEqual([expect.objectContaining({ id: stored!.id, kcalKind: 'active' })]);
  });

  it('a first sync from an app that sends curves is not asked twice', async () => {
    app.records = [workout('a', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z')];
    await connect({ ...HELLO, ops: HELLO.ops.filter((o) => o !== 'sync'), features: ['hrCurve'] });
    await runSync('button');
    await runSync('button');
    expect(app.syncs.map((x) => x.full)).toEqual([false, false]);
  });

  it('an app that can sync gets a sync as soon as it says hello', async () => {
    app.records = [weight('w', 81.234)];
    await connect(HELLO);
    expect(shellCanSync()).toBe(true);
    await until(() => app.acks.length === 1);
    expect(app.acks[0]?.ok).toBe(true);
    expect(await personalDb().markerLogs.count()).toBe(1);
  });

  it('counts records as their batches arrive, and says where the sync is', async () => {
    app.records = [workout('a', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z'), weight('w', 81.2), weight('w2', 81.3)];
    await connect();
    const seen: string[] = [];
    const stop = syncState.subscribe((s) => {
      if (s.running) seen.push(`${s.step}:${s.received}`);
    });
    await runSync('button');
    stop();
    expect(seen).toEqual(expect.arrayContaining(['asking:0', 'receiving:2', 'receiving:3', 'storing:3', 'confirming:3']));
    expect(syncState.value).toMatchObject({ running: false, step: null, startedAt: null });
  });

  it('Stop ends a sync the app never answers; nothing is stored', async () => {
    app.silent = true;
    await connect();
    const run = runSync('button');
    await until(() => app.syncs.length === 1);
    stopSync();
    expect(await run).toBeNull();
    expect(syncState.value).toMatchObject({ running: false, errorCode: 'stopped' });
    expect(syncState.value.error).toMatch(/^Stopped\. It was waiting for the Android app to read Health Connect\./);
    expect(await personalDb().markerLogs.count()).toBe(0);
  });

  it('a sync the app never answers ends after 3 minutes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] });
    try {
      app.silent = true;
      await connect();
      const run = runSync('button');
      await vi.advanceTimersByTimeAsync(181_000);
      expect(await run).toBeNull();
      expect(syncState.value.running).toBe(false);
      expect(syncState.value.error).toMatch(/did not answer|longer than 3 minutes/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a sync stuck while storing is let go after 3 minutes; finishing later, it does not flip the card back', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] });
    let release!: () => void;
    hold.gate = new Promise<void>((r) => (release = r));
    try {
      app.records = [weight('w', 81.234)];
      await connect();
      const run = runSync('button');
      await vi.advanceTimersByTimeAsync(186_000);
      expect(syncState.value).toMatchObject({ running: false, step: null, errorCode: 'timeLimit' });
      expect(syncState.value.error).toMatch(/longer than 3 minutes.*storing the records on this phone \(1 record\)/);
      hold.gate = null;
      release();
      expect(await run).toMatchObject({ readings: 1 });
      expect(syncState.value).toMatchObject({ running: false, errorCode: 'timeLimit' });
      expect(syncState.value.last).toMatchObject({ readings: 1 });
      expect(app.acks.map((a) => a.ok)).toEqual([true]);
    } finally {
      hold.gate = null;
      release?.();
      vi.useRealTimers();
    }
  });

  it('Stop while storing lets the card go at once', async () => {
    let release!: () => void;
    hold.gate = new Promise<void>((r) => (release = r));
    try {
      app.records = [weight('w', 81.234)];
      await connect();
      const run = runSync('button');
      await until(() => syncState.value.step === 'storing');
      stopSync();
      expect(syncState.value).toMatchObject({ running: false, errorCode: 'stopped' });
      expect(syncState.value.error).toMatch(/storing the records on this phone \(1 record\)/);
      hold.gate = null;
      release();
      await run;
      expect(syncState.value.running).toBe(false);
    } finally {
      hold.gate = null;
      release?.();
    }
  });

  it('no access: the card gets the code, to offer Allow access', async () => {
    app.refuse = 'noAccess';
    await connect();
    await runSync('open');
    expect(syncState.value).toMatchObject({ errorCode: 'noAccess' });
    expect(app.acks).toEqual([]); // the app said no: there is nothing to acknowledge
  });

  it('stored but not confirmed: says so, and the next sync skips the repeats', async () => {
    app.records = [weight('w', 81.234)];
    app.failAck = true;
    await connect();
    expect(await runSync('button')).toBeNull();
    expect(syncState.value).toMatchObject({ errorCode: 'notConfirmed' });
    expect(app.acks.map((a) => a.ok)).toEqual([true]); // no second ack saying the opposite
    expect(syncState.value.error).toMatch(/^The records are stored, but the Android app did not confirm/);
    expect(await personalDb().markerLogs.count()).toBe(1);
    app.failAck = false;
    expect(await runSync('button')).toMatchObject({ readings: 0, alreadyStored: 1 });
  });

  it('the spike, which speaks v1 only, gets no sync', async () => {
    const { ops: _ops, ...v1 } = HELLO;
    await connect({ ...v1, v: 1, shell: '0.1.0' });
    expect(shellCanSync()).toBe(false);
    await new Promise((r) => setTimeout(r, 20));
    expect(app.syncs).toEqual([]);
  });
});

describe('one source for each kind (1.10.0-alpha.21)', () => {
  /** A 7-hour Fitbit night ending at `end`. */
  const fitbitSleep = (id: string, end: string): HcRecord => {
    const start = new Date(Date.parse(end) - 7 * 3_600_000).toISOString().replace('.000', '');
    return { id, origin: 'com.fitbit.FitbitMobile', method: 2, type: 'SleepSession', start, end, offset: '+00:00', stages: [{ start, end, stage: 4 }] };
  };

  it('a phone that kept its setup keeps the checked rule: Fitbit sleep is skipped, and nothing is offered', async () => {
    app.records = [fitbitSleep('f1', '2026-12-11T05:00:00Z')];
    await connect();
    const s = await runSync('button');
    expect(s?.skipped).toEqual(['1 nights from Fitbit: sleep comes from Polar Flow only']);
    const { loadSources } = await import('../../src/app/hcsync');
    const d = await loadSources();
    expect(d.src?.from).toBe('legacy');
    expect(d.tally.sleep).toEqual({ 'com.fitbit.FitbitMobile': 1 });
  });

  it('a phone set up through onboarding takes each kind from the app with the most data, then keeps it', async () => {
    setup.value = { v: 1, picks: ['everyday'], tags: {}, sports: [], matchSport: {}, science: false, at: '2026-12-15' };
    app.records = [fitbitSleep('f1', '2026-12-11T05:00:00Z'), fitbitSleep('f2', '2026-12-12T05:00:00Z')];
    await connect();
    const s = await runSync('button');
    expect(s?.skipped).toEqual([]);
    const rows = await personalDb().markerLogs.where('metric').equals('sleep_duration').toArray();
    expect(rows.map((r) => r.source)).toEqual(['com.fitbit.FitbitMobile', 'com.fitbit.FitbitMobile']);
    const { loadSources } = await import('../../src/app/hcsync');
    expect((await loadSources()).choice.sleep).toBe('com.fitbit.FitbitMobile');
  });

  it('a fresh install does not sync on opening until onboarding has finished', async () => {
    setup.value = null;
    await connect({ ...HELLO });
    await new Promise((r) => setTimeout(r, 50));
    expect(app.syncs).toEqual([]);
  });
});

describe('changing a kind’s source (1.10.0-alpha.21)', () => {
  it('takes out what the old app sent for that kind, and the next sync asks for everything again', async () => {
    setup.value = { v: 1, picks: ['everyday'], tags: {}, sports: [], matchSport: {}, science: false, at: '2026-12-15' };
    const night = (id: string, origin: string, end: string): HcRecord => {
      const start = new Date(Date.parse(end) - 7 * 3_600_000).toISOString().replace('.000', '');
      return { id, origin, method: 2, type: 'SleepSession', start, end, offset: '+00:00', stages: [{ start, end, stage: 4 }] };
    };
    app.records = [night('f1', 'com.fitbit.FitbitMobile', '2026-12-11T05:00:00Z'), night('f2', 'com.fitbit.FitbitMobile', '2026-12-12T05:00:00Z'), night('p1', 'fi.polar.polarflow', '2026-12-12T05:00:00Z')];
    await connect();
    await runSync('button');
    const { loadSources, saveSources, storedFrom } = await import('../../src/app/hcsync');
    const d = await loadSources();
    expect(d.choice.sleep).toBe('com.fitbit.FitbitMobile');
    expect(await storedFrom('sleep', 'com.fitbit.FitbitMobile')).toBe(2);
    expect(await saveSources({ ...d.choice, sleep: 'fi.polar.polarflow' })).toEqual({ removed: 2 });
    const db = personalDb();
    expect(await db.markerLogs.where('metric').equals('sleep_duration').count()).toBe(0);
    await runSync('button');
    expect(app.syncs.at(-1)?.full).toBe(true);
    expect((await db.markerLogs.where('metric').equals('sleep_duration').toArray()).map((r) => r.source)).toEqual(['polar']);
  });
});
