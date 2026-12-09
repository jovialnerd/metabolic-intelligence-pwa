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
});
