import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { commitImport, latestValue, planImport, undoImport } from '../../src/import/pipeline';
import type { Observation, ParsedImport, SessionRecord } from '../../src/import/types';

const opened: PersonalDB[] = [];
let n = 0;
function db(): PersonalDB {
  const d = openPersonalDb(`pipeline-${n++}`);
  opened.push(d);
  return d;
}
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
});

const o = (metric: string, date: string, value: number, extra: Partial<Observation> = {}): Observation => ({ metric, date, value, unit: 'x', source: 'withings', tier: 'F', ...extra });

function parsed(observations: Observation[], sessions: SessionRecord[] = [], fileName = 'export.zip'): ParsedImport {
  return { source: 'withings', sourceLabel: 'Withings', fileName, rowsRead: observations.length, observations, sessions, skipped: [], warnings: [] };
}

describe('import pipeline', () => {
  it('gives Polar workouts stored before 1.10.0-alpha.35 their physical settings and Muscle Load, changing nothing else', async () => {
    const d = db();
    const w: SessionRecord = { source: 'polar', start: '2026-03-01T18:00:00-05:00', kind: 'polar:49', durationMin: 90, load: 95, externalId: 'session-new' };
    await commitImport(d, await planImport(d, parsed([], [w])));
    const again = await planImport(d, parsed([], [{ ...w, muscleLoad: 812, phys: { max: 182, rest: 55, curve: 'b' } }]));
    expect(again.addSessions).toHaveLength(0);
    expect(again.held).toHaveLength(0);
    expect(again.labelSessions).toEqual([{ id: expect.any(Number), muscleLoad: 812, phys: { max: 182, rest: 55, curve: 'b' } }]);
    const r = await commitImport(d, again);
    expect(r.labelled).toBe(1);
    const all = await d.sessions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ load: 95, durationMin: 90, muscleLoad: 812, phys: { max: 182, rest: 55, curve: 'b' } });
    // A third import finds nothing to add.
    expect((await planImport(d, parsed([], [{ ...w, muscleLoad: 812, phys: { max: 182, rest: 55, curve: 'b' } }]))).labelSessions).toBeUndefined();
  });

  it('adds new values and skips duplicates', async () => {
    const d = db();
    await commitImport(d, await planImport(d, parsed([o('weight', '2026-01-01T08:00:00', 80)])));
    const plan = await planImport(d, parsed([o('weight', '2026-01-01T08:00:00', 80), o('weight', '2026-01-02T08:00:00', 79.5)]));
    expect(plan.duplicates).toBe(1);
    expect(plan.add).toHaveLength(1);
    expect(plan.held).toHaveLength(0);
  });

  it('holds a changed value; keeping the new one replaces the old without editing it, and Undo brings it back', async () => {
    const d = db();
    await commitImport(d, await planImport(d, parsed([o('weight', '2026-01-01T08:00:00', 80)])));
    const plan = await planImport(d, parsed([o('weight', '2026-01-01T08:00:00', 81)]));
    expect(plan.add).toHaveLength(0);
    expect(plan.held).toHaveLength(1);
    expect(plan.held[0]).toMatchObject({ kind: 'changed', existingValue: 80 });

    // Skipping keeps the stored value.
    const skipped = await commitImport(d, plan);
    expect(skipped.added).toBe(0);
    expect((await latestValue(d, 'weight'))?.value).toBe(80);

    // Keeping adds a row that supersedes the old one; the old row is untouched.
    const kept = await commitImport(d, plan, new Set([plan.held[0]!.key]));
    expect(kept.heldKept).toBe(1);
    expect((await latestValue(d, 'weight'))?.value).toBe(81);
    expect(await d.markerLogs.count()).toBe(2);

    await undoImport(d, kept.batchId);
    expect((await latestValue(d, 'weight'))?.value).toBe(80);
  });

  it('holds out-of-range values; nothing is dropped silently', async () => {
    const d = db();
    const plan = await planImport(d, parsed([o('weight', '2026-01-01T08:00:00', 800), o('weight', '2026-01-02T08:00:00', 80)]));
    expect(plan.add).toHaveLength(1);
    expect(plan.held).toHaveLength(1);
    expect(plan.held[0]?.kind).toBe('out_of_range');
    const res = await commitImport(d, plan, new Set([plan.held[0]!.key]));
    expect(res.added).toBe(2);
    const rows = await d.markerLogs.toArray();
    expect(rows.find((r) => r.value === 800)).toMatchObject({ note: expect.stringMatching(/outside/) });
  });

  it('holds values the file flags, such as a scale error', async () => {
    const d = db();
    const plan = await planImport(d, parsed([o('fat_mass', '2026-01-01T08:00:00', 15, { quality: 'The scale reported an error.' })]));
    expect(plan.held[0]?.kind).toBe('quality');
    const res = await commitImport(d, plan);
    expect(res.added).toBe(0);
  });

  it('undo removes exactly that batch', async () => {
    const d = db();
    const a = await commitImport(d, await planImport(d, parsed([o('weight', '2026-01-01T08:00:00', 80)], [], 'a.zip')));
    const b = await commitImport(d, await planImport(d, parsed([o('weight', '2026-01-02T08:00:00', 79)], [], 'b.zip')));
    const { removed } = await undoImport(d, a.batchId);
    expect(removed).toBe(1);
    const rows = await d.markerLogs.toArray();
    expect(rows.map((r) => r.batchId)).toEqual([b.batchId]);
    expect((await d.imports.get(a.batchId))?.undoneAt).toBeTruthy();
    expect((await d.imports.get(b.batchId))?.undoneAt).toBeUndefined();
  });

  it('importing the same file twice adds nothing the second time', async () => {
    const d = db();
    const s: SessionRecord = { source: 'withings', start: '2026-01-01T18:00:00-05:00', kind: 'polar:49', durationMin: 60, load: 50 };
    const file = parsed([o('weight', '2026-01-01T08:00:00', 80), o('pwv', '2026-01-01T08:00:00', 8)], [s]);
    const first = await commitImport(d, await planImport(d, file));
    expect(first).toMatchObject({ added: 2, sessionsAdded: 1 });
    const again = await planImport(d, file);
    expect(again.add).toHaveLength(0);
    expect(again.addSessions).toHaveLength(0);
    expect(again.held).toHaveLength(0);
    expect(again.duplicates + again.sessionDuplicates).toBe(3);
  });

  it('holds a workout the source changed since the last import', async () => {
    const d = db();
    const s: SessionRecord = { source: 'withings', start: '2026-01-01T18:00:00-05:00', kind: 'polar:49', durationMin: 60, load: 50 };
    await commitImport(d, await planImport(d, parsed([], [s])));
    const plan = await planImport(d, parsed([], [{ ...s, load: 55 }]));
    expect(plan.held).toHaveLength(1);
    expect(plan.held[0]?.session?.load).toBe(55);
  });

  it('counts repeats inside one file once', async () => {
    const d = db();
    const plan = await planImport(d, parsed([o('weight', '2026-01-01T08:00:00', 80), o('weight', '2026-01-01T08:00:00', 80), o('weight', '2026-01-01T08:00:00', 82)]));
    expect(plan.add).toHaveLength(1);
    expect(plan.duplicates).toBe(1);
    expect(plan.inFileConflicts).toBe(1);
  });

  it('imports two years of daily rows without blocking the page', async () => {
    const d = db();
    const rows: Observation[] = [];
    for (let i = 0; i < 730; i++) {
      const day = new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10);
      rows.push(o('hrv_rmssd_night', day, 40 + (i % 20), { source: 'polar' }));
      rows.push(o('hr_night', day, 50 + (i % 10), { source: 'polar' }));
      rows.push(o('sleep_duration', day, 25000 + i, { source: 'polar' }));
      rows.push(o('ans_charge', day, (i % 21) - 10, { source: 'polar' }));
      rows.push(o('sleep_score', day, 60 + (i % 30), { source: 'polar' }));
    }
    let ticks = 0;
    const timer = setInterval(() => ticks++, 1);
    const t0 = performance.now();
    const plan = await planImport(d, { ...parsed(rows), source: 'polar' });
    const res = await commitImport(d, plan);
    const ms = performance.now() - t0;
    clearInterval(timer);
    expect(res.added).toBe(3650);
    expect(ticks).toBeGreaterThan(0); // the event loop kept running during the import
    expect(ms).toBeLessThan(10_000);
  });

  describe('a weigh-in far from the person’s own', () => {
    const week = (i: number) => `2026-0${1 + Math.floor(i / 4)}-${String(1 + (i % 4) * 7).padStart(2, '0')}T07:30:00`;

    it('is held with the rest of its scan, for any source; the person’s own readings go in', async () => {
      const d = db();
      await commitImport(d, await planImport(d, parsed([0, 1, 2, 3].map((i) => o('weight', week(i), 84 + i * 0.2)))));
      const scan = '2026-02-08T07:31:00';
      const plan = await planImport(d, parsed([o('weight', scan, 64), o('fat_pct', scan, 27), o('bone_mass', scan, 2.6), o('weight', '2026-02-15T07:30:00', 83.9)]));
      expect(plan.add.map((x) => x.date)).toEqual(['2026-02-15T07:30:00']);
      expect(plan.held.map((h) => [h.kind, h.obs!.metric])).toEqual([
        ['unusual', 'weight'],
        ['unusual', 'fat_pct'],
        ['unusual', 'bone_mass']
      ]);
      expect(plan.held[0]!.reason).toBe('64 kg is 24% below your other weigh-ins around then (84.2 kg). Someone else on the scale, or a typo?');
      expect(plan.held[1]!.reason).toBe('From the same weigh-in as the weight of 64 kg.');
      // Kept, it is stored with the reason as its note; skipped, nothing of that scan is.
      const r = await commitImport(d, plan, new Set([plan.held[0]!.key]));
      expect(r.heldKept).toBe(1);
    });

    it('needs three other weigh-ins within 90 days, and lets a change within 15% through', async () => {
      const d = db();
      await commitImport(d, await planImport(d, parsed([o('weight', week(0), 84), o('weight', week(1), 84)])));
      expect((await planImport(d, parsed([o('weight', week(2), 64)]))).held).toHaveLength(0);
      await commitImport(d, await planImport(d, parsed([o('weight', week(3), 84)])));
      expect((await planImport(d, parsed([o('weight', '2026-02-08T07:30:00', 72)]))).held).toHaveLength(0);
      expect((await planImport(d, parsed([o('weight', '2026-02-08T07:30:00', 97.5)]))).held.map((h) => h.reason)).toEqual(['97.5 kg is 16% above your other weigh-ins around then (84 kg). Someone else on the scale, or a typo?']);
      // Readings a year away do not count.
      expect((await planImport(d, parsed([o('weight', '2027-06-01T07:30:00', 64)]))).held).toHaveLength(0);
    });
  });
});
