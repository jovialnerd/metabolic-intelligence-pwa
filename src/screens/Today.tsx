import { useEffect, useState } from 'preact/hooks';
import { fetchVersion, type VersionInfo } from '../data/version';
import { persistState, requestPersistence, storageEstimate } from '../data/storage';
import { offlineReady } from '../app/sw-register';
import { canPromptInstall, isIOS, isStandalone, promptInstall } from '../app/install';
import { packState } from '../data/pack-state';
import { ReadinessCard, ReadinessTiles, BodyCard, DailyLine, DoseWindows, LimitChip, BackupReminder, WeekCard, Greeting, DayPill, useTodayData } from './TodayCards';

const PERSIST_TEXT = {
  unknown: ['Not checked', 'pill--warn'],
  persisted: ['Kept', 'pill--ok'],
  'not-persisted': ['May be cleared', 'pill--warn'],
  unsupported: ['Not supported', 'pill--alert']
} as const;

export function Today() {
  const [version, setVersion] = useState<VersionInfo | null | 'loading'>('loading');
  const today = useTodayData();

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
      <header class="today-head">
        <div class="today-head__bar">
          <DayPill />
          <div class="head-actions">
            <LimitChip />
            <a class="iconbtn" href="#/today/data" aria-label="Data pack and backup" data-testid="data-link">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                <ellipse cx="12" cy="5" rx="8" ry="3" />
                <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
              </svg>
            </a>
          </div>
        </div>
        <Greeting status={today.r.status} />
      </header>

      <ReadinessCard data={today} />
      <ReadinessTiles data={today} />
      <BodyCard data={today} />
      <DailyLine status={today.r.status} />
      <WeekCard />
      <DoseWindows />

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
            <span class="value value--wrap" data-testid="pack-status">{packText}</span>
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
      <BackupReminder />
    </main>
  );
}
