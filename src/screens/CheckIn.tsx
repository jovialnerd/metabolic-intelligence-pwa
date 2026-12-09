import { useEffect, useState } from 'preact/hooks';
import { personalDb } from '../data/personal';
import { buildMorning, MORNING_SOURCE, RECHARGE_LEVELS, TEMPLATE_FIELDS } from '../import/morning';
import { hoursMinutes, loadMorning } from '../import/morning-store';
import { commitImport, planImport, undoImport, type HeldItem, type ImportPlan } from '../import/pipeline';
import { metric } from '../metrics/registry';
import type { ParsedImport } from '../import/types';

/** Local date as YYYY-MM-DD. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Raw = Record<string, string>;

const SCALES = [
  { metric: 'soreness', label: 'Muscle soreness', low: '1 none', high: '5 severe' },
  { metric: 'joints', label: 'Knees, shoulders, Achilles', low: '1 none', high: '5 severe' },
  { metric: 'energy', label: 'Energy', low: '1 flat', high: '5 high' }
];

const NUMBER_FIELDS: { metric: string; label: string; unit: string; hint?: string; signed?: boolean }[] = [
  { metric: 'ans_charge', label: 'ANS charge', unit: '', hint: '−10 to +10', signed: true },
  { metric: 'hrv_rmssd_night', label: 'HRV', unit: 'ms' },
  { metric: 'hr_night', label: 'Heart rate', unit: 'bpm' },
  { metric: 'breathing_rate_night', label: 'Breathing rate', unit: '/min' },
  { metric: 'sleep_score', label: 'Sleep score', unit: '' }
];

function toRaw(values: Record<string, number>): Raw {
  const raw: Raw = {};
  for (const [id, v] of Object.entries(values)) {
    if (id === 'sleep_duration') {
      const { h, m } = hoursMinutes(v);
      raw.sleep_h = String(h);
      raw.sleep_m = String(m);
    } else {
      const m = metric(id);
      const step = m.step ?? 10 ** -m.decimals;
      raw[id] = String(Number((Math.round(v / step) * step).toFixed(m.decimals)));
    }
  }
  return raw;
}

type Status =
  | { name: 'editing'; errors?: Record<string, string>; message?: string }
  | { name: 'confirm'; plan: ImportPlan; outOfRange: HeldItem[] }
  | { name: 'saved'; batchId: number; added: number; undone: boolean };

export function CheckIn() {
  const [date, setDate] = useState(localDay());
  const [raw, setRaw] = useState<Raw>({});
  const [note, setNote] = useState('');
  const [existed, setExisted] = useState(false);
  const [status, setStatus] = useState<Status>({ name: 'editing' });
  // The form shows only once that morning's stored values are loaded, so a late load
  // can never overwrite what the user has started typing.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLoadedFor(null);
    void loadMorning(personalDb(), date).then((m) => {
      if (!live) return;
      setRaw(toRaw(m.values));
      setNote(m.note ?? '');
      setExisted(m.exists);
      setStatus({ name: 'editing' });
      setLoadedFor(date);
    });
    return () => {
      live = false;
    };
  }, [date]);

  const set = (k: string, v: string) => setRaw((r) => ({ ...r, [k]: v }));

  async function save(confirmed?: ImportPlan) {
    const db = personalDb();
    let plan = confirmed;
    if (!plan) {
      const values = TEMPLATE_FIELDS.map((f) => {
        if (f.metric !== 'sleep_duration') return { metric: f.metric, raw: raw[f.metric] ?? '', unit: f.csv[0]![1] };
        const h = (raw.sleep_h ?? '').trim();
        const m = (raw.sleep_m ?? '').trim();
        if (h === '' && m === '') return { metric: f.metric, raw: '', unit: 'min' };
        const hn = h === '' ? 0 : Number(h.replace(',', '.'));
        const mn = m === '' ? 0 : Number(m.replace(',', '.'));
        return { metric: f.metric, raw: Number.isFinite(hn) && Number.isFinite(mn) ? String(hn * 60 + mn) : `${h} h ${m} min`, unit: 'min' };
      });
      const built = buildMorning(date, values, note, { decimalComma: true });
      if (Object.keys(built.errors).length) {
        setStatus({ name: 'editing', errors: built.errors });
        return;
      }
      if (!built.observations.length && !built.checkIn.note) {
        setStatus({ name: 'editing', message: 'Enter at least one value or a note.' });
        return;
      }
      const parsed: ParsedImport = {
        source: MORNING_SOURCE,
        sourceLabel: 'Morning check-in',
        fileName: `Morning check-in ${date} (typed)`,
        rowsRead: 1,
        observations: built.observations,
        sessions: [],
        checkIns: [built.checkIn],
        skipped: [],
        warnings: []
      };
      plan = await planImport(db, parsed);
      const outOfRange = plan.held.filter((h) => h.kind === 'out_of_range');
      if (outOfRange.length) {
        setStatus({ name: 'confirm', plan, outOfRange });
        return;
      }
    }
    // Saving the form is the user's decision: changed values replace the stored ones, and
    // values outside the usual range were confirmed on the previous step.
    const keep = new Set(plan.held.map((h) => h.key));
    if (plan.add.length + plan.addCheckIns.length + keep.size === 0) {
      setStatus({ name: 'editing', message: 'Nothing changed: these values are already saved.' });
      return;
    }
    const res = await commitImport(db, plan, keep, 'form');
    setStatus({ name: 'saved', batchId: res.batchId, added: res.added, undone: false });
  }

  if (status.name === 'saved') {
    return (
      <main class="screen">
        <header class="screen-head">
          <h1>Morning check-in</h1>
          <p>{date}</p>
        </header>
        <section class="card" data-testid="checkin-saved">
          <h2>{status.undone ? 'Check-in undone' : 'Saved'}</h2>
          <p>{status.undone ? 'The values saved just now were removed; anything stored before is back.' : `${status.added} value${status.added === 1 ? '' : 's'} saved for ${date}.`}</p>
          <div class="actions">
            {!status.undone && (
              <button
                class="btn"
                onClick={async () => {
                  await undoImport(personalDb(), status.batchId);
                  setStatus({ ...status, undone: true });
                }}
              >
                Undo
              </button>
            )}
            <a class="btn btn--primary" href="#/today">
              Back to Today
            </a>
          </div>
        </section>
      </main>
    );
  }

  if (loadedFor !== date) {
    return (
      <main class="screen">
        <header class="screen-head">
          <h1>Morning check-in</h1>
          <p>{date}</p>
        </header>
        <section class="card">
          <p>Loading…</p>
        </section>
      </main>
    );
  }

  const errors = status.name === 'editing' ? (status.errors ?? {}) : {};
  const recharge = raw.nightly_recharge_status ? Number(raw.nightly_recharge_status) : null;

  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Morning check-in</h1>
        <p>
          <a href="#/today">Today</a> › {existed ? 'edit this morning' : 'new'} · about 60 seconds
        </p>
      </header>
      <div class="linkrow">
        <a href="#/markers/import">Paste CSV</a>
        <a href="#/markers/import">Weigh-in (Withings)</a>
      </div>

      <section class="card">
        <label class="field">
          <span>Morning of</span>
          <input type="date" value={date} max={localDay()} onInput={(e) => (e.currentTarget as HTMLInputElement).value && setDate((e.currentTarget as HTMLInputElement).value)} data-testid="checkin-date" />
        </label>
      </section>

      <section class="card">
        <h2>From the Polar app</h2>
        <p class="small">Nightly Recharge and sleep, as Polar Flow shows them this morning. Leave a box empty if you don’t have it.</p>
        <div class="field">
          <span>Nightly Recharge</span>
          <div class="choice choice--6" role="group" aria-label="Nightly Recharge">
            {RECHARGE_LEVELS.map((l, i) => (
              <button key={l} type="button" aria-pressed={recharge === i + 1} onClick={() => set('nightly_recharge_status', recharge === i + 1 ? '' : String(i + 1))}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div class="grid2">
          {NUMBER_FIELDS.map((f) => (
            <label class="field" key={f.metric}>
              <span>
                {f.label}
                {f.unit && <em> {f.unit}</em>}
              </span>
              {f.signed ? (
                // type=number: the phone keypad then has a minus sign.
                <input type="number" step="0.1" min="-10" max="10" placeholder={f.hint ?? ''} value={raw[f.metric] ?? ''} onInput={(e) => set(f.metric, e.currentTarget.value)} data-testid={`in-${f.metric}`} />
              ) : (
                <input type="text" inputMode="decimal" placeholder={f.hint ?? ''} value={raw[f.metric] ?? ''} onInput={(e) => set(f.metric, e.currentTarget.value)} data-testid={`in-${f.metric}`} />
              )}
            </label>
          ))}
          <div class="field">
            <span>Sleep time</span>
            <div class="hm">
              <input type="text" inputMode="numeric" aria-label="Sleep hours" value={raw.sleep_h ?? ''} onInput={(e) => set('sleep_h', (e.currentTarget as HTMLInputElement).value)} data-testid="in-sleep-h" />
              <em>h</em>
              <input type="text" inputMode="numeric" aria-label="Sleep minutes" value={raw.sleep_m ?? ''} onInput={(e) => set('sleep_m', (e.currentTarget as HTMLInputElement).value)} data-testid="in-sleep-m" />
              <em>min</em>
            </div>
          </div>
        </div>
      </section>

      <section class="card">
        <h2>How you feel</h2>
        {SCALES.map((sc) => {
          const cur = raw[sc.metric] ? Number(raw[sc.metric]) : null;
          return (
            <div class="field" key={sc.metric}>
              <span>{sc.label}</span>
              <div class="choice" role="group" aria-label={`${sc.label}, 1 to 5`}>
                {[1, 2, 3, 4, 5].map((v) => (
                  <button key={v} type="button" aria-pressed={cur === v} onClick={() => set(sc.metric, cur === v ? '' : String(v))}>
                    {v}
                  </button>
                ))}
              </div>
              <div class="ends">
                <span>{sc.low}</span>
                <span>{sc.high}</span>
              </div>
            </div>
          );
        })}
        <label class="field">
          <span>Note</span>
          <textarea rows={2} value={note} onInput={(e) => setNote((e.currentTarget as HTMLTextAreaElement).value)} placeholder="Knee, travel, a late match…" data-testid="in-note" />
        </label>
      </section>

      <p class="small">
        Rule: HRV inside its 7-day band and overnight heart rate no more than 5 bpm over your baseline. Two red mornings in a row suggest a deload. Today shows the result after you save.
      </p>

      {Object.keys(errors).length > 0 && (
        <section class="card card--amber" role="alert">
          <h2>Check these</h2>
          <ul class="plain">
            {Object.entries(errors).map(([k, v]) => (
              <li key={k}>
                {k}: {v}
              </li>
            ))}
          </ul>
        </section>
      )}
      {status.name === 'editing' && status.message && (
        <p class="small" role="status">
          {status.message}
        </p>
      )}
      {status.name === 'confirm' && (
        <section class="card card--amber" role="alert">
          <h2>Unusual values</h2>
          <ul class="plain">
            {status.outOfRange.map((h) => (
              <li key={h.key}>{h.reason}</li>
            ))}
          </ul>
          <div class="actions">
            <button class="btn" onClick={() => setStatus({ name: 'editing' })}>
              Fix
            </button>
            <button class="btn btn--primary" onClick={() => void save(status.plan)}>
              Save anyway
            </button>
          </div>
        </section>
      )}

      {status.name !== 'confirm' && (
        <div class="actions">
          <a class="btn" href="#/today">
            Cancel
          </a>
          <button class="btn btn--primary" onClick={() => void save()} data-testid="checkin-save">
            Save check-in
          </button>
        </div>
      )}
      <p class="small">
        Prefer a spreadsheet? <a href="#/markers/import">Import a morning CSV</a> made from the template.
      </p>
    </main>
  );
}
