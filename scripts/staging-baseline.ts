/**
 * Builds a private baseline backup for staging from the two old dashboard pages, on your computer, with the app's
 * own import and backup code: the pages go through the same recognition, dashboard adapter and import pipeline as
 * on the phone, into an empty database named as staging's, and the app's backup function writes the file. Restore
 * it with Settings › Restore a backup on a fresh staging install (a restore replaces what that install holds).
 *
 * The file holds personal values. Keep it in local-data/ (never committed) and never upload it to the site.
 * The check at the end restores the file into another empty database and prints counts only, no values.
 *
 *   node staging-baseline.mjs <out.json> <dashboard.html> [<dashboard.html>]
 */
import 'fake-indexeddb/auto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

// dexie-export-import reads the browser globals `self` and FileReader; Node has neither (as in tests/unit/setup.ts).
(globalThis as { self?: unknown }).self ??= globalThis;
if (typeof (globalThis as { FileReader?: unknown }).FileReader === 'undefined') {
  class NodeFileReader {
    result: unknown = null;
    error: unknown = null;
    onload: ((e: { target: NodeFileReader }) => void) | null = null;
    onerror: ((e: { target: NodeFileReader }) => void) | null = null;
    private done(p: Promise<unknown>) {
      p.then(
        (r) => {
          this.result = r;
          this.onload?.({ target: this });
        },
        (e) => {
          this.error = e;
          this.onerror?.({ target: this });
        }
      );
    }
    readAsText(b: Blob) {
      this.done(b.text());
    }
    readAsArrayBuffer(b: Blob) {
      this.done(b.arrayBuffer());
    }
    addEventListener(type: string, fn: (e: { target: NodeFileReader }) => void) {
      if (type === 'load') this.onload = fn;
      if (type === 'error') this.onerror = fn;
    }
  }
  (globalThis as { FileReader?: unknown }).FileReader = NodeFileReader;
}

const { openPersonalDb } = await import('../src/data/db');
const { checkBackupFile, exportBackup, restoreBackup, tableCounts } = await import('../src/data/backup');
const { commitImport, planImport } = await import('../src/import/pipeline');
const { parseFile, recogniseFile } = await import('../src/import/run');
const { latestSnapshot } = await import('../src/legacy/snapshot');
const { healthModel } = await import('../src/health/model');

const [out, ...pages] = process.argv.slice(2);
if (!out || !pages.length) throw new Error('Usage: node staging-baseline.mjs <out.json> <dashboard.html> [<dashboard.html>]');

const tally = (xs: string[]) => Object.fromEntries([...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort());

const db = openPersonalDb('staging');
console.log('database:', db.name);
for (const path of pages) {
  const r = await recogniseFile(new File([readFileSync(path)], basename(path), { type: 'text/html' }));
  if ('error' in r) throw new Error(`${basename(path)}: ${r.error}`);
  console.log(`\n${basename(path)}: recognised as ${r.summary.title ?? r.adapter.label} (${r.adapter.id})`);
  const parsed = await parseFile(r, {}, () => undefined);
  const plan = await planImport(db, parsed);
  console.log('  values:', plan.add.length, '· snapshots:', plan.addSnapshots.map((s) => s.kind).join(', ') || 'none', '· already stored:', plan.duplicates, '· held:', JSON.stringify(tally(plan.held.map((h) => `${h.kind}:${h.obs?.metric ?? '?'}`))));
  console.log('  by measure:', JSON.stringify(plan.perMetric));
  if (plan.skipped.length || plan.warnings.length) console.log('  left out:', [...plan.skipped.map((s) => `${s.what}: ${s.why}`), ...plan.warnings]);
  // As on the phone with nothing ticked: held values are skipped.
  const res = await commitImport(db, plan);
  console.log('  saved as batch', res.batchId, '·', res.added, 'values');
}

const counts = await tableCounts(db);
const blob = await exportBackup(db);
writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
console.log(`\nbackup written: ${basename(out)} (${Math.round(blob.size / 1024)} KB)`);

// The check: what the phone's Restore would read and do.
const check = await checkBackupFile(blob);
if (!check.ok) throw new Error(`The app would refuse this file: ${check.reason}`);
const verify = openPersonalDb('verify');
await restoreBackup(verify, blob);
const after = await tableCounts(verify);
const differ = Object.keys(counts).filter((t) => t !== 'settings' && counts[t] !== after[t]);
console.log('tables in the file:', check.tables.filter((t) => t.rowCount).map((t) => `${t.name} ${t.rowCount}`).join(', '));
console.log('restored counts match:', differ.length ? `NO (${differ.join(', ')})` : 'yes');
const bio = await latestSnapshot(verify, 'bioage');
const met = await latestSnapshot(verify, 'metabolic');
console.log('BioAge snapshot:', bio ? `yes, ${bio.protocol?.length ?? 0} protocol doses (Stack › Audit), Health Score ${healthModel(bio) ? 'has its data' : 'lacks its reference data'}` : 'no');
console.log('Metabolic snapshot:', met ? `yes (day plans, RFD, Stack timing)` : 'no');
