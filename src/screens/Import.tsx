import { useEffect, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import type { ImportBatch } from '../data/db';
import { personalDb } from '../data/personal';
import { stackChoice, touch } from '../data/settings';
import { pack, packSettled } from '../data/pack-state';
import { stackContext } from '../stack/import-context';
import { METRICS } from '../metrics/registry';
import { commitImport, planImport, undoImport, type HeldItem, type ImportPlan } from '../import/pipeline';
import { parseFile, recogniseFile, type Recognised } from '../import/run';
import { CLOUD_HINT, isUnreadable } from '../import/cloud';
import { downloadText, TEMPLATES } from '../import/templates';
import type { HcState } from '../import/types';
import { HC_EXPORT_SOURCE } from '../import/sources/hc-choice';
import { foundIn, newPart, span, type Found, type NewPart } from '../import/found';
import { quoteDay } from '../import/morning';
import { usableDate } from '../markers/dates';
import { titleCase } from '../ui/title';

type Result = { batchId: number; added: number; sessionsAdded: number; stackAdded: number; heldKept: number; labelled?: number };

type Step =
  | { name: 'choose'; error?: string }
  | { name: 'opening'; fileName: string }
  | { name: 'recognised'; r: Recognised; since: string }
  | { name: 'reading'; r: Recognised; done: number; total: number; unit?: string }
  | { name: 'check'; r: Recognised; plan: ImportPlan; keep: Set<string>; hc?: HcState; found?: Found[]; fresh?: NewPart | null; days?: string | null }
  | { name: 'saving'; plan: ImportPlan }
  | { name: 'done'; plan: ImportPlan; result: Result; undone: boolean };

const STEPS = ['Choose', 'Recognised', 'Check', 'Done'];

/**
 * What the picker offers. A phone greys out anything not listed, so every kind of file
 * the adapters read is here: device exports (ZIP, CSV) and old dashboard pages (HTML).
 */
export const ACCEPT = '.zip,.csv,.html,.htm,application/zip,text/csv,text/html';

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
  if (h.stack) return `${h.stack.product} · from ${h.stack.effectiveDate}`;
  const o = h.obs!;
  return `${METRICS[o.metric]?.label ?? o.metric} · ${when(o.date)}`;
}

export function Import() {
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const idx = stepIndex(step.name);
  /** #/markers/import/dashboard: reached from Import old dashboard (Stack › Audit, Data). */
  const dashboard = subparam.value === 'dashboard';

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
      // Health Connect's export takes each kind from one app, as the sync does: the same choice for both routes.
      const hc = r.adapter.id === HC_EXPORT_SOURCE ? await (await import('../app/hcsync')).exportState() : undefined;
      const parsed = await parseFile(r, { ...(since ? { sessionsSince: since } : {}), ...(hc ? { hc } : {}) }, (done, total, unit) => setStep({ name: 'reading', r, done, total, unit }));
      // Opened straight after start, the pack may still be loading: dose changes need it.
      if (!pack.value) await packSettled;
      const p = pack.value;
      const plan = await planImport(personalDb(), parsed, p ? { stack: stackContext(p, stackChoice.value) } : {});
      // Health Connect's export: what it holds and what is new (1.10.0-alpha.50).
      const days = [...parsed.observations.map((o) => o.date.slice(0, 10)), ...parsed.sessions.map((s) => s.start.slice(0, 10))].sort();
      const hcx = r.adapter.id === HC_EXPORT_SOURCE ? { found: foundIn(parsed), fresh: newPart(plan), days: days.length ? span(days[0]!, days.at(-1)!) : null } : {};
      setStep({ name: 'check', r, plan, keep: new Set(), hc: parsed.hc, ...hcx });
    } catch (err) {
      setStep({ name: 'choose', error: isUnreadable(err) ? `The phone stopped handing over ${r.file.name} part-way. ${CLOUD_HINT}` : err instanceof Error ? err.message : String(err) });
    }
  }

  async function save(plan: ImportPlan, keep: Set<string>, hc?: HcState) {
    setStep({ name: 'saving', plan });
    const result = await commitImport(personalDb(), plan, keep);
    if (hc) await (await import('../app/hcsync')).saveExportState(hc);
    touch();
    setStep({ name: 'done', plan, result, undone: false });
  }

  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Import</h1>
        {dashboard ? (
          <p>
            <a href="#/stack/audit">Stack › Audit</a> › Import old dashboard
          </p>
        ) : (
          <p>
            <a href="#/markers">Markers</a> › Inputs › Import a file
          </p>
        )}
      </header>

      <ol class="stepper" aria-label="Import steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === idx ? 'step' : undefined} class={i < idx ? 'is-done' : ''}>
            {s}
          </li>
        ))}
      </ol>

      {step.name === 'choose' && <Choose dashboard={dashboard} error={step.error} onPick={pick} />}
      {step.name === 'opening' && (
        <section class="card">
          <p>Opening {step.fileName}…</p>
        </section>
      )}
      {step.name === 'recognised' && <RecognisedCard step={step} onSince={(since) => setStep({ ...step, since })} onRead={() => void read(step.r, step.since)} onCancel={() => setStep({ name: 'choose' })} />}
      {step.name === 'reading' && (
        <section class="card" aria-live="polite">
          <h2>Reading {step.r.adapter.label} Export</h2>
          <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={step.total || 1} aria-valuenow={step.done}>
            <span style={{ width: `${step.total ? (100 * step.done) / step.total : 0}%` }} />
          </div>
          <p class="small">{step.total ? `${n(step.done)} of ${n(step.total)} ${step.unit ?? 'files'}` : 'Starting…'}</p>
          {step.r.file.size > 50_000_000 && <p class="small">A large archive: on a phone this can take a minute or more. Keep the app open until it finishes.</p>}
        </section>
      )}
      {step.name === 'check' && <Check step={step} onKeep={(keep) => setStep({ ...step, keep })} onSave={() => void save(step.plan, step.keep, step.hc)} onCancel={() => setStep({ name: 'choose' })} />}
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
            touch();
            setStep({ ...step, undone: true });
          }}
          onAnother={() => setStep({ name: 'choose' })}
          dashboard={dashboard}
        />
      )}
    </main>
  );
}

