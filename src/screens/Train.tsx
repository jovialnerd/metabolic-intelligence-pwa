import { scienceOn, setup } from '../setup/setup';
import { opensFor } from '../setup/opens';
import type { Kind } from '../setup/polar';
import type { Setup } from '../setup/rules';
import { useEffect, useState } from 'preact/hooks';
import { lazyPart } from '../app/lazy';
import { subroute } from '../app/router';
import type { MarkerLog, Session } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, touch, shared } from '../data/settings';
import { commitImport, liveRows, planImport, undoImport } from '../import/pipeline';
import type { JsValue } from '../legacy/js-literal';
import { latestSnapshot } from '../legacy/snapshot';
import { referenceTables, type ReferenceTables } from '../content/reference';
import { formatDay } from '../markers/dates';
import { useMarkerRows, useProfile, useSessions } from '../markers/data';
import { ageOn } from '../markers/profile';
import { AgeRefLine, sameDrawGlucose } from './AgeRef';
import { homaIr } from '../content/science';
import { CAPACITIES, capacityReading } from '../health/capacities';
import { history, latestByMetric } from '../markers/latest';
import { metric, toCanonical, fromCanonical } from '../metrics/registry';
import { addDays, baseline, CAFFEINE, caffeineStatus, dayType, DEFAULT_SERVE, matchDaysFrom, mondayOf, WEEKDAYS, type DayType, type MatchDay } from '../train/plan';
import { LIFESTYLE_RECOVERY_PRESETS, loadCaffeine, loadRecovery, loadTrain, RECOVERY_PRESETS, removeMatch, saveCaffeine, saveRecovery, saveWeek, upsertMatch, type RecoveryProtocol, type TrainSettings } from '../train/store';
import { localDay } from '../ui/day';
import { MatchPlan } from './DayPlan';
import { savePlan, sessionFor, usePlanSettings } from '../today/plan-store';
import { PlanHead } from './PlanHead';
import { hasLifestyle } from '../lifestyle/has';

// Board 153 (staging builds): grades and safety gates from the lifestyle workbook, with the Playbook's engine.
// The training insight cards (1.10.0-alpha.70) load with the insight engine, under the week.
const TrainInsights = lazyPart(() => import('./InsightCards').then((m) => m.TrainInsights), { quiet: true });
const RecoveryGrade = lazyPart<{ protocol: string }>(() => import('./RecoveryGrade').then((m) => m.RecoveryGrade), { quiet: true });
import type { SessionTime } from '../today/dayplan';

const TABS = [['', 'Week'], ['workouts', 'Workouts'], ['rfd', 'RFD'], ['match', 'Match day'], ['recovery', 'Recovery']] as const;
/** Workouts one by one, and one workout's detail: loaded on first use, outside the start-up bundle. */
const WorkoutsTab = lazyPart(() => import('./Workouts').then((m) => m.WorkoutsTab));
const WorkoutDetail = lazyPart(() => import('./Workouts').then((m) => m.WorkoutDetail));
/** The science foundation (1.10.0-alpha.19): the power goal path, the chair-rise test and the cold-water rule, loaded on first use. */
const GoalPath = lazyPart(() => import('./Science').then((m) => m.GoalPath));
const ChairRiseLog = lazyPart(() => import('./Science').then((m) => m.ChairRiseLog));
const ColdCard = lazyPart(() => import('./Science').then((m) => m.ColdCard));
const TYPE_LABEL: Record<DayType, string> = { match: 'Match', training: 'Training', rest: 'Rest' };
const DAY_LABEL = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' } as const;

