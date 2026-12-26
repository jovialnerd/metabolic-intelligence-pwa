import './hero.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import { personalDb } from '../data/personal';
import { getSetting, setSetting, touch } from '../data/settings';
import { TRAVEL_KEY, type TravelLog } from '../today/travel';
import { buildMorning, MORNING_SOURCE, RECHARGE_LEVELS, TEMPLATE_FIELDS } from '../import/morning';
import { hoursMinutes, loadMorning } from '../import/morning-store';
import { commitImport, planImport, undoImport, type HeldItem, type ImportPlan } from '../import/pipeline';
import { metric, toCanonical } from '../metrics/registry';
import type { Observation, ParsedImport } from '../import/types';
import { liveRows } from '../import/pipeline';
import { setup } from '../setup/setup';
import { setupDay } from '../setup/rules';
import { adviceFor, levelOf, SYMPTOMS, TALK_LEVELS, withJoints } from '../today/symptoms';
import { daysToUsual, usualOf } from '../today/usual';
import { localDay } from '../ui/day';
import './inputs.css';


type Raw = Record<string, string>;

// Energy first (design board 78, 1.10.0-alpha.31); stress and "your usual" under each (board 105, 1.10.0-alpha.36).
const SCALES = [
  { metric: 'energy', label: 'Energy', low: '1 flat', high: '5 high' },
  { metric: 'soreness', label: 'Muscle soreness', low: '1 none', high: '5 severe' },
  { metric: 'joints', label: 'Knees, shoulders, Achilles', low: '1 none', high: '5 severe' },
  { metric: 'stress', label: 'Stress', low: '1 calm', high: '5 high' }
];

type Usual = Record<string, { v: number | null; need: number }>;

/** Monday (1) and Thursday (4) are test days for tests with several tries, after the first week (board 105). */
const TEST_DAYS = [1, 4];
const weekday = (d: string) => new Date(`${d}T12:00:00`).getDay();
const nextTestDay = (d: string) => (TEST_DAYS.some((w) => w > weekday(d)) && weekday(d) !== 0 ? 'Thursday' : 'Monday');
const fmtTry = (v: number) => String(Number(v.toFixed(2)));

