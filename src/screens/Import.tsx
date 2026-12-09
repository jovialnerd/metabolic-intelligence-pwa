import { useEffect, useState } from 'preact/hooks';
import type { ImportBatch } from '../data/db';
import { personalDb } from '../data/personal';
import { METRICS } from '../metrics/registry';
import { commitImport, planImport, undoImport, type HeldItem, type ImportPlan } from '../import/pipeline';
import { parseFile, recogniseFile, type Recognised } from '../import/run';
import { CLOUD_HINT, isUnreadable } from '../import/cloud';
import { morningTemplateCsv, TEMPLATE_NAME } from '../import/morning';

type Result = { batchId: number; added: number; sessionsAdded: number; heldKept: number };

type Step =
  | { name: 'choose'; error?: string }
  | { name: 'opening'; fileName: string }
  | { name: 'recognised'; r: Recognised; since: string }
  | { name: 'reading'; r: Recognised; done: number; total: number }
  | { name: 'check'; r: Recognised; plan: ImportPlan; keep: Set<string> }
  | { name: 'saving'; plan: ImportPlan }
  | { name: 'done'; plan: ImportPlan; result: Result; undone: boolean };

const STEPS = ['Choose', 'Recognised', 'Check', 'Done'];

function stepIndex(s: Step['name']): number {
  return { choose: 0, opening: 0, recognised: 1, reading: 1, check: 2, saving: 2, done: 3 }[s];
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return isoDay(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
}

/** First import: two years of workouts before the newest one. Later imports: a week before the newest stored, to pick up edits. */
async function defaultSince(r: Recognised): Promise<string> {
  const range = r.summary.sessions;
  if (!range) return '';
  const stored = await personalDb().sessions.where('source').equals(r.adapter.id).toArray();
  const newest = stored.reduce((a, s) => (s.start > a ? s.start : a), '');
  return newest ? shiftDays(newest.slice(0, 10), -7) : shiftDays(range.last, -730);
}

const n = (x: number) => x.toLocaleString();
/** "1 workout", "2 workouts". */
const count = (x: number, word: string) => `${n(x)} ${word}${x === 1 ? '' : 's'}`;

function when(date: string): string {
  return date.length > 10 ? `${date.slice(0, 10)} ${date.slice(11, 16)}` : date;
}

function heldLabel(h: HeldItem): string {
  if (h.session) return `Workout ${when(h.session.start)}`;
  if (h.checkIn) return `Note · ${h.checkIn.date}`;
  const o = h.obs!;
  return `${METRICS[o.metric]?.label ?? o.metric} · ${when(o.date)}`;
}

export function Import() {
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const idx = stepIndex(step.name);

  async function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setStep({ name: 'opening', fileName: file.name });
    const r = await recogniseFile(file);
    if ('error' in r) setStep({ name: 'choose', error: r.error });
    else setStep({ name: 'recognised', r, since: await defaultSince(r) });
  }

  async function read(r: Recognised, since: string) {
    setStep({ name: 'reading', r, done: 0, total: 0 });
    try {
      const parsed = await parseFile(r, since ? { sessionsSince: since } : {}, (done, total) => setStep({ name: 'reading', r, done, total }));
      const plan = await planImport(personalDb(), parsed);
      setStep({ name: 'check', r, plan, keep: new Set() });
    } catch (err) {
      setStep({ name: 'choose', error: isUnreadable(err) ? `The phone stopped handing over ${r.file.name} part-way. ${CLOUD_HINT}` : err instanceof Error ? err.message : String(err) });
    }
  }

  async function save(plan: ImportPlan, keep: Set<string>) {
    setStep({ name: 'saving', plan });
    const result = await commitImport(personalDb(), plan, keep);
    setStep({ name: 'done', plan, result, undone: false });
  }

  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Import</h1>
        <p>
          <a href="#/markers">Markers</a> › Inputs › Import a file
        </p>
      </header>

      <ol class="stepper" aria-label="Import steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === idx ? 'step' : undefined} class={i < idx ? 'is-done' : ''}>
            {s}
          </li>
        ))}
      </ol>

      {step.name === 'choose' && <Choose error={step.error} onPick={pick} />}
      {step.name === 'opening' && (
        <section class="card">
          <p>Opening {step.fileName}…</p>
        </section>
      )}
      {step.name === 'recognised' && <RecognisedCard step={step} onSince={(since) => setStep({ ...step, since })} onRead={() => void read(step.r, step.since)} onCancel={() => setStep({ name: 'choose' })} />}
      {step.name === 'reading' && (
        <section class="card" aria-live="polite">
          <h2>Reading {step.r.adapter.label} export</h2>
          <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={step.total || 1} aria-valuenow={step.done}>
            <span style={{ width: `${step.total ? (100 * step.done) / step.total : 0}%` }} />
          </div>
          <p class="small">{step.total ? `${n(step.done)} of ${n(step.total)} files` : 'Starting…'}</p>
          {step.r.file.size > 50_000_000 && <p class="small">A large archive: on a phone this can take a minute or more. Keep the app open until it finishes.</p>}
        </section>
      )}
      {step.name === 'check' && <Check step={step} onKeep={(keep) => setStep({ ...step, keep })} onSave={() => void save(step.plan, step.keep)} onCancel={() => setStep({ name: 'choose' })} />}
      {step.name === 'saving' && (
        <section class="card">
          <p>Saving…</p>
        </section>
      )}
      {step.name === 'done' && (
        <Done
          step={step}
          onUndo={async () => {
            await undoImport(personalDb(), step.result.batchId);
            setStep({ ...step, undone: true });
          }}
          onAnother={() => setStep({ name: 'choose' })}
        />
      )}
    </main>
  );
}

