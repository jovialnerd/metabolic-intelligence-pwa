import { useEffect, useState } from 'preact/hooks';
import { fetchVersion, type VersionInfo } from '../data/version';
import { persistState, requestPersistence, storageEstimate } from '../data/storage';
import { offlineReady } from '../app/sw-register';
import { canPromptInstall, isIOS, isStandalone, promptInstall } from '../app/install';
import { packState } from '../data/pack-state';

const PERSIST_TEXT = {
  unknown: ['Not checked', 'pill--warn'],
  persisted: ['Kept', 'pill--ok'],
  'not-persisted': ['May be cleared', 'pill--warn'],
  unsupported: ['Not supported', 'pill--alert']
} as const;

function todayLabel(): string {
  return new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function Today() {
  const [version, setVersion] = useState<VersionInfo | null | 'loading'>('loading');

  useEffect(() => {
    void fetchVersion().then(setVersion);
    void requestPersistence();
  }, []);

  const persist = PERSIST_TEXT[persistState.value];
  const ps = packState.value;
  const packText =
    ps.status === 'ready'
      ? `${ps.pack} · ${ps.counts.ingredients} ingredients · ${ps.counts.ledgerQualifying} qualifying sources`
      : ps.status === 'loading'
        ? 'Loading…'
        : ps.status === 'error'
          ? `Not loaded: ${ps.message}`
          : 'Not built yet';
  const newerPack = version !== 'loading' && version?.pack && ps.status === 'ready' && version.pack !== ps.pack ? version.pack : null;

  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Today</h1>
        <p>{todayLabel()}</p>
      </header>

      <section class="card">
        <h2>Readiness</h2>
        <p>No morning check-in yet. Check-in, dose windows and the lunch checklist arrive in the next build.</p>
      </section>

      {!isStandalone.value && (
        <section class="card card--tint">
          <h2>Install the app</h2>
          {isIOS ? (
            <p>
              Tap <b>Share</b>, then <b>Add to Home Screen</b>. Installed, the app opens offline and the phone is far
              less likely to clear your data.
            </p>
          ) : canPromptInstall.value ? (
            <button class="btn btn--primary" onClick={() => void promptInstall()}>
              Install
            </button>
          ) : (
            <p>Use the browser menu and choose Install app or Add to Home screen.</p>
          )}
        </section>
      )}

      <section class="card" aria-label="Setup status">
        <h2>Setup</h2>
        <div class="rows">
          <div class="row">
            <span class="label">Works offline</span>
            <span class={`pill ${offlineReady.value ? 'pill--ok' : 'pill--warn'}`}>{offlineReady.value ? 'Ready' : 'Not yet'}</span>
          </div>
          <div class="row">
            <span class="label">Your data on this device</span>
            <span class={`pill ${persist[1]}`}>{persist[0]}</span>
          </div>
          {storageEstimate.value && (
            <div class="row">
              <span class="label">Storage used</span>
              <span class="value">{storageEstimate.value.usageMb} MB</span>
            </div>
          )}
          <div class="row">
            <span class="label">Data pack</span>
            <span class="value" data-testid="pack-status">{packText}</span>
          </div>
          {newerPack && (
            <div class="row">
              <span class="label">Newer data pack online</span>
              <span class="pill pill--warn">{newerPack}</span>
            </div>
          )}
          <div class="row">
            <span class="label">App version</span>
            <span class="value" data-testid="app-version">
              {__APP_VERSION__}
              {import.meta.env.MODE === 'staging' ? ' · staging' : ''}
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