type QuickTestModule = typeof import('./QuickTest');
let quickTestModule: Promise<QuickTestModule> | null = null;
const loadQuickTest = () => (quickTestModule ??= import('./QuickTest'));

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
  // From Why this status › Add a Note (1.10.0-alpha.40): the note field takes the focus once.
  const noteFocused = useRef(false);
  const [existed, setExisted] = useState(false);
  const [status, setStatus] = useState<Status>({ name: 'editing' });
  // The form shows only once that morning's stored values are loaded, so a late load
  // can never overwrite what the user has started typing.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  // The quick test picked by onboarding's answers (board 78), for a setup made by onboarding; its part loads with its styles.
  const st = setup.value;
  const [qt, setQt] = useState<QuickTestModule | null>(null);
  const qplan = qt && st && !st.kept && !(st.picks.length > 0 && st.picks.every((g) => g === 'coach')) ? qt.planOf(st) : null;
  const [tries, setTries] = useState<string[]>([]);
  const [testHistory, setTestHistory] = useState<{ days: string[]; best: number | null }>({ days: [], best: null });
  const [testAnyway, setTestAnyway] = useState(false);
  const [usual, setUsual] = useState<Usual>({});
  // "Feeling unwell?" (board 105): undefined until answered.
  const [unwell, setUnwell] = useState<boolean | undefined>(undefined);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  useEffect(() => {
    void loadQuickTest().then(setQt);
  }, []);

  useEffect(() => {
    if (!qt) return;
    let live = true;
    setLoadedFor(null);
    const db = personalDb();
    const test = qplan?.test;
    const scaleRows = Promise.all(SCALES.map((sc) => db.markerLogs.where('metric').equals(sc.metric).toArray().then((rs) => liveRows(rs).filter((r) => r.source === 'self'))));
    const avgRows = test?.avg ? db.markerLogs.where('[metric+date]').equals([test.avg, date]).toArray().then(liveRows) : Promise.resolve([]);
    void Promise.all([loadMorning(db, date), test ? db.markerLogs.where('metric').equals(test.metric).toArray().then(liveRows) : Promise.resolve([]), scaleRows, avgRows]).then(([m, testRows, scales, avgs]) => {
      if (!live) return;
      setRaw(toRaw(m.values));
      setNote(m.note ?? '');
      setUnwell(m.unwell);
      setSymptoms(m.symptoms ?? []);
      setTestAnyway(false);
      setUsual(Object.fromEntries(SCALES.map((sc, i) => [sc.metric, { v: usualOf(scales[i]!, date), need: daysToUsual(scales[i]!, date) }])));
      setExisted(m.exists || testRows.some((r) => r.date.slice(0, 10) === date && r.source === 'self'));
      if (test) {
        const mine = testRows.filter((r) => r.date.slice(0, 10) === date && r.source === 'self').sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
        const f = test.typed === metric(test.metric).unit ? 1 : (metric(test.metric).units?.[test.typed] ?? 1);
        // The tries themselves are kept with the average (1.10.0-alpha.36), so an edit shows all of them.
        const avg = avgs.filter((r) => r.source === 'self').sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
        const kept = typeof avg?.originalValue === 'string' ? avg.originalValue.split(';') : null;
        setTries(kept && kept.length === test.fields.length ? kept : mine ? [String(Number((mine.value / f).toFixed(2)))] : []);
        const vals = testRows.filter((r) => r.date.slice(0, 10) !== date).map((r) => r.value);
        setTestHistory({ days: [...new Set(testRows.map((r) => r.date.slice(0, 10)))].sort(), best: vals.length ? (test.higher ? Math.max(...vals) : Math.min(...vals)) : null });
      }
      setStatus({ name: 'editing' });
      setLoadedFor(date);
    });
    return () => {
      live = false;
    };
  }, [date, qt, qplan?.test.id]);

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
      const built = buildMorning(date, values, note, { decimalComma: true, ...(unwell !== undefined ? { unwell, symptoms } : {}) });
      const test = qplan ? qplan.test : null;
      const mod: QuickTestModule | null = qt;
      if (test && mod) {
        // The quick test: the best of the tries typed is saved, in the metric's own unit (a jump in cm is stored in m).
        const nums = tries.map(mod.typedNumber);
        if (nums.some((n) => n !== null && !(Number.isFinite(n) && n > 0))) built.errors[test.title] = 'type each try as a number, or leave the box empty';
        else {
          const typed = nums.filter((n): n is number => n !== null);
          const best = (test.higher ? Math.max : Math.min)(...typed);
          if (Number.isFinite(best)) {
            const m = metric(test.metric);
            const obs: Observation = { metric: test.metric, date, value: toCanonical(test.metric, best, test.typed), unit: m.unit, originalValue: String(best), originalUnit: test.typed, source: 'self', tier: 'F' };
            built.observations.push(obs);
          }
          // The average of all the tries (1.10.0-alpha.36), with the tries kept as typed.
          if (test.avg && typed.length === test.fields.length && typed.length > 1) {
            const avg = typed.reduce((a, b) => a + b, 0) / typed.length;
            built.observations.push({ metric: test.avg, date, value: toCanonical(test.avg, Number(avg.toFixed(2)), test.typed), unit: metric(test.avg).unit, originalValue: typed.map(fmtTry).join(';'), originalUnit: test.typed, source: 'self', tier: 'F' });
          }
        }
      }
      if (Object.keys(built.errors).length) {
        setStatus({ name: 'editing', errors: built.errors });
        return;
      }
      if (!built.observations.length && !built.checkIn.note && built.checkIn.unwell === undefined) {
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
    // Screens that share reads (Health Score, My Focus) load again, as after every other save (1.10.0-alpha.31).
    touch();
    setStatus({ name: 'saved', batchId: res.batchId, added: res.added, undone: false });
    // A symptom that needs a person opens the talk-to-someone screen straight away (board 113, 1.10.0-alpha.36).
    const j = Number((raw.joints ?? '').replace(',', '.'));
    const lv = levelOf(unwell, withJoints(symptoms, raw.joints?.trim() && Number.isFinite(j) ? j : undefined));
    if (lv && TALK_LEVELS.includes(lv) && date === localDay()) location.hash = '#/today/talk';
  }

  const level = levelOf(unwell, symptoms);
  const savedLevel = level ?? 'none';
  const multi = !!qplan && qplan.test.fields.length > 1;
  const testSaved = tries.some((t) => t.trim() !== '');
  const testDay = !multi || setupDay(st, date) !== null || TEST_DAYS.includes(weekday(date)) || testSaved || testAnyway;

  if (status.name === 'saved') {
    return (
      <main class="screen">
        <header class="screen-head">
          <h1>Morning check-in</h1>
          <p>{date}</p>
        </header>
        <section class="card" data-testid="checkin-saved">
          <h2>{status.undone ? 'Check-In Undone' : 'Saved'}</h2>
          <p>{status.undone ? 'The values saved just now were removed; anything stored before is back.' : `${status.added} value${status.added === 1 ? '' : 's'} saved for ${date}.`}</p>
          {!status.undone && savedLevel && savedLevel !== 'none' && (
            <p class={TALK_LEVELS.includes(savedLevel) ? 'alertbox' : 'small'} data-testid="checkin-unwell-advice">
              {adviceFor(savedLevel)}
              {TALK_LEVELS.includes(savedLevel) && <> <a href="#/today/talk">Talk to someone ›</a></>}
            </p>
          )}
          <div class="actions">
            {!status.undone && (
              <button
                class="btn"
                onClick={async () => {
                  await undoImport(personalDb(), status.batchId);
                  touch();
                  setStatus({ ...status, undone: true });
                }}
              >
                Undo
              </button>
            )}
            <a class="btn btn--primary" href="#/today" data-testid="checkin-morning">
              See My Briefing ›
            </a>
          </div>
        </section>
      </main>
    );
  }

  if (loadedFor !== date || !qt) {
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
          <a href="#/today">Today</a> › {existed ? 'edit this morning' : 'new'} · about {qplan && testDay ? '2 minutes' : '45 seconds'}
        </p>
      </header>

      <section class="card">
        <label class="field">
          <span>Morning of</span>
          <input type="date" value={date} max={localDay()} onInput={(e) => (e.currentTarget as HTMLInputElement).value && setDate((e.currentTarget as HTMLInputElement).value)} data-testid="checkin-date" />
        </label>
      </section>

      {qplan && qt && !testDay && (
        <section class="card" data-testid="quick-test-off">
          <div class="card__head">
            <h2>{qplan.test.title}</h2>
            <span class="pill pill--grey">Next: {nextTestDay(date)}</span>
          </div>
          <p class="small">Test days are Monday and Thursday, so the mornings compare.</p>
          <button type="button" class="btn btn--small btn--soft" onClick={() => setTestAnyway(true)} data-testid="qt-anyway">Do It Today</button>
        </section>
      )}

      {qplan && qt && testDay && (
        <qt.QuickTestCard
          plan={qplan}
          tries={tries}
          setTry={(i, v) => setTries((t) => { const n = t.slice(); n[i] = v; return n; })}
          storedBest={testHistory.best}
          morning={testHistory.days.includes(date) ? testHistory.days.indexOf(date) + 1 : testHistory.days.filter((d) => d < date).length + 1}
        />
      )}

      <section class="card">
        <h2>How You Feel</h2>
        <p class="small">Against your own usual, not anyone else’s.</p>
        {SCALES.map((sc) => {
          const cur = raw[sc.metric] ? Number(raw[sc.metric]) : null;
          const u = usual[sc.metric];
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
                <span data-testid={`usual-${sc.metric}`}>{u?.v != null ? <>Your usual <b>{Math.round(u.v)}</b></> : u ? `Your usual in ${u.need} more ${u.need === 1 ? 'morning' : 'mornings'}` : ''}</span>
                <span>{sc.high}</span>
              </div>
            </div>
          );
        })}
        <label class="field">
          <span>Note</span>
          <textarea rows={2} value={note} onInput={(e) => setNote((e.currentTarget as HTMLTextAreaElement).value)} placeholder="Knee, travel, a late match…" data-testid="in-note" ref={(el) => { if (el && subparam.value === 'note' && document.activeElement !== el && !noteFocused.current) { noteFocused.current = true; el.focus(); el.scrollIntoView({ block: 'center' }); } }} />
        </label>
      </section>

      <section class="card" data-testid="unwell">
        <h2>Feeling Unwell?</h2>
        <div class="choice choice--2" role="group" aria-label="Feeling unwell">
          <button type="button" aria-pressed={unwell === false} onClick={() => { setUnwell(unwell === false ? undefined : false); setSymptoms([]); }} data-testid="unwell-no">No</button>
          <button type="button" aria-pressed={unwell === true} onClick={() => setUnwell(unwell === true ? undefined : true)} data-testid="unwell-yes">Yes</button>
        </div>
        {unwell && (
          <>
            <p class="small" style={{ margin: '10px 0 0' }}>Tap what fits. The dashed ones open a screen that points you to a person.</p>
            <div class="symptoms" role="group" aria-label="What fits">
              {SYMPTOMS.map((sy) => {
                const on = symptoms.includes(sy.id);
                return (
                  <button key={sy.id} type="button" class={TALK_LEVELS.includes(sy.level) ? 'symptom--talk' : undefined} aria-pressed={on} onClick={() => setSymptoms((xs) => (on ? xs.filter((x) => x !== sy.id) : [...xs, sy.id]))} data-testid={`sym-${sy.id}`}>
                    {sy.label}
                  </button>
                );
              })}
            </div>
            {level && (
              <p class={TALK_LEVELS.includes(level) ? 'alertbox' : 'small'} style={{ marginTop: '10px' }} data-testid="unwell-advice">
                {adviceFor(level)}
                {TALK_LEVELS.includes(level) ? ' After you save, a screen points you to a person.' : ''}
              </p>
            )}
          </>
        )}
      </section>

      <TravelCard date={date} />

      <section class="card">
        <h2>From the Polar App</h2>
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

      {qt && <qt.YesterdayCard date={date} />}

      <p class="small">
        Rule: HRV inside its 7-day band and overnight heart rate no more than 5 bpm over your baseline. Two red mornings in a row suggest a deload. Today shows the result after you save.
      </p>

      {Object.keys(errors).length > 0 && (
        <section class="card card--amber" role="alert">
          <h2>Check These</h2>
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
          <h2>Unusual Values</h2>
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
          <button class="btn btn--primary uxcta" onClick={() => void save()} data-testid="checkin-save">
            Save and See My Briefing ›
          </button>
        </div>
      )}
      <p class="small">
        Prefer a spreadsheet? <a href="#/markers/import">Import a morning CSV</a> made from the template.
      </p>
    </main>
  );
}