export function Train() {
  const detail = subroute.value === 'workout';
  const goal = subroute.value === 'goal';
  // #/train opens where your profile does (1.10.0-alpha.45); #/train/week always opens Week. An athlete's depends on
  // the main sport's kind, looked up in the sport list, which loads on first use (outside the start-up bundle).
  const kind = useSportKind();
  const named = detail ? 'workouts' : goal ? 'rfd' : subroute.value === 'week' ? '' : (TABS.map((t) => t[0]) as readonly string[]).includes(subroute.value) && subroute.value ? subroute.value : null;
  const opens = opensFor(setup.value, kind ?? undefined).train;
  if (named === null && opens === null) return <main class="screen" aria-busy="true"><PlanHead current="train" /></main>;
  const tab = named ?? opens ?? '';
  // Show the science off: the jargon leaves the tab name. A longevity setup without the athlete pick keeps
  // Power and Match day out of the way at the end of the row (1.10.0-alpha.21).
  const power = scienceOn.value ? 'RFD' : 'Power';
  const s = setup.value;
  const later = !!s && !s.kept && s.picks.includes('longevity') && !s.picks.includes('athlete');
  const tabs = later ? [...TABS.filter((t) => t[0] !== 'rfd' && t[0] !== 'match'), ...TABS.filter((t) => t[0] === 'rfd' || t[0] === 'match')] : TABS;
  return (
    <main class="screen">
      <PlanHead current="train" />
      <nav class="segmented segmented--links" aria-label="Training sections">
        {tabs.map(([id, label]) => (
          <a key={id} href={`#/train/${id || 'week'}`} aria-current={tab === id ? 'page' : undefined}>{id === 'rfd' ? power : label}</a>
        ))}
      </nav>
      {tab === '' && <Week />}
      {tab === '' && <TrainInsights />}
      {tab === 'workouts' && (detail ? <WorkoutDetail /> : <WorkoutsTab />)}
      {tab === 'rfd' && (goal ? <><a class="backlink" href="#/train/rfd">‹ {power}</a><GoalPath /></> : <Rfd />)}
      {tab === 'match' && <Match />}
      {tab === 'recovery' && <Recovery />}
    </main>
  );
}

/** The main sport's kind for an athlete's setup, once the sport list has loaded; null until then or without one. */
function useSportKind(): Kind | 'longevity' | null {
  const st = setup.value;
  const athlete = !!st && !st.kept && st.picks[0] === 'athlete';
  const [kind, setKind] = useState<{ for: Setup; kind: Kind | 'longevity' } | null>(null);
  useEffect(() => {
    if (!athlete || !st) return;
    let live = true;
    void import('../setup/polar').then((m) => live && setKind({ for: st, kind: m.planOf(st).kind }));
    return () => { live = false; };
  }, [st, athlete]);
  return kind && kind.for === st ? kind.kind : null;
}

/** Week, match days, today's day change and recovery targets: one shared read, so every screen agrees. */
export function useTrainSettings(): TrainSettings & { ready: boolean } {
  const [s, setS] = useState<TrainSettings & { ready: boolean }>({ week: {}, matches: [], dayFor: null, recovery: [], ready: false });
  useEffect(() => {
    void shared('train', loadTrain).then((t) => setS({ ...t, ready: true }));
  }, [dataVersion.value]);
  return s;
}

const sessionDay = (s: Session) => s.start.slice(0, 10);

