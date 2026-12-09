import { useEffect, useState } from 'preact/hooks';
import { backupDue, BACKUP_KEY, checkBackupFile, exportBackup, restoreBackup, tableCounts } from '../data/backup';
import { pack, packState } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { getSetting, loadStackChoice, touch, dataVersion } from '../data/settings';
import { fetchVersion } from '../data/version';
import { localDay } from './CheckIn';
import type { ImportBatch } from '../data/db';
import { undoImport } from '../import/pipeline';

const TABLES: [string, string][] = [
  ['checkIns', 'Morning check-ins and notes'],
  ['markerLogs', 'Lab, home-device and check-in values'],
  ['sessions', 'Workouts'],
  ['doseLog', 'What you took, when'],
  ['stackConfig', 'Dated dose changes'],
  ['imports', 'Imports (each can be undone)'],
  ['settings', 'Settings and dashboard snapshots']
];

/** Data pack & backup (mockup 8). */
export function Data() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [last, setLast] = useState<string | null>(null);
  const [check, setCheck] = useState<string | null>(null);
  const [restore, setRestore] = useState<{ file: File; tables: { name: string; rowCount: number }[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void tableCounts(personalDb()).then(setCounts);
    void getSetting<string | null>(BACKUP_KEY, null).then(setLast);
  }, [dataVersion.value]);

  const p = pack.value;
  const ps = packState.value;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  async function doExport() {
    const blob = await exportBackup(personalDb());
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mi-backup-${localDay()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    touch();
  }

  async function pickRestore(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const r = await checkBackupFile(file);
    if (!r.ok) setMsg(r.reason);
    else {
      setMsg(null);
      setRestore({ file, tables: r.tables });
    }
  }

  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Data & backup</h1>
        <p>
          <a href="#/today">Today</a> › Data
        </p>
      </header>

      <section class="card">
        <h2>Evidence data pack</h2>
        <div class="rows">
          <div class="row">
            <span class="label">Installed</span>
            <span class="value">{ps.status === 'ready' ? ps.pack : ps.status}</span>
          </div>
        </div>
        {p && (
          <p class="small">
            {p.ingredients.length} ingredients · {p.categories.length} categories · {p.rows.length} graded rows · {p.ledger.length} ledger rows · {p.watchlist.length} watch-list rows. Read-only, checksum-pinned, works offline.
          </p>
        )}
        <button
          class="btn btn--block"
          onClick={async () => {
            const v = await fetchVersion();
            setCheck(!v ? 'Could not reach the site (offline?)' : v.pack && v.pack !== p?.pack ? `Pack ${v.pack} is available: it installs with the next app update.` : 'Checked just now: no newer pack');
          }}
        >
          {check ?? 'Check for a newer pack'}
        </button>
      </section>

      <section class="card">
        <h2>Your data · on this device only</h2>
        <div class="rows" data-testid="table-counts">
          {TABLES.map(([t, what]) => (
            <div class="row" key={t}>
              <span class="label">{what}</span>
              <span class="value">{(counts[t] ?? 0).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </section>

      <section class="card" data-testid="backup">
        <h2>Backup</h2>
        <p>Last backup: {last ? last.slice(0, 10) : 'never'}.{backupDue(last, total) ? ' A backup is due.' : ''}</p>
        <div class="actions">
          <label class="btn file-pick">
            Restore file
            <input type="file" accept=".json,application/json" onChange={pickRestore} data-testid="restore-file" />
          </label>
          <button class="btn btn--primary" onClick={() => void doExport()} data-testid="export">
            Export .json
          </button>
        </div>
        {msg && (
          <p class="error" role="alert">
            {msg}
          </p>
        )}
        {restore && (
          <div class="card card--amber" role="alert">
            <p>
              Replace everything on this device with {restore.file.name}? It holds {restore.tables.reduce((a, t) => a + t.rowCount, 0).toLocaleString()} rows. The data pack is not touched.
            </p>
            <div class="actions">
              <button class="btn" onClick={() => setRestore(null)}>
                Cancel
              </button>
              <button
                class="btn btn--primary"
                data-testid="restore-confirm"
                onClick={async () => {
                  await restoreBackup(personalDb(), restore.file);
                  setRestore(null);
                  setMsg('Restored.');
                  await loadStackChoice();
                  touch();
                }}
              >
                Replace and restore
              </button>
            </div>
          </div>
        )}
        <p class="small">A reminder shows on Today when the last backup is over 30 days old. Keep the file somewhere other than this phone.</p>
      </section>

      <TypedEntries />
      <section class="card">
        <div class="rows">
          <a class="row link" href="#/markers/import/dashboard">
            Import old dashboard ›
          </a>
          <a class="row link" href="#/markers">
            Inputs ›
          </a>
          <a class="row link" href="#/markers/import">
            Import a file · history and undo ›
          </a>
        </div>
      </section>

      <p class="small">
        App {__APP_VERSION__}
        {import.meta.env.MODE === 'staging' ? ' · staging' : ''}. No account and no analytics. Educational reference, not medical advice: discuss supplements, doses and tests with a clinician.
      </p>
    </main>
  );
}

/** Everything typed in a form (check-ins, lab panels, body, DEXA, diet, field tests, recovery logs), newest first, each undoable. */
export function TypedEntries() {
  const [rows, setRows] = useState<ImportBatch[] | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  useEffect(() => {
    void personalDb().imports.orderBy('createdAt').reverse().filter((b) => b.kind === 'form' && !b.undoneAt).limit(12).toArray().then(setRows);
  }, [dataVersion.value]);
  if (!rows?.length) return null;
  return (
    <section class="card" data-testid="typed-entries">
      <h2>Entries you typed</h2>
      <div class="rows">
        {rows.map((b) => (
          <div class="row row--tall" key={b.id}>
            <span class="label label--stack"><b>{b.fileName}</b><span class="small">{b.createdAt.slice(0, 16).replace('T', ' ')} · {b.rowsAdded + (b.sessionsAdded ?? 0)} saved</span></span>
            <button class="btn btn--small" onClick={async () => { if (confirm !== b.id) return setConfirm(b.id!); await undoImport(personalDb(), b.id!); setConfirm(null); touch(); }}>{confirm === b.id ? 'Tap to undo' : 'Undo'}</button>
          </div>
        ))}
      </div>
    </section>
  );
}
