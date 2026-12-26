import { useEffect, useState } from 'preact/hooks';
import { allowAccessAndSync, decidePending, loadSources, loadSyncState, runSync, sourcesLine, stopSync, syncState, undoLastSync, type SyncStep } from '../app/hcsync';
import { dataVersion } from '../data/settings';
import type { HcChoice } from '../import/sources/hc-choice';
import { SourceOffers, SourcesEditor } from './SourcesChooser';
import { shell, shellCanSync } from '../app/shell';
import { formatDay } from '../markers/dates';
import { personalDb } from '../data/personal';
import { HC_SOURCE } from '../import/sources/healthconnect';
import { sportName } from '../train/workouts';
import { localDay } from '../ui/day';

/**
 * Inputs › Health Connect, shown only inside the Android app (loaded on first use, so a browser
 * never downloads it). Last sync, what it brought, Sync now, Undo, and the changes waiting for you.
 */

const n = (x: number, one: string, many = `${one}s`) => `${x.toLocaleString()} ${x === 1 ? one : many}`;

function when(iso: string): string {
  const d = new Date(iso);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${formatDay(day)}, ${hm}`;
}

const STEP: Record<SyncStep, string> = {
  asking: 'Asking the Android app to read Health Connect…',
  receiving: 'Receiving records',
  storing: 'Storing',
  confirming: 'Stored; telling the Android app…'
};

/** Seconds since the sync started, ticking while it runs. */
function useElapsed(startedAt: number | null): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  return startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
}

export function HealthConnectCard() {
  const st = syncState.value;
  const canSync = shellCanSync();
  const version = shell.value?.status?.shell;
  const [note, setNote] = useState<string | null>(null);
  const elapsed = useElapsed(st.running ? st.startedAt : null);
  const [choice, setChoice] = useState<HcChoice | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => void loadSyncState(), []);
  useEffect(() => void loadSources().then((d) => setChoice(d.choice)), [dataVersion.value]);

  const last = st.last;
  const status: [string, string] = st.running ? ['SYNCING', 'pill--info'] : st.error ? ['FAILED', 'pill--alert'] : last ? ['SYNCED', 'pill--ok'] : ['NOT YET', 'pill--grey'];
  const brought = last
    ? last.readings + last.workouts
      ? `${n(last.readings, 'reading')} and ${n(last.workouts, 'workout')} new`
      : 'nothing new'
    : '';

  return (
    <>
    <section class="card source" data-testid="source-health-connect" aria-labelledby="hc-h">
      <div class="source__top">
        <b id="hc-h">Health Connect · from the Android app</b>
        <span class={`pill ${status[1]}`} data-testid="hc-status">{status[0]}</span>
      </div>
      {!canSync ? (
        <p class="small" data-testid="hc-cannot">
          This Android app{version ? ` (${version})` : ''} cannot sync yet. The Metabolic Intelligence app can.
        </p>
      ) : (
        <>
          <p class="small" data-testid="hc-last">
            {choice ? sourcesLine(choice) : '…'} ·{' '}
            <b>{last ? `${when(last.at)}: ${brought}${last.alreadyStored ? `, ${n(last.alreadyStored, 'already stored', 'already stored')}` : ''}${last.undone ? ' (undone)' : ''}` : 'not synced yet'}</b>
          </p>
          {st.running && st.step && (
            <p class="small" role="status" data-testid="hc-step">
              {STEP[st.step]}
              {st.step === 'receiving' || st.step === 'storing' ? `: ${n(st.received, 'record')}` : ''} · {elapsed} s
            </p>
          )}
          {!st.running && st.error && (
            <p class="small" role="alert" data-testid="hc-error">
              {st.errorCode === 'notConfirmed'
                ? `${st.error} The next sync sends them again, and they are skipped as already stored.`
                : st.errorCode === 'noAccess'
                  ? 'The Android app has no Health Connect access yet. Allow it, and the sync starts.'
                  : st.errorCode === 'background'
                    ? 'Health Connect lets the app read only while it is on screen. Keep the app open until the sync finishes, then tap Sync now.'
                  : `The last sync did not finish: ${st.error} Nothing from it was stored; Sync now tries again.`}
            </p>
          )}
          <div class="grid2">
            {!st.running && st.errorCode === 'noAccess' ? (
              <button type="button" class="btn btn--small" data-testid="hc-allow" onClick={() => void allowAccessAndSync()}>
                Allow access
              </button>
            ) : (
              <button type="button" class="btn btn--small" data-testid="hc-sync" disabled={st.running} onClick={() => void runSync('button')}>
                {st.running ? 'Syncing…' : 'Sync now'}
              </button>
            )}
            {st.running ? (
              <button type="button" class="btn btn--small btn--outline" data-testid="hc-stop" onClick={() => stopSync()}>
                Stop
              </button>
            ) : (
              <button
                type="button"
                class="btn btn--small btn--outline"
                data-testid="hc-undo"
                disabled={!last?.batchId || last.undone}
                onClick={() => void undoLastSync().then(() => setNote('The last sync is undone. The next sync brings its records again.'))}
              >
                Undo last sync
              </button>
            )}
          </div>
          {last && last.skipped.length > 0 && (
            <details class="small" data-testid="hc-skipped">
              <summary>Skipped by the rules ({last.skipped.length})</summary>
              <ul>
                {last.skipped.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </details>
          )}
          <SourceOffers />
          <button type="button" class="linkbtn" aria-expanded={editing} onClick={() => setEditing(!editing)} data-testid="hc-sources">
            One source for each kind of data
          </button>
          {editing && <SourcesEditor />}
          {note && (
            <p class="small" role="status" data-testid="hc-note">
              {note}
            </p>
          )}
          {st.pending.length > 0 && (
            <div data-testid="hc-pending">
              <p class="small">
                <b>{n(st.pending.length, 'change waits', 'changes wait')} for you</b>
              </p>
              <ul class="small">
                {st.pending.map((h) => (
                  <li key={h.key} data-testid="hc-pending-item">
                    {h.reason}{' '}
                    <button type="button" class="btn btn--small" onClick={() => void decidePending(new Set([h.key]), new Set([h.key]))}>
                      {h.kind === 'removed' ? 'Remove here too' : 'Keep the new value'}
                    </button>{' '}
                    <button type="button" class="btn btn--small btn--outline" onClick={() => void decidePending(new Set(), new Set([h.key]))}>
                      {h.kind === 'removed' ? 'Keep it here' : 'Keep the stored value'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
    {canSync && <CameToday />}
    </>
  );
}

interface Came {
  key: string;
  what: string;
  detail: string;
}

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Today's syncs (not undone): each workout with its kilometres or peak, each night (board 121, 1.10.0-alpha.51). */
async function cameToday(): Promise<Came[]> {
  const db = personalDb();
  const today = localDay();
  const batches = (await db.imports.where('source').equals(HC_SOURCE).toArray()).filter((b) => !b.undoneAt && b.id !== undefined && localDay(new Date(b.createdAt)) === today);
  if (!batches.length) return [];
  const at = new Map(batches.map((b) => [b.id!, hhmm(b.createdAt)]));
  const ids = [...at.keys()];
  const sessions = await db.sessions.where('batchId').anyOf(ids).toArray();
  const nights = (await db.markerLogs.where('batchId').anyOf(ids).toArray()).filter((r) => r.metric === 'sleep_duration');
  const staged = new Set((await db.sleepStages.where('batchId').anyOf(ids).toArray()).map((x) => x.date));
  const out: Came[] = [];
  for (const s of sessions.sort((a, b) => (a.start < b.start ? -1 : 1))) {
    const day = s.start.slice(0, 10);
    const bits = [(s.distanceM ?? 0) > 0 ? `${(s.distanceM! / 1000).toFixed(1)} km` : '', s.hrMax !== undefined ? `peak ${s.hrMax}` : '', s.kcal !== undefined ? `${s.kcal.toLocaleString('en-CA')} kcal${s.kcalKind === 'active' ? ' active' : ''}` : '', at.get(s.batchId!) ?? ''];
    out.push({ key: `w${s.id}`, what: `${sportName(s.kind)}, ${day === today ? `today ${s.start.slice(11, 16)}` : formatDay(day)}`, detail: bits.filter(Boolean).join(' · ') });
  }
  for (const r of nights) {
    const day = r.date.slice(0, 10);
    const h = Math.round(r.value / 60);
    out.push({ key: `n${r.id}`, what: `Sleep, ${day === today ? 'last night' : `night to ${formatDay(day)}`}`, detail: `${Math.floor(h / 60)} h ${String(h % 60).padStart(2, '0')}${staged.has(day) ? ', with stages' : ''} · ${at.get(r.batchId!) ?? ''}` });
  }
  return out;
}

function CameToday() {
  const [items, setItems] = useState<Came[] | null>(null);
  useEffect(() => {
    let live = true;
    void cameToday().then((x) => live && setItems(x));
    return () => {
      live = false;
    };
  }, [dataVersion.value]);
  return (
    <>
      {items && items.length > 0 && (
        <section class="card" data-testid="hc-came" aria-labelledby="hc-came-h">
          <h2 id="hc-came-h">What Came In Today</h2>
          <div class="rows">
            {items.map((x) => (
              <div class="row row--tall" key={x.key} data-testid="hc-came-item">
                <span class="label"><b>{x.what}</b> · {x.detail}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      <section class="card" data-testid="hc-outside">
        <span class="eyebrow">Nothing to do outside the app</span>
        <p>The app syncs each time you open it, and <b>Sync now</b> brings anything newer. Today in Motion, the week and the month update with it.</p>
        <p class="small">Health Connect lets the app read 30 days back from the day you allowed it. Older days come with a file: Markers › Inputs › Import a file › Health Connect’s export.</p>
      </section>
    </>
  );
}