function Week() {
  const train = useTrainSettings();
  const { week, ready } = train;
  const plan = usePlanSettings();
  const sessions = liveRows(useSessions());
  if (!ready) return null;
  const today = localDay();
  const mon = mondayOf(today);
  const days = WEEKDAYS.map((w, i) => ({ w, date: addDays(mon, i) }));
  const thisWeek = sessions.filter((s) => sessionDay(s) >= mon && sessionDay(s) <= addDays(mon, 6));
  const minutes = thisWeek.reduce((a, s) => a + (s.durationMin ?? 0), 0);
  return (
    <>
      <section class="card" data-testid="week">
        <div class="card__head"><b class="eyebrow">This Week</b><span class="small">from {formatDay(mon)}</span></div>
        <div class="weekgrid">
          {days.map(({ w, date }) => {
            const t = dayType(date, train);
            const ss = thisWeek.filter((s) => sessionDay(s) === date);
            return (
              <div key={w} class={`weekgrid__day${date === today ? ' is-today' : ''}${t ? ` is-${t}` : ''}`}>
                <b>{DAY_LABEL[w]}</b>
                <span>{t ? TYPE_LABEL[t] : '—'}</span>
                <span class="small">{ss.length ? `${ss.length} ${ss.length === 1 ? 'workout' : 'workouts'} · ${Math.round(ss.reduce((a, s) => a + (s.durationMin ?? 0), 0))} min` : ''}</span>
              </div>
            );
          })}
        </div>
        <p class="small">{thisWeek.length} sessions logged this week, {Math.round(minutes / 6) / 10} h. <a href="#/train/workouts">Workouts one by one ›</a></p>
      </section>
      <section class="card" data-testid="week-pattern">
        <h2>Your Usual Week</h2>
        <p class="small">The day type sets the plan Today shows. A match date set in Match day overrides it. On a training day, the session time sets the dose windows around it.</p>
        {WEEKDAYS.map((w) => {
          const sess = sessionFor(plan, w);
          const setSess = (patch: Partial<SessionTime>) => void savePlan('sessions', { ...plan.sessions, [w]: { ...sess, ...patch } });
          return (
            <div class="daytype-wrap" key={w}>
              <div class="row row--plain daytype">
                <span class="label">{DAY_LABEL[w]}</span>
                <div class="choice choice--3" role="group" aria-label={`${DAY_LABEL[w]} day type`}>
                  {(['training', 'match', 'rest'] as DayType[]).map((t) => (
                    <button key={t} type="button" aria-pressed={week[w] === t} onClick={() => void saveWeek({ ...week, [w]: t })} data-testid={`type-${w}-${t}`}>{TYPE_LABEL[t]}</button>
                  ))}
                </div>
              </div>
              {week[w] === 'training' && plan.ready && (
                <div class="session-time">
                  <label>
                    Session
                    <input type="time" value={sess.time} onChange={(e) => setSess({ time: (e.currentTarget as HTMLInputElement).value || sess.time })} data-testid={`session-${w}`} />
                  </label>
                  <label>
                    for
                    <select value={String(sess.min)} onChange={(e) => setSess({ min: Number((e.currentTarget as HTMLSelectElement).value) })} data-testid={`session-min-${w}`}>
                      {[45, 60, 75, 90, 105, 120, 150].map((m) => <option key={m} value={m}>{m} min</option>)}
                    </select>
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}

/** One-field entry for a field test or a jump: saved through the import pipeline (dated, undoable via Data › Import history). */
/** A field test typed in another quantity than it is stored in: seconds for 10 m, stored as speed. */
export interface FieldFrom {
  unit: string;
  to: (x: number) => number;
}

export function FieldLog({ id, unit, label, from }: { id: string; unit?: string; label?: string; from?: FieldFrom }) {
  const m = metric(id);
  const u = from?.unit ?? unit ?? m.unit;
  const [v, setV] = useState('');
  const [msg, setMsg] = useState('');
  const [batch, setBatch] = useState<number | null>(null);
  async function save() {
    const x = Number(v.trim().replace(',', '.'));
    if (!Number.isFinite(x) || v.trim() === '' || (from && x <= 0)) return setMsg('Enter a number.');
    const db = personalDb();
    const value = from ? Math.round(from.to(x) * 100) / 100 : toCanonical(id, x, u);
    // Each attempt is its own reading: stamped with the time, so a second jump today is not taken for a correction.
    const d = new Date();
    const at = `${localDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    const plan = await planImport(db, { source: 'self', sourceLabel: 'Field test', fileName: `${m.label}, ${formatDay(localDay())}`, rowsRead: 1, observations: [{ metric: id, date: at, value, unit: m.unit, ...(u !== m.unit ? { originalValue: x, originalUnit: u } : {}), source: 'self', tier: m.tier }], sessions: [], skipped: [], warnings: [] });
    if (plan.held.length && !msg.startsWith('Unusual')) return setMsg(`Unusual value: ${plan.held[0]!.reason} Tap Save again to keep it.`);
    const r = await commitImport(db, plan, new Set(plan.held.map((h) => h.key)), 'form');
    touch();
    setV('');
    setBatch(r.batchId);
    setMsg(from ? `Saved ${x} ${u}: ${value} ${m.unit}.` : `Saved ${x} ${u}.`);
  }
  return (
    <div class="fieldlog">
      <label>
        <span class="small">{label ?? m.label}</span>
        <span class="fieldlog__in">
          <input type="text" inputMode="decimal" value={v} placeholder="—" onInput={(e) => { setV((e.currentTarget as HTMLInputElement).value); if (msg.startsWith('Saved')) setMsg(''); }} data-testid={`log-${id}`} />
          <span class="small">{u}</span>
        </span>
      </label>
      <button class="btn btn--small btn--outline" onClick={() => void save()} data-testid={`save-${id}`}>Save</button>
      {msg && (
        <p class="small" role="status">
          {msg}{' '}
          {batch !== null && msg.startsWith('Saved') && (
            <button type="button" class="linkbtn" onClick={async () => { await undoImport(personalDb(), batch); touch(); setBatch(null); setMsg('Removed.'); }} data-testid={`undo-${id}`}>Undo</button>
          )}
        </p>
      )}
    </div>
  );
}

const TESTS: { id: string; unit?: string; how: string; from?: FieldFrom }[] = [
  { id: 'cmj_height', unit: 'cm', how: 'best of 3 jumps, hands on hips (cat. 22)' },
  { id: 'grip_strength', how: 'best of 3, dominant hand (cat. 22)' },
  // 1.10.0-alpha.26: the two tests with published values by age that Neuromuscular function and Injury resistance use.
  { id: 'gait_speed_max', how: 'from a standing start, your fastest safe walk without running, timed over 10 m as you walk on past the mark; type the seconds (cat. 22)', from: { unit: 's for 10 m', to: (sec) => 10 / sec } },
  { id: 'single_leg_stance_ec', how: 'barefoot, arms crossed, eyes closed, the raised foot near the standing ankle; best of 3, stop at 45 s (cat. 24)' },
  { id: 'isometric_pull', how: 'peak force, 3 s pulls (cat. 27)' },
  { id: 'hrr_1min', how: 'drop in heart rate 1 min after a hard effort (cat. 25)' },
  { id: 'lactate_threshold_hr', how: 'from a lab or field test (cat. 23)' },
  // 1.10.0-alpha.57: two home readings for Respiratory & Acid-Base and Ocular & Visual Function.
  { id: 'spo2', how: 'a finger oximeter after 5 minutes sitting still; the steady number (cat. 17)' },
  { id: 'visual_acuity', how: 'a printed logMAR chart at its stated distance, both eyes, your usual glasses; the smallest line you read (0.0 is 6/6, or 20/20; lower is sharper) (cat. 33)' }
];


/**
 * The latest field test against its baseline: a % change, never "-0%"; for visual acuity (1.10.0-alpha.57) the change in
 * logMAR, since its normal value is 0.0 and a % of it means nothing.
 */
function changeText(id: string, b: { base: number | null; latest: number | null; change: number | null }): string {
  if (metric(id).unit === 'logMAR') {
    const d = Math.round(((b.latest ?? 0) - (b.base ?? 0)) * 100) / 100 || 0;
    return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} logMAR`;
  }
  const p = Math.round((b.change ?? 0) * 100) || 0;
  return `${p >= 0 ? '+' : '−'}${Math.abs(p)}%`;
}

const fmtV = (id: string, v: number, unit?: string) => `${Number((unit ? fromCanonical(id, v, unit) : v).toFixed(metric(id).decimals > 1 && !unit ? 2 : 1))} ${unit ?? metric(id).unit}`;

/** A capacity's value as Today › Health Score shows it: HOMA-IR for fasting insulin when the same draw has a glucose. */
function readingValue(r: MarkerLog, rows: MarkerLog[]): string {
  if (r.metric === 'insulin') {
    const g = sameDrawGlucose(r, rows);
    if (g) return `HOMA-IR ${Number(homaIr(r.value, g.value).toFixed(2))}`;
  }
  return fmtV(r.metric, r.value, r.metric === 'cmj_height' ? 'cm' : undefined);
}

function Rfd() {
  const rows = useMarkerRows() ?? [];
  const latest = latestByMetric(rows);
  const profile = useProfile();
  const age = profile ? ageOn(profile, localDay()) : null;
  // Your imported Metabolic Intelligence dashboard when there is one, else the app's built-in reference (1.10.0-alpha.18).
  const [ref, setRef] = useState<ReferenceTables | undefined>(undefined);
  useEffect(() => { void latestSnapshot(personalDb(), 'metabolic').then((snap) => referenceTables(snap, 'metabolic')).then(setRef); }, []);
  const imported = ref?.from === 'import';
  const protocols = (ref?.consts.RFD_PROTOCOLS as Record<string, JsValue>[] | undefined) ?? [];
  return (
    <>
      <a class="card card--tint link goal-link" href="#/train/goal" data-testid="goal-link">
        <b>Power goal: stay explosive ›</b>
        <span class="small">Why power fades, what to do, what to measure and what has moved, with the science behind each.</span>
      </a>
      <section class="card" data-testid="capacities">
        <h2 class="eyebrow">What Is Measured</h2>
        <div class="rows">
          {CAPACITIES.map((c) => {
            const r = capacityReading(c, latest);
            return (
              <div class="row row--tall" key={c.id} data-testid={`capacity-${c.id}`}>
                <span class="label label--stack"><b>{c.name}</b><span class="small">{r ? `${metric(r.metric).label} · ${formatDay(r.date)}${r.estimate ? ' · estimate' : ''}` : `Not tested · ${c.how}`}</span>{r && <AgeRefLine metricId={r.metric} age={age} />}</span>
                <span class={`value${r?.estimate ? ' value--est' : ''}`}>{r ? readingValue(r, rows) : '—'}</span>
              </div>
            );
          })}
        </div>
        <p class="small">The dashboard’s “% of peak” model is not carried over: it was built from the capped system scores. Each value is compared with published values at 25 and at your age where a source has them.</p>
      </section>

      <section class="card" data-testid="field-tests">
        <h2 class="eyebrow eyebrow--teal">Monthly Field Tests · Tier F</h2>
        {TESTS.map((t) => {
          const b = baseline(history(rows, t.id).map((r) => ({ date: r.date, value: r.value })));
          return (
            <div class="fieldtest" key={t.id}>
              <FieldLog id={t.id} unit={t.unit} from={t.from} />
              <p class="small">
                {t.how}.{' '}
                {b.base === null ? `Baseline after 3 entries (${history(rows, t.id).length} so far).` : `Baseline ${fmtV(t.id, b.base, t.unit)}; latest ${changeText(t.id, b)}.`}
              </p>
            </div>
          );
        })}
        <div class="fieldtest">
          <ChairRiseLog />
          <p class="small">30-second chair rise, arms crossed. The count of stands is compared with published values by age (Suetta 2019); power in W/kg (Alcazar 2021) is your own trend.</p>
        </div>
      </section>

      <section class="card" data-testid="rfd-protocols">
        <h2>{scienceOn.value ? 'RFD Protocols' : 'Power Protocols'}</h2>
        {protocols.map((p) => (
          <div class="method" key={String(p.name)}>
            <div class="method__top"><b>{String(p.name)}</b><span class="pill pill--grey">{imported ? 'dashboard' : 'grade'} {String(p.grade ?? '')}</span></div>
            <p class="small">{[p.load, p.vol, p.rest && `rest ${p.rest}`, p.freq].filter(Boolean).map(String).join(' · ')}</p>
            {p.ev && <p class="small">{String(p.ev)}</p>}
          </div>
        ))}
        {protocols.length > 0 && <p class="small">{imported ? 'From your dashboard; its grades are its own' : 'Built into the app; the grades are the protocols’ own'} (v08 grades ingredients, not training methods).</p>}
      </section>
    </>
  );
}

const nextSaturday = (today: string) => addDays(today, (6 - new Date(`${today}T12:00:00`).getDay() + 7) % 7 || 7);

function Match() {
  const train = useTrainSettings();
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<MatchDay | null>(null);
  const [caf, setCaf] = useState<number[]>([]);
  const today = localDay();
  useEffect(() => { void loadCaffeine(today).then(setCaf); }, [dataVersion.value]);
  // Today's match first (whatever set it), else the next one; a new one defaults to next Saturday.
  const slots = train.ready ? matchDaysFrom(today, train) : [];
  useEffect(() => {
    if (!train.ready || (sel !== null && draft)) return;
    const s = slots[0];
    setSel(s?.date ?? '');
    setDraft(s ? { date: s.date, firstServe: s.firstServe } : { date: nextSaturday(today), firstServe: DEFAULT_SERVE });
  }, [train.ready]);
  if (!train.ready || !draft || sel === null) return null;
  const saved = train.matches.find((m) => m.date === sel);
  const isSaved = !!saved && saved.date === draft.date && saved.firstServe === draft.firstServe;
  const pick = (date: string, firstServe: string) => { setSel(date); setDraft({ date, firstServe }); };
  const save = async () => {
    await upsertMatch(draft, sel && sel !== draft.date ? sel : undefined);
    setSel(draft.date);
  };
  const remove = async () => {
    const gone = sel;
    await removeMatch(gone);
    const rest = slots.filter((s) => s.date !== gone && s.saved);
    if (rest[0]) pick(rest[0].date, rest[0].firstServe);
    else {
      setSel('');
      setDraft({ date: nextSaturday(today), firstServe: DEFAULT_SERVE });
    }
  };
  const cs = caffeineStatus(caf);
  const add = (mg: number) => void saveCaffeine(today, [...caf, mg]);
  return (
    <>
      {slots.length > 0 && (
        <div class="chips matchdays" role="group" aria-label="Match days" data-testid="match-days">
          {slots.map((s) => (
            <button key={s.date} type="button" class="chip" aria-pressed={sel === s.date} onClick={() => pick(s.date, s.firstServe)} data-testid={`matchday-${s.date}`}>
              {s.date === today ? 'Today' : formatDay(s.date)} · {s.firstServe}{s.saved ? '' : ' (usual week)'}
            </button>
          ))}
          <button type="button" class="chip chip--grey" aria-pressed={sel === ''} onClick={() => { setSel(''); setDraft({ date: nextSaturday(today), firstServe: DEFAULT_SERVE }); }} data-testid="matchday-new">+ Add a match day</button>
        </div>
      )}
      <section class="agecard matchcard" data-testid="match-card">
        <div class="matchcard__fields">
          <span>{sel === '' ? 'New match day' : draft.date === today ? 'Today’s match' : 'Match day'}</span>
          <input type="date" value={draft.date} onInput={(e) => setDraft({ ...draft, date: (e.currentTarget as HTMLInputElement).value })} aria-label="Match date" data-testid="match-date" />
          <label class="matchcard__serve">First serve <input type="time" value={draft.firstServe} onInput={(e) => setDraft({ ...draft, firstServe: (e.currentTarget as HTMLInputElement).value })} data-testid="first-serve" /></label>
        </div>
        <div class="matchcard__actions">
          <button class="btn btn--small" onClick={() => void save()} data-testid="match-save">{isSaved ? 'Saved' : 'Save'}</button>
          {saved && <button type="button" class="linkbtn" onClick={() => void remove()} data-testid="match-remove">Remove</button>}
        </div>
      </section>
      {draft.date === today && <p class="small" data-testid="match-today-note">This is today: Today’s plan follows this first serve.</p>}
      <MatchPlan date={draft.date} firstServe={draft.firstServe || '10:00'} />

      <div class="grid2">
        <section class="card" data-testid="caffeine">
          <b class="eyebrow">Caffeine Today</b>
          <p class={`bigval${cs.overDaily ? ' value--flag' : ''}`}>{cs.total} <span class="small">/ {CAFFEINE.dailyMg} mg</span></p>
          <div class="bar"><div class={`bar__fill ${cs.total > CAFFEINE.dailyMg ? 'bar__fill--alert' : cs.total >= 0.8 * CAFFEINE.dailyMg ? 'bar__fill--warn' : 'bar__fill--ok'}`} style={{ width: `${Math.min(100, (100 * cs.total) / CAFFEINE.dailyMg)}%` }} /></div>
          <div class="chips">
            {[50, 100, 200].map((mg) => <button key={mg} class="chip" onClick={() => add(mg)} data-testid={`caf-${mg}`}>+{mg}</button>)}
            {caf.length > 0 && <button class="chip" onClick={() => void saveCaffeine(today, caf.slice(0, -1))}>Undo</button>}
          </div>
          <p class="small">{cs.overDaily ? 'Above the 400 mg a day EFSA considers safe for healthy adults.' : 'Count coffee, tea and gum too. EFSA: up to 400 mg a day, 200 mg at once.'}</p>
        </section>
        <section class="card">
          <b class="eyebrow">Jump Check (CMJ)</b>
          <FieldLog id="cmj_height" unit="cm" label="Height" />
          <p class="small">Baseline after 3 entries · tier F</p>
        </section>
      </div>
    </>
  );
}

function Recovery() {
  const { recovery, ready } = useTrainSettings();
  const sessions = liveRows(useSessions());
  const rows = useMarkerRows() ?? [];
  const [adding, setAdding] = useState(false);
  const [last, setLast] = useState<{ id: string; batchId: number } | null>(null);
  if (!ready) return null;
  const today = localDay();
  const mon = mondayOf(today);
  const thisWeek = sessions.filter((s) => s.source === 'self' && sessionDay(s) >= mon);
  const hrv = history(rows, 'hrv_rmssd_night');
  const avg = (rs: MarkerLog[]) => (rs.length ? rs.reduce((a, r) => a + r.value, 0) / rs.length : null);
  const last7 = avg(hrv.filter((r) => r.date >= addDays(today, -7)));
  const prev7 = avg(hrv.filter((r) => r.date < addDays(today, -7) && r.date >= addDays(today, -14)));
  const latest = latestByMetric(rows);

  async function log(p: RecoveryProtocol, minutes: number) {
    const db = personalDb();
    const start = new Date().toISOString().slice(0, 19);
    const plan = await planImport(db, { source: 'self', sourceLabel: 'Recovery', fileName: `${p.name}, ${formatDay(today)}`, rowsRead: 1, observations: [], sessions: [{ source: 'self', start, kind: p.id, ...(minutes ? { durationMin: minutes } : {}) }], skipped: [], warnings: [] });
    const r = await commitImport(db, plan, new Set(), 'form');
    touch();
    setLast({ id: p.id, batchId: r.batchId });
  }

  return (
    <>
      <ColdCard />
      <section class="card" data-testid="recovery">
        <div class="card__head"><b class="eyebrow">Your Recovery Protocols</b><span class="small">this week</span></div>
        {recovery.length === 0 && <p class="small">Add the protocols you follow and how often a week; each Log adds a dated session.</p>}
        {recovery.map((p) => <ProtocolRow key={p.id} p={p} done={thisWeek.filter((s) => s.kind === p.id).length} onLog={(m) => void log(p, m)} onRemove={() => void saveRecovery(recovery.filter((x) => x.id !== p.id))} onUndo={last?.id === p.id ? async () => { await undoImport(personalDb(), last.batchId); touch(); setLast(null); } : undefined} />)}
        {adding ? (
          <div class="chips">
            {[...RECOVERY_PRESETS, ...(hasLifestyle() ? LIFESTYLE_RECOVERY_PRESETS : [])].filter((x) => !recovery.some((r) => r.id === x.id)).map((x) => (
              <button key={x.id} class="chip" onClick={() => { void saveRecovery([...recovery, { id: x.id, name: x.name, perWeek: 2 }]); setAdding(false); }} data-testid={`add-${x.id}`}>+ {x.name}</button>
            ))}
          </div>
        ) : (
          <button class="btn btn--small" onClick={() => setAdding(true)} data-testid="add-protocol">Add a protocol</button>
        )}
      </section>
      <section class="card card--tint">
        <b>Your trend, not targets.</b>
        <p class="small">
          Overnight HRV {last7 === null ? 'not logged this week' : `${Math.round(last7)} ms this week`}{prev7 !== null && last7 !== null ? ` (${last7 >= prev7 ? '+' : ''}${Math.round(last7 - prev7)} vs last week)` : ''}.
          {latest.get('testosterone') && ` Testosterone ${latest.get('testosterone')!.value} nmol/L (${formatDay(latest.get('testosterone')!.date)}).`}
          {latest.get('hemoglobin') && ` Hemoglobin ${latest.get('hemoglobin')!.value} g/L (${formatDay(latest.get('hemoglobin')!.date)}).`}
        </p>
        <p class="small">{hasLifestyle() ? 'The old dashboard’s outcome targets are not used. Sauna, cold water and altitude carry the lifestyle workbook’s grade and safety notes.' : 'The old dashboard’s outcome targets are not used: v08 grades ingredients, not lifestyle protocols.'}</p>
      </section>
    </>
  );
}

function ProtocolRow({ p, done, onLog, onRemove, onUndo }: { p: RecoveryProtocol; done: number; onLog: (minutes: number) => void; onRemove: () => void; onUndo?: () => void }) {
  const [min, setMin] = useState('');
  const [per, setPer] = useState(String(p.perWeek));
  return (
    <div class="protocol" data-testid={`protocol-${p.id}`}>
      <div class="protocol__top">
        <b>{p.name}</b>
        <span class={`pill ${done >= p.perWeek ? 'pill--ok' : 'pill--grey'}`}>{done} of {p.perWeek}</span>
      </div>
      <div class="protocol__actions">
        <label class="small">min <input type="text" inputMode="numeric" value={min} onInput={(e) => setMin((e.currentTarget as HTMLInputElement).value)} placeholder="—" /></label>
        <label class="small">a week <input type="text" inputMode="numeric" value={per} onInput={(e) => setPer((e.currentTarget as HTMLInputElement).value)} onBlur={() => { const n = Number(per); if (n > 0 && n !== p.perWeek) void loadRecovery().then((all) => saveRecovery(all.map((x) => (x.id === p.id ? { ...x, perWeek: n } : x)))); }} /></label>
        <button class="btn btn--small btn--outline" onClick={() => { onLog(Number(min) || 0); setMin(''); }} data-testid={`log-${p.id}`}>Log</button>
        <button class="btn btn--small" aria-label={`Remove ${p.name}`} onClick={onRemove}>×</button>
      </div>
      {hasLifestyle() && <RecoveryGrade protocol={p.id} />}
      {onUndo && <p class="small" role="status">Logged. <button type="button" class="linkbtn" onClick={onUndo} data-testid={`undo-log-${p.id}`}>Undo</button></p>}
    </div>
  );
}
