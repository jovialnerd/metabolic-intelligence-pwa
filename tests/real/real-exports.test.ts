/**
 * Runs the importers over real exports on this machine. Skipped unless the paths are given:
 *   MI_REAL_WITHINGS=/path/Withings_data.zip MI_REAL_POLAR=/path/Polar-data.zip npx vitest run tests/real
 * Prints counts only; the files never enter the repository.
 */
import { openAsBlob } from 'node:fs';
import { basename } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb } from '../../src/data/db';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { commitImport, planImport, undoImport } from '../../src/import/pipeline';

const W = process.env.MI_REAL_WITHINGS;
const P = process.env.MI_REAL_POLAR;
const SINCE = process.env.MI_REAL_SINCE; // optional workouts-from date for Polar

const db = openPersonalDb('real-test');
afterAll(async () => {
  db.close();
  await Dexie.delete(db.name);
});

async function run(path: string, expectSource: string) {
  const t0 = performance.now();
  const blob = await openAsBlob(path);
  const src = await openSource(blob, basename(path));
  const hit = recognise(src);
  expect(hit?.adapter.id).toBe(expectSource);
  const summary = hit!.adapter.summarise(src);
  const since = SINCE ?? (summary.sessions ? `${Number(summary.sessions.last.slice(0, 4)) - 2}${summary.sessions.last.slice(4)}` : undefined);
  const t1 = performance.now();
  const parsed = await hit!.adapter.parse(src, since ? { sessionsSince: since } : {});
  const t2 = performance.now();
  const plan = await planImport(db, parsed);
  const res = await commitImport(db, plan);
  const t3 = performance.now();
  const again = await planImport(db, parsed);
  const byMetric = Object.entries(plan.perMetric).map(([k, v]) => `${k}=${v}`).join(' ');
  const held = plan.held.reduce<Record<string, number>>((a, h) => ((a[h.kind] = (a[h.kind] ?? 0) + 1), a), {});
  console.log(
    [
      `${expectSource}: ${src.names.length} entries, confidence ${hit!.confidence}`,
      `  summary: ${summary.lines.join(' | ')}${summary.sessions ? ` | workouts ${summary.sessions.count} ${summary.sessions.first}..${summary.sessions.last}, since ${since}` : ''}`,
      `  read ${parsed.rowsRead} records → ${parsed.observations.length} values, ${parsed.sessions.length} workouts`,
      `  plan: add ${plan.add.length}, workouts ${plan.addSessions.length}, duplicates ${plan.duplicates}+${plan.sessionDuplicates}, in-file conflicts ${plan.inFileConflicts}, held ${JSON.stringify(held)}`,
      `  committed: ${res.added} values, ${res.sessionsAdded} workouts (batch ${res.batchId})`,
      `  second import: add ${again.add.length}, workouts ${again.addSessions.length}, held ${again.held.length}`,
      `  per metric: ${byMetric}`,
      `  skipped: ${plan.skipped.map((s) => `${s.what} (${s.why})`).join('; ')}`,
      `  warnings: ${plan.warnings.join(' ') || 'none'}`,
      `  held sample: ${plan.held.slice(0, 4).map((h) => `${h.obs?.metric ?? 'session'} ${h.obs?.date ?? h.session?.start} ${h.reason}`).join(' / ')}`,
      `  time: open ${(t1 - t0).toFixed(0)} ms, parse ${(t2 - t1).toFixed(0)} ms, plan+commit ${(t3 - t2).toFixed(0)} ms`
    ].join('\n')
  );
  expect(again.add.length).toBe(0);
  expect(again.addSessions.length).toBe(0);
  return res.batchId;
}

describe.skipIf(!W)('real Withings export', () => {
  it('imports, and a second import adds nothing', async () => {
    const id = await run(W!, 'withings');
    const before = await db.markerLogs.where('source').equals('withings').count();
    await undoImport(db, id);
    expect(await db.markerLogs.where('source').equals('withings').count()).toBe(0);
    console.log(`  undo removed ${before} Withings values`);
  }, 120_000);
});

describe.skipIf(!P)('real Polar export', () => {
  it('imports, and a second import adds nothing', async () => {
    await run(P!, 'polar');
  }, 600_000);
});