function Choose({ dashboard, error, onPick }: { dashboard: boolean; error?: string; onPick: (e: Event) => void }) {
  const picker = (label: string) => (
    <label class="btn btn--primary btn--block file-pick">
      {label}
      <input type="file" accept={ACCEPT} onChange={onPick} data-testid="import-file" />
    </label>
  );
  const shown = error && (
    <p class="error" role="alert">
      {error}
    </p>
  );
  if (dashboard)
    return (
      <>
        <section class="card">
          <h2>Choose the Dashboard Page</h2>
          <p>
            The .html file of your BioAge dashboard or of the June Metabolic Intelligence dashboard. It is read on this device: nothing is uploaded, and none of the page’s code runs.
          </p>
          <p class="small">
            Copy the original .html file to the phone (by cable, email or a cloud drive, then download it). A page re-saved from a browser (.mhtml, .webarchive or PDF) can’t be read.
          </p>
          {picker('Choose the page')}
          {shown}
        </section>
        <p class="small linkrow">
          <a href="#/markers/import">Importing Withings, Polar or a check-in CSV instead ›</a>
        </p>
        <PastImports />
      </>
    );
  return (
    <>
      <section class="card">
        <h2>Choose a File</h2>
        <p>
          The export ZIP that Withings or Polar emailed you, Health Connect’s export ZIP, one Withings CSV, a CSV made from one of the templates below, or one of your old dashboard pages (.html). It is read on this device; nothing is uploaded.
        </p>
        <p class="small">Choose a copy saved on this phone. A file still only in iCloud Drive or Google Drive has to be downloaded first.</p>
        {picker('Choose file')}
        {shown}
      </section>
      <Templates />
      <PastImports />
    </>
  );
}