function Choose({ error, onPick }: { error?: string; onPick: (e: Event) => void }) {
  return (
    <>
      <section class="card">
        <h2>Choose a file</h2>
        <p>The export ZIP that Withings or Polar emailed you, one Withings CSV, or a morning check-in CSV. It is read on this device; nothing is uploaded.</p>
        <p class="small">Choose a copy saved on this phone. A file still only in iCloud Drive or Google Drive has to be downloaded first.</p>
        <label class="btn btn--primary btn--block file-pick">
          Choose file
          <input type="file" accept=".zip,.csv,application/zip,text/csv" onChange={onPick} data-testid="import-file" />
        </label>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
      </section>
      <section class="card">
        <h2>Morning check-ins as a CSV</h2>
        <p>
          One row per morning: date (YYYY-MM-DD), Polar’s Nightly Recharge and sleep numbers, readiness 1–5 and a note. Any columns can be left empty.
        </p>
        <button class="btn btn--block" onClick={downloadTemplate} data-testid="template">
          Download the template ({TEMPLATE_NAME})
        </button>
      </section>
      <PastImports />
    </>
  );
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([morningTemplateCsv()], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = TEMPLATE_NAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function RecognisedCard({ step, onSince, onRead, onCancel }: { step: Extract<Step, { name: 'recognised' }>; onSince: (s: string) => void; onRead: () => void; onCancel: () => void }) {
  const { r } = step;
  const range = r.summary.sessions;
  return (
    <section class="card">
      <h2 data-testid="recognised">Recognised: {r.adapter.id === 'morning' ? r.adapter.label : `${r.adapter.label} export`}</h2>
      <p class="small">
        {r.file.name} · {r.src.kind === 'zip' ? `${n(r.src.names.length)} files inside` : 'CSV'}
      </p>
      {r.summary.lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      {range && (
        <div class="field">
          <span>
            {n(range.count)} workouts in the file, {range.first} to {range.last}. Import workouts from
          </span>
          <input type="date" value={step.since} min={range.first} max={range.last} onInput={(e) => onSince((e.currentTarget as HTMLInputElement).value)} data-testid="since" />
        </div>
      )}
      <div class="actions">
        <button class="btn" onClick={onCancel}>
          Cancel
        </button>
        <button class="btn btn--primary" onClick={onRead} data-testid="read">
          Read file
        </button>
      </div>
    </section>
  );
}

function Check({ step, onKeep, onSave, onCancel }: { step: Extract<Step, { name: 'check' }>; onKeep: (k: Set<string>) => void; onSave: () => void; onCancel: () => void }) {
  const { plan, keep } = step;
  const perMetric = Object.entries(plan.perMetric).sort((a, b) => b[1] - a[1]);
  const shown = plan.held.slice(0, 100);
  const toggle = (key: string) => {
    const next = new Set(keep);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onKeep(next);
  };
  const adding = plan.add.length + plan.held.filter((h) => h.obs && keep.has(h.key)).length;
  const addingSessions = plan.addSessions.length + plan.held.filter((h) => h.session && keep.has(h.key)).length;
  const addingCheckIns = plan.addCheckIns.length + plan.held.filter((h) => h.checkIn && keep.has(h.key)).length;
  return (
    <>
      <section class="card" data-testid="check">
        <h2>Check</h2>
        <div class="rows">
          <div class="row">
            <span class="label">Records read</span>
            <span class="value">{n(plan.rowsRead)}</span>
          </div>
          <div class="row">
            <span class="label">New values</span>
            <span class="value" data-testid="new-values">{n(plan.add.length)}</span>
          </div>
          {plan.addCheckIns.length > 0 && (
            <div class="row">
              <span class="label">New check-ins</span>
              <span class="value" data-testid="new-checkins">{n(plan.addCheckIns.length)}</span>
            </div>
          )}
          {(plan.addSessions.length > 0 || plan.sessionDuplicates > 0) && (
            <div class="row">
              <span class="label">New workouts</span>
              <span class="value" data-testid="new-sessions">{n(plan.addSessions.length)}</span>
            </div>
          )}
          <div class="row">
            <span class="label">Already stored, skipped</span>
            <span class="value" data-testid="duplicates">{n(plan.duplicates + plan.sessionDuplicates)}</span>
          </div>
          <div class="row">
            <span class="label">Need your decision</span>
            <span class={`pill ${plan.held.length ? 'pill--warn' : 'pill--ok'}`} data-testid="held">
              {n(plan.held.length)}
            </span>
          </div>
        </div>
        {perMetric.length > 0 && (
          <details>
            <summary>New values by measure</summary>
            <div class="rows">
              {perMetric.map(([m, c]) => (
                <div class="row" key={m}>
                  <span class="label">{METRICS[m]?.label ?? m}</span>
                  <span class="value">{n(c)}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>

      {plan.held.length > 0 && (
        <section class="card card--amber">
          <h2>Need your decision</h2>
          <p>Left unticked, a held value is skipped and the stored one stays. Tick Keep to add it.</p>
          <div class="actions">
            <button class="btn" onClick={() => onKeep(new Set(plan.held.map((h) => h.key)))}>
              Keep all
            </button>
            <button class="btn" onClick={() => onKeep(new Set())}>
              Skip all
            </button>
          </div>
          <ul class="held">
            {shown.map((h) => (
              <li key={h.key}>
                <label>
                  <input type="checkbox" checked={keep.has(h.key)} onChange={() => toggle(h.key)} />
                  <span>
                    <b>{heldLabel(h)}</b>
                    <br />
                    {h.reason}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {plan.held.length > shown.length && <p class="small">…and {n(plan.held.length - shown.length)} more; Keep all and Skip all apply to them too.</p>}
        </section>
      )}

      {(plan.skipped.length > 0 || plan.warnings.length > 0 || plan.inFileConflicts > 0) && (
        <section class="card">
          <h2>Left out</h2>
          <ul class="plain">
            {plan.skipped.map((s) => (
              <li key={s.why}>
                {s.what}: {s.why}
              </li>
            ))}
            {plan.inFileConflicts > 0 && <li>{n(plan.inFileConflicts)} values repeated in the file with a different value: the first was used.</li>}
            {plan.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      <div class="actions">
        <button class="btn" onClick={onCancel}>
          Cancel
        </button>
        <button class="btn btn--primary" onClick={onSave} disabled={adding + addingSessions + addingCheckIns === 0} data-testid="save">
          Add {count(adding, 'value')}{addingSessions ? ` and ${count(addingSessions, 'workout')}` : ''}
        </button>
      </div>
    </>
  );
}

function Done({ step, onUndo, onAnother }: { step: Extract<Step, { name: 'done' }>; onUndo: () => Promise<void>; onAnother: () => void }) {
  const { result, plan, undone } = step;
  const [confirm, setConfirm] = useState(false);
  return (
    <section class="card" data-testid="done">
      <h2>{undone ? 'Import undone' : 'Imported'}</h2>
      <p>
        {undone
          ? `Removed the ${count(result.added, 'value')}${result.sessionsAdded ? ` and ${count(result.sessionsAdded, 'workout')}` : ''} imported from ${plan.fileName}.`
          : `Added ${count(result.added, 'value')}${result.sessionsAdded ? ` and ${count(result.sessionsAdded, 'workout')}` : ''} from ${plan.fileName}.`}
      </p>
      <div class="actions">
        {!undone && (
          <button
            class="btn"
            data-testid="undo"
            onClick={() => {
              if (confirm) void onUndo();
              else {
                setConfirm(true);
                setTimeout(() => setConfirm(false), 4000);
              }
            }}
          >
            {confirm ? 'Tap again to undo' : 'Undo this import'}
          </button>
        )}
        <button class="btn" onClick={onAnother}>
          Import another
        </button>
        <a class="btn btn--primary" href="#/markers">
          Done
        </a>
      </div>
    </section>
  );
}

function PastImports() {
  const [rows, setRows] = useState<ImportBatch[] | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const load = () =>
    void personalDb()
      .imports.orderBy('createdAt')
      .reverse()
      .filter((b) => b.kind !== 'form')
      .limit(8)
      .toArray()
      .then(setRows);
  useEffect(load, []);
  if (!rows?.length) return null;
  return (
    <section class="card">
      <h2>Past imports</h2>
      <div class="rows">
        {rows.map((b) => (
          <div class="row" key={b.id}>
            <span class="label">
              {b.fileName}
              <br />
              {b.createdAt.slice(0, 10)} · {count(b.rowsAdded, 'value')}{b.sessionsAdded ? ` · ${count(b.sessionsAdded, 'workout')}` : ''}
            </span>
            {b.undoneAt ? (
              <span class="pill pill--warn">Undone</span>
            ) : (
              <button
                class="btn btn--small"
                onClick={async () => {
                  if (confirming !== b.id) {
                    setConfirming(b.id ?? null);
                    return;
                  }
                  await undoImport(personalDb(), b.id!);
                  setConfirming(null);
                  load();
                }}
              >
                {confirming === b.id ? 'Tap again' : 'Undo'}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