/** Time zones crossed since yesterday (1.10.0-alpha.40): saved as you choose, for the travel guardrail. */
function TravelCard({ date }: { date: string }) {
  const [log, setLog] = useState<TravelLog | null>(null);
  useEffect(() => { void getSetting<TravelLog>(TRAVEL_KEY, {}).then(setLog); }, []);
  if (!log) return null;
  const t = log[date];
  const save = (zones: number, east: boolean) => {
    const next = { ...log };
    if (zones > 0) next[date] = { day: date, zones, east };
    else delete next[date];
    setLog(next);
    void setSetting(TRAVEL_KEY, next).then(touch);
  };
  return (
    <section class="card" data-testid="travel">
      <h2>Travelled?</h2>
      <label class="field">
        <span>Time zones crossed since yesterday</span>
        <select value={String(t?.zones ?? 0)} onChange={(e) => save(Number((e.currentTarget as HTMLSelectElement).value), t?.east ?? true)} data-testid="travel-zones">
          {Array.from({ length: 13 }, (_, k) => <option key={k} value={String(k)}>{k === 0 ? 'None' : k === 12 ? '12 or more' : String(k)}</option>)}
        </select>
      </label>
      {t && (
        <div class="choice choice--2" role="group" aria-label="Direction" style={{ marginTop: '10px' }}>
          <button type="button" aria-pressed={t.east} onClick={() => save(t.zones, true)} data-testid="travel-east">East</button>
          <button type="button" aria-pressed={!t.east} onClick={() => save(t.zones, false)} data-testid="travel-west">West</button>
        </div>
      )}
      <p class="small" style={{ margin: '8px 0 0' }}>From 3 zones, a guardrail keeps training moderate: about a day per zone eastward, half a day westward.</p>
    </section>
  );
}