/** Download buttons for every CSV template. */
export function Templates() {
  return (
    <section class="card" id="templates">
      <h2>CSV Templates</h2>
      <p class="small">One header row, ISO dates (YYYY-MM-DD), dot decimals. Blank cells stay blank; the EXAMPLE row is skipped.</p>
      <div class="rows">
        {TEMPLATES.map((t) => (
          <div class="row row--tall" key={t.file}>
            <span class="label">
              <b>{t.title}</b>
              <br />
              <span class="small">{t.note}</span>
            </span>
            <button class="btn btn--small" onClick={() => downloadText(t.file, t.csv())} data-testid={t.file === 'polar_daily.csv' ? 'template' : `template-${t.file}`}>
              {t.file}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function RecognisedCard({ step, onSince, onRead, onCancel }: { step: Extract<Step, { name: 'recognised' }>; onSince: (s: string) => void; onRead: () => void; onCancel: () => void }) {
  const { r } = step;
  const range = r.summary.sessions;
  return (
    <section class="card">
      <h2 data-testid="recognised">Recognised: {titleCase(r.summary.title ?? (r.adapter.id === 'morning' ? r.adapter.label : `${r.adapter.label} export`))}</h2>
      <p class="small">
        {r.file.name} · {r.src.kind === 'zip' ? `${count(r.src.names.length, 'file')} inside` : /\.html?$/i.test(r.file.name) ? 'web page' : 'CSV'}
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
  const addingStack = plan.addStack.length + plan.held.filter((h) => h.stack && keep.has(h.key)).length;
  const snapshots = plan.addSnapshots.length;
  // Stored Polar workouts that get Polar's physical settings or Muscle Load (1.10.0-alpha.35) without another change.
  const labels = plan.labelSessions?.length ?? 0;
  const synced = plan.replaceValues.length;
  return (
    <>
      {step.found && <HcFound step={step} />}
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
          {plan.addSnapshots.length > 0 && (
            <div class="row">
              <span class="label">Dashboard snapshot</span>
              <span class="value" data-testid="new-snapshot">
                new
              </span>
            </div>
          )}
          {plan.addCheckIns.length > 0 && (
            <div class="row">
              <span class="label">New check-ins</span>
              <span class="value" data-testid="new-checkins">{n(plan.addCheckIns.length)}</span>
            </div>
          )}
          {plan.addStack.length > 0 && (
            <div class="row">
              <span class="label">New dose changes</span>
              <span class="value" data-testid="new-stack">{n(plan.addStack.length)}</span>
            </div>
          )}
          {(plan.addSessions.length > 0 || plan.sessionDuplicates > 0) && (
            <div class="row">
              <span class="label">New workouts</span>
              <span class="value" data-testid="new-sessions">{n(plan.addSessions.length)}</span>
            </div>
          )}
          {(plan.replaceSessions.length > 0 || synced > 0) && (
            <div class="row">
              <span class="label">Replace what the sync stored</span>
              <span class="value value--wrap" data-testid="replaces">
                {[
                  plan.replaceSessions.length ? count(plan.replaceSessions.length, 'workout') : '',
                  synced ? count(synced, 'sleep value') : ''
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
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
          <h2>Need Your Decision</h2>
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
          <h2>Left Out</h2>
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
        <button class="btn btn--primary" onClick={onSave} disabled={adding + addingSessions + addingCheckIns + addingStack + snapshots + labels === 0} data-testid="save">
          {labels && adding + addingSessions + addingCheckIns + addingStack + snapshots === 0 ? `Add Polar’s settings to ${count(labels, 'workout')}` : snapshots ? (adding ? `Keep the snapshot and add ${count(adding, 'value')}` : 'Keep the snapshot') : addingStack && !adding ? `Add ${count(addingStack, 'dose change')}` : <>Add {count(adding, 'value')}{addingSessions ? ` and ${count(addingSessions, 'workout')}` : ''}</>}
        </button>
      </div>
    </>
  );
}

/** Health Connect's export (board 121): what it holds, and what this import adds. */
function HcFound({ step }: { step: Extract<Step, { name: 'check' }> }) {
  const f = step.fresh;
  return (
    <>
      <section class="card" data-testid="hcx-found">
        <h2>Found</h2>
        <p class="small">{step.r.file.name}{step.days ? ` · ${step.days}` : ''}</p>
        <div class="rows">
          {step.found!.map((x) => (
            <div class="row row--tall" key={x.what}>
              <span class="label"><b>{x.what}</b> · {x.detail}</span>
              <span class="value" aria-hidden="true">✓</span>
            </div>
          ))}
        </div>
      </section>
      <section class="card" data-testid="hcx-new">
        <span class="eyebrow">New since your last import</span>
        {f ? (
          <p>
            <b>{f.words}</b>{f.when ? ` (${f.when})` : ''}.
          </p>
        ) : (
          <p>Nothing new: everything in this export is already here.</p>
        )}
      </section>
    </>
  );
}

function Done({ step, onUndo, onAnother, dashboard }: { step: Extract<Step, { name: 'done' }>; onUndo: () => Promise<void>; onAnother: () => void; dashboard: boolean }) {
  const { result, plan, undone } = step;
  const [confirm, setConfirm] = useState(false);
  const audit = !undone && plan.addSnapshots.some((s) => s.kind === 'bioage');
  return (
    <section class="card" data-testid="done">
      <h2>{undone ? 'Import Undone' : 'Imported'}</h2>
      <p>
        {result.stackAdded && !result.added
          ? undone
            ? `Removed the ${count(result.stackAdded, 'dose change')} imported from ${plan.fileName}.`
            : `Added ${count(result.stackAdded, 'dose change')} from ${plan.fileName}. The Stack and Today use them from their dates.`
          : undone
          ? `Removed the ${count(result.added, 'value')}${result.sessionsAdded ? ` and ${count(result.sessionsAdded, 'workout')}` : ''} imported from ${plan.fileName}.`
          : plan.addSnapshots.length
            ? `Kept a snapshot of ${plan.fileName}${result.added ? ` and added ${count(result.added, 'value')}` : ''} on this device.`
            : `Added ${count(result.added, 'value')}${result.sessionsAdded ? ` and ${count(result.sessionsAdded, 'workout')}` : ''} from ${plan.fileName}.`}
        {!undone && (result.labelled ?? 0) > 0 && ` Polar’s physical settings and Muscle Load joined ${count(result.labelled ?? 0, 'stored workout')}.`}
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
        {audit ? (
          <a class="btn btn--primary" href="#/stack/audit" data-testid="see-audit">
            See the audit
          </a>
        ) : (
          <a class="btn btn--primary" href={dashboard ? '#/stack/audit' : '#/markers'}>
            Done
          </a>
        )}
      </div>
    </section>
  );
}

/**
 * Values stored with a date that is not a real day (taken in before 1.10.0-alpha.24 checked them, such as a DEXA scan
 * dated 2026-15-12), by import. The screens leave them out; Past imports says which import to undo.
 */
type Unreal = Map<number, { n: number; dates: string[] }>;

async function unrealByBatch(): Promise<Unreal> {
  const db = personalDb();
  const found = new Map<number, { n: number; dates: Set<string> }>();
  const add = (r: { date: string; batchId?: number }) => {
    if (r.batchId === undefined || usableDate(r.date)) return;
    const f = found.get(r.batchId) ?? { n: 0, dates: new Set<string>() };
    f.n += 1;
    f.dates.add(r.date.slice(0, 10));
    found.set(r.batchId, f);
  };
  await db.markerLogs.each(add);
  await db.checkIns.each(add);
  return new Map([...found].map(([id, f]) => [id, { n: f.n, dates: [...f.dates] }]));
}

function PastImports() {
  const [rows, setRows] = useState<ImportBatch[] | null>(null);
  const [unreal, setUnreal] = useState<Unreal>(new Map());
  const [confirming, setConfirming] = useState<number | null>(null);
  const load = () =>
    void (async () => {
      const db = personalDb();
      const recent = await db.imports.orderBy('createdAt').reverse().filter((b) => b.kind !== 'form').limit(8).toArray();
      const found = await unrealByBatch();
      // An import holding such values stays listed however old it is, so it can be undone.
      const shown = new Set(recent.map((b) => b.id));
      const older = (await db.imports.bulkGet([...found.keys()].filter((id) => !shown.has(id))))
        .filter((b): b is ImportBatch => !!b && !b.undoneAt)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setUnreal(found);
      setRows([...recent, ...older]);
    })();
  useEffect(load, []);
  if (!rows?.length) return null;
  return (
    <section class="card">
      <h2>Past Imports</h2>
      <div class="rows">
        {rows.map((b) => (
          <div class={b.id != null && unreal.has(b.id) ? 'row row--tall' : 'row'} key={b.id}>
            <span class="label">
              {b.fileName}
              <br />
              {b.createdAt.slice(0, 10)} · {count(b.rowsAdded, 'value')}{b.sessionsAdded ? ` · ${count(b.sessionsAdded, 'workout')}` : ''}
              {b.id != null && unreal.has(b.id) ? (
                <>
                  <br />
                  <span class="small small--warn" data-testid="unreal-dates">
                    {count(unreal.get(b.id)!.n, 'value')} with a date that is not a real date ({unreal.get(b.id)!.dates.slice(0, 3).map(quoteDay).join('; ')}),
                    left out of every screen. Undo this import, then import the file again with the date fixed.
                  </span>
                </>
              ) : null}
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
                  touch();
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
