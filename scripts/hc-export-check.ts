/**
 * Runs Health Connect's export through the app's own importer in Node, the way the phone does, and prints counts
 * only (no values): records by kind and app, what a fresh phone would store, hold and skip, and whether a second
 * import adds anything. For checking the importer against a real export without the data leaving the computer.
 *
 *   node hc-export-check.mjs "Health Connect.zip" [--dump totals.json]
 *
 * --dump writes each workout's worked-out totals beside the export, for comparing with SQLite's own sums.
 */
import 'fake-indexeddb/auto';
import { openAsBlob, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { openPersonalDb } from '../src/data/db';
import { commitImport, planImport } from '../src/import/pipeline';
import { openSource } from '../src/import/source';
import { recognise } from '../src/import/sources';
import { appName, LEGACY, MOST } from '../src/import/sources/hc-choice';
import { hcExport } from '../src/import/sources/hc-export-source';
import type { ParsedImport } from '../src/import/types';

const [zipPath, ...rest] = process.argv.slice(2);
if (!zipPath) throw new Error('Give the path of Health Connect.zip');
const dump = rest[0] === '--dump' ? rest[1] : undefined;

const tally = (xs: string[]) => Object.fromEntries([...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort());

const t0 = performance.now();
const src = await openSource(await openAsBlob(zipPath), basename(zipPath));
const hit = recognise(src);
console.log('recognised as:', hit?.adapter.id, hit?.confidence);
console.log('summary:', hit?.adapter.summarise(src).lines[0]);
let unpacked = 0;
const parsed: ParsedImport = await hcExport.parse(src, {
  onProgress: (d, t, unit) => {
    if (unit === 'MB unpacked' && d === t) unpacked = performance.now() - t0;
  }
});
const t1 = performance.now();
console.log(`unpacked in ${(unpacked / 1000).toFixed(1)} s, read and mapped in ${((t1 - t0 - unpacked) / 1000).toFixed(1)} s`);
console.log('rows read:', parsed.rowsRead);
console.log('workouts by source:', tally(parsed.sessions.map((s) => s.source)));
console.log('workouts with avg HR / max HR / kcal / distance / curve:', [
  parsed.sessions.filter((s) => s.hrAvg !== undefined).length,
  parsed.sessions.filter((s) => s.hrMax !== undefined).length,
  parsed.sessions.filter((s) => s.kcal !== undefined).length,
  parsed.sessions.filter((s) => s.distanceM !== undefined).length,
  parsed.workoutHr?.length ?? 0
]);
console.log('workout kinds:', tally(parsed.sessions.map((s) => s.kind)));
console.log('observations by metric:', tally(parsed.observations.map((o) => o.metric)));
console.log('observations by source:', tally(parsed.observations.map((o) => o.source)));
console.log('skipped:', parsed.skipped.map((s) => `${s.what}: ${s.why}`));
console.log('warnings:', parsed.warnings);
console.log('choice (legacy phone):', JSON.stringify(parsed.hc?.sources.choice) === JSON.stringify(LEGACY) ? 'unchanged' : parsed.hc?.sources.choice);
const fresh = await hcExport.parse(await openSource(await openAsBlob(zipPath), basename(zipPath)), { hc: { sources: { choice: MOST, from: 'new' }, tally: {} } });
console.log('choice (new phone, most data):', Object.fromEntries(Object.entries(fresh.hc!.sources.choice).map(([k, v]) => [k, appName(v)])));
console.log('tally (new phone):', JSON.stringify(Object.fromEntries(Object.entries(fresh.hc!.tally).map(([k, m]) => [k, Object.fromEntries(Object.entries(m ?? {}).map(([o, n]) => [appName(o), n]))]))));

if (dump) {
  writeFileSync(dump, JSON.stringify(parsed.sessions.map((s) => ({ id: s.externalId, hrAvg: s.hrAvg, hrMax: s.hrMax, kcal: s.kcal, kcalKind: s.kcalKind, distanceM: s.distanceM, durationMin: s.durationMin, start: s.start }))));
  console.log('totals written to', dump);
}

// A fresh phone: what it stores, holds and skips; then the same file again.
const db = openPersonalDb('hc-export-check');
const plan = await planImport(db, parsed);
console.log('fresh phone: add', plan.add.length, 'readings,', plan.addSessions.length, 'workouts,', plan.addWorkoutHr?.length ?? 0, 'curves; duplicates', plan.duplicates, '+', plan.sessionDuplicates, '; in-file conflicts', plan.inFileConflicts);
console.log('held by kind:', tally(plan.held.map((h) => `${h.kind}:${h.obs?.metric ?? (h.session ? 'workout' : '?')}`)));
console.log('held scans (date, reason without values):', [...new Set(plan.held.filter((h) => h.kind === 'unusual' && h.obs?.metric === 'weight').map((h) => `${h.obs!.date.slice(0, 10)} ${/\d+% (below|above)/.exec(h.reason)?.[0]}`))]);
await commitImport(db, plan);
const again = await planImport(db, parsed);
console.log('second import: add', again.add.length, 'readings,', again.addSessions.length, 'workouts; held (other than unusual scans)', again.held.filter((h) => h.kind !== 'unusual').length);
db.close();
