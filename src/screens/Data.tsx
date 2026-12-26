import { useEffect, useState } from 'preact/hooks';
import { backupDue, BACKUP_KEY, checkBackupFile, exportBackup, restoreBackup, tableCounts } from '../data/backup';
import { pack, packState } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { getSetting, loadStackChoice, touch, dataVersion } from '../data/settings';
import { fetchVersion } from '../data/version';
import { localDay } from '../ui/day';
import type { ImportBatch } from '../data/db';
import { undoImport } from '../import/pipeline';
import { replaySplash, setSplashEnabled, splashEnabled } from './Splash';
import { resolvedTheme, setTheme, themeChoice, type ThemeChoice } from '../app/theme';
import { lazyPart } from '../app/lazy';

// Your use of the briefing (1.10.0-alpha.39): counted on this phone, loaded on first visit.
const Credit = lazyPart(() => import('../ui/Credit').then((m) => m.Credit), { quiet: true });
const UsageCard = lazyPart(() => import('./Usage').then((m) => m.UsageCard));
const AppUsageCard = lazyPart(() => import('./Usage').then((m) => m.AppUsageCard));

const TABLES: [string, string][] = [
  ['checkIns', 'Morning check-ins, notes and weekly checks'],
  ['markerLogs', 'Lab, home-device and check-in values'],
  ['sessions', 'Workouts'],
  ['doseLog', 'What you took, when'],
  ['stackConfig', 'Dated dose changes'],
  ['imports', 'Imports (each can be undone)'],
  ['skinChecks', 'Skin checks'],
  ['skinSessions', 'Skin noise sessions'],
  ['workoutHr', 'Workout heart-rate curves'],
  ['sleepStages', 'Sleep stages, night by night'],
  ['settings', 'Settings and dashboard snapshots']
];

/** Data pack & backup (mockup 8). */
export function Data() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [last, setLast] = useState<string | null>(null);
  const [check, setCheck] = useState<string | null>(null);
  const [restore, setRestore] = useState<{ file: File; tables: { name: string; rowCount: number }[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [photos, setPhotos] = useState(false);

  useEffect(() => {
    void tableCounts(personalDb()).then(setCounts);
    void getSetting<string | null>(BACKUP_KEY, null).then(setLast);
  }, [dataVersion.value]);

  const p = pack.value;
  const ps = packState.value;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  async function doExport() {
    const blob = await exportBackup(personalDb(), { photos });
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
          <a href="#/you">You</a> › Data &amp; backup
        </p>
      </header>

      <section class="card" data-testid="backup">
        <div class="card__head">
          <h2>Backup</h2>
          {backupDue(last, total) ? <span class="pill pill--warn" data-testid="backup-pill">Due</span> : <span class="pill pill--ok">Up to date</span>}
        </div>
        <p>Last backup: {last ? last.slice(0, 10) : 'never'}.{backupDue(last, total) ? ' Export a file and keep a copy off the phone.' : ''}</p>
        <div class="actions">
          <label class="btn file-pick">
            Restore file
            <input type="file" accept=".json,application/json" onChange={pickRestore} data-testid="restore-file" />
          </label>
          <button class="btn btn--primary" onClick={() => void doExport()} data-testid="export">
            Export .json
          </button>
        </div>
        {(counts.skinPhotos ?? 0) > 0 && (
          <label class="check-row" data-testid="backup-photos">
            <input type="checkbox" checked={photos} onChange={(e) => setPhotos((e.currentTarget as HTMLInputElement).checked)} />
            <span>Include skin-check photos ({counts.skinPhotos}). Left out, they stay on this phone only and a restore keeps the ones here.</span>
          </label>
        )}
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
        <p class="small">When the last backup is over 30 days old, it is listed in Inbox and the bell at the top of Today shows a dot. Keep the file somewhere other than this phone.</p>
      </section>

      <UsageCard />
      <AppUsageCard />

      <section class="card">
        <h2>Evidence Data Pack</h2>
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
        <h2>Your Data · On This Device Only</h2>
        <div class="rows" data-testid="table-counts">
          {TABLES.map(([t, what]) => (
            <div class="row" key={t}>
              <span class="label">{what}</span>
              <span class="value">{(counts[t] ?? 0).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </section>



      <Appearance />
      <OpeningAnimation />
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
      <Credit where="foot" />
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
      <h2>Entries You Typed</h2>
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

/** The opening splash: on or off for this device, and a replay. */
const THEMES: [ThemeChoice, string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['auto', 'Auto']
];

/** Light (Coastal) or dark, or follow the phone. */
function Appearance() {
  const c = themeChoice.value;
  return (
    <section class="card" data-testid="appearance" aria-labelledby="look-h">
      <h2 id="look-h">Appearance</h2>
      <div class="segmented" role="group" aria-label="Appearance">
        {THEMES.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={c === id} onClick={() => setTheme(id)} data-testid={`theme-${id}`}>{label}</button>
        ))}
      </div>
      <p class="small">{c === 'auto' ? `Auto follows your phone’s light or dark setting (now ${resolvedTheme(c) === 'dark' ? 'dark' : 'light'}).` : c === 'dark' ? 'Dark: near-black with soft colours, easier on the eyes at night.' : 'Coastal: the light look.'} Kept on this device only.</p>
    </section>
  );
}

function OpeningAnimation() {
  const [on, setOn] = useState(splashEnabled());
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <section class="card" data-testid="opening-animation">
      <div class="card__head">
        <h2>Opening Animation</h2>
        <button type="button" class="switch" role="switch" aria-checked={on} aria-label="Play the opening animation" onClick={() => { setSplashEnabled(!on); setOn(!on); }} data-testid="splash-switch">
          <span />
        </button>
      </div>
      <p class="small">“Science, modeled for your life.” plays for about five seconds when the app opens on Today; a tap skips it. {reduced ? 'Your phone asks for reduced motion, so it does not play.' : 'It never plays when your phone asks for reduced motion.'}</p>
      <button type="button" class="btn btn--small" onClick={replaySplash} data-testid="splash-replay">Play it now</button>
    </section>
  );
}
