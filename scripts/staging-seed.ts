/**
 * The staging baseline (1.10.0-alpha.23), made on your computer so the data never leaves it until you upload it.
 *
 * 1. Reads the old dashboard pages with the app's own recognition and dashboard adapter and writes the seed
 *    (local-data/staging-seed.json): what a phone import of those pages would bring in, nothing else of the pages.
 * 2. Checks it: applies it to an empty database with the app's own loader (src/setup/seed.ts) and prints counts.
 * 3. With --zip <staging release zip>: writes the same zip with the seed added as 1-upload-first/seed/
 *    staging-baseline.json and UPLOAD.md saying so, as <name>-baseline.zip beside it. A production zip is refused.
 *
 * The seed holds personal values. Anyone who has the staging address can download it once it is uploaded.
 *
 *   node staging-seed.mjs <seed.json> <dashboard.html> [<dashboard.html>] [--zip <release.zip>]
 */
import 'fake-indexeddb/auto';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';

const { parseFile, recogniseFile } = await import('../src/import/run');
const { applySeed, SEED_FILE, SEED_KIND, isSeed } = await import('../src/setup/seed');
const { personalDb } = await import('../src/data/personal');
const { liveRows } = await import('../src/import/pipeline');
const { latestSnapshot } = await import('../src/legacy/snapshot');
const { healthModel } = await import('../src/health/model');

const args = process.argv.slice(2);
const zi = args.indexOf('--zip');
const zipPath = zi >= 0 ? args[zi + 1] : undefined;
const [out, ...pages] = zi >= 0 ? args.slice(0, zi) : args;
if (!out || !pages.length) throw new Error('Usage: node staging-seed.mjs <seed.json> <dashboard.html> [<dashboard.html>] [--zip <release.zip>]');

/** Only plain JSON values: the seed travels as a file. */
function plain(x: unknown, path = 'seed'): void {
  if (x === null || ['string', 'number', 'boolean'].includes(typeof x)) return;
  if (Array.isArray(x)) return x.forEach((v, i) => plain(v, `${path}[${i}]`));
  if (typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) {
    for (const [k, v] of Object.entries(x as object)) if (v !== undefined) plain(v, `${path}.${k}`);
    return;
  }
  throw new Error(`${path} is not plain JSON (${Object.prototype.toString.call(x)})`);
}

const imports = [];
for (const path of pages) {
  const r = await recogniseFile(new File([readFileSync(path)], basename(path), { type: 'text/html' }));
  if ('error' in r) throw new Error(`${basename(path)}: ${r.error}`);
  if (r.adapter.id !== 'dashboard') throw new Error(`${basename(path)} is not a dashboard page (recognised as ${r.adapter.label}).`);
  const parsed = await parseFile(r, {}, () => undefined);
  plain(parsed);
  imports.push(parsed);
  console.log(`${basename(path)}: ${r.summary.title ?? r.adapter.label} · ${parsed.observations.length} values · snapshot ${parsed.snapshots?.map((s) => s.kind).join(', ')}`);
}
const seed = { kind: SEED_KIND, version: 1 as const, created: new Date().toISOString(), imports };
if (!isSeed(seed)) throw new Error('The seed does not have the shape the app expects.');
const text = JSON.stringify(seed);
writeFileSync(out, text);
const sha = createHash('sha256').update(text).digest('hex');
console.log(`\nseed written: ${basename(out)} (${Math.round(text.length / 1024)} KB, SHA-256 ${sha.slice(0, 16)})`);

// The check: the app's own loader on an empty staging database.
const applied = await applySeed(`/staging/${SEED_FILE}`, (async () => new Response(text, { status: 200 })) as typeof fetch);
if (!applied) throw new Error('The app would not apply this seed.');
const db = personalDb();
const bio = await latestSnapshot(db, 'bioage');
const met = await latestSnapshot(db, 'metabolic');
console.log('applied by the app’s loader:', applied.batches.length, 'import batches ·', liveRows(await db.markerLogs.toArray()).length, 'values');
console.log('BioAge snapshot:', bio ? `${bio.protocol?.length ?? 0} protocol doses (Stack › Audit), Health Score ${healthModel(bio) ? 'has its data' : 'lacks its reference data'}` : 'missing');
console.log('Metabolic snapshot:', met ? 'present (day plans, RFD, Stack timing)' : 'missing');

if (zipPath) {
  const files = unzipSync(readFileSync(zipPath));
  const names = Object.keys(files);
  const label = names[0]!.split('/')[0]!;
  const version = JSON.parse(new TextDecoder().decode(files[`${label}/2-upload-last/data/version.json`]!)) as { app: string; mode: string };
  if (version.mode !== 'staging') throw new Error(`${basename(zipPath)} is a ${version.mode} build: the seed goes into staging builds only.`);
  const seedName = `${label}/1-upload-first/${SEED_FILE}`;
  files[seedName] = strToU8(text);
  const upload = new TextDecoder().decode(files[`${label}/UPLOAD.md`]!);
  const note = [
    '## Staging baseline (personal data)',
    '',
    `This zip also holds \`1-upload-first/${SEED_FILE}\`: the two old dashboard pages as the app reads them (labs, body and DEXA values, age, the supplement protocol, day plans), made on ${seed.created.slice(0, 10)}. A staging install that starts empty brings them in once, as two imports listed in Past imports.`,
    '',
    `Anyone who has the staging address can download this file. To stop serving it, delete \`staging/${SEED_FILE}\` from the server; installs that already took it keep their data.`,
    ''
  ].join('\n');
  const withRow = upload.replace('| Batch | File | SHA-256 |\n|---|---|---|\n', `| Batch | File | SHA-256 |\n|---|---|---|\n| 1 | ${SEED_FILE} | ${sha} |\n`);
  files[`${label}/UPLOAD.md`] = strToU8(withRow.replace('## Files', `${note}\n## Files`));
  const target = zipPath.replace(/\.zip$/, '-baseline.zip');
  writeFileSync(target, zipSync(files, { level: 9 }));
  const zsha = createHash('sha256').update(readFileSync(target)).digest('hex');
  console.log(`\nzip written: ${basename(target)} (app ${version.app}, staging), SHA-256 ${zsha.slice(0, 16)}`);
}
