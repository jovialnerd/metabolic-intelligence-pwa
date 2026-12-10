import { useEffect, useState } from 'preact/hooks';
import { subroute } from '../app/router';
import type { MarkerLog, Session } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, stackChoice, touch, shared } from '../data/settings';
import { commitImport, liveRows, planImport, undoImport } from '../import/pipeline';
import type { JsValue } from '../legacy/js-literal';
import { latestSnapshot, type LegacySnapshot } from '../legacy/snapshot';
import { formatDay } from '../markers/dates';
import { useMarkerRows, useSessions } from '../markers/data';
import { history, latestByMetric } from '../markers/latest';
import { metric, toCanonical, fromCanonical } from '../metrics/registry';
import { activeStack } from '../stack/active';
import { addDays, baseline, CAFFEINE, caffeineStatus, dayType, matchPlan, mondayOf, WEEKDAYS, type DayType, type MatchDay, type WeekPattern } from '../train/plan';
import { loadCaffeine, loadMatch, loadRecovery, loadWeek, RECOVERY_PRESETS, saveCaffeine, saveMatch, saveRecovery, saveWeek, type RecoveryProtocol } from '../train/store';
import { localDay } from './CheckIn';
import { useStackRows } from './Stack';

const TABS = [['', 'Week'], ['rfd', 'RFD'], ['match', 'Match day'], ['recovery', 'Recovery']] as const;
const TYPE_LABEL: Record<DayType, string> = { match: 'Match', training: 'Training', rest: 'Rest' };
const DAY_LABEL = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' } as const;

export function Train() {
  const tab = (TABS.map((t) => t[0]) as readonly string[]).includes(subroute.value) ? subroute.value : '';
  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Train</h1>
      </header>
      <nav class="segmented segmented--links segmented--4" aria-label="Train sections">
        {TABS.map(([id, label]) => (
          <a key={label} href={`#/train${id ? `/${id}` : ''}`} aria-current={tab === id ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {tab === '' && <Week />}
      {tab === 'rfd' && <Rfd />}
      {tab === 'match' && <Match />}
      {tab === 'recovery' && <Recovery />}
    </main>
  );
}

export function useTrainSettings(): { week: WeekPattern; match: MatchDay | null; recovery: RecoveryProtocol[]; ready: boolean } {
  const [s, setS] = useState({ week: {} as WeekPattern, match: null as MatchDay | null, recovery: [] as RecoveryProtocol[], ready: false });
  useEffect(() => {
    void shared('train', () => Promise.all([loadWeek(), loadMatch(), loadRecovery()])).then(([week, match, recovery]) => setS({ week, match, recovery, ready: true }));
  }, [dataVersion.value]);
  return s;
}

const sessionDay = (s: Session) => s.start.slice(0, 10);

function Week() {
  const { week, match, ready } = useTrainSettings();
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
        <div class="card__head"><b class="eyebrow">This week</b><span class="small">from {formatDay(mon)}</span></div>
        <div class="weekgrid">
          {days.map(({ w, date }) => {
            const t = dayType(date, week, match);
            const ss = thisWeek.filter((s) => sessionDay(s) === date);
            return (
              <div key={w} class={`weekgrid__day${date === today ? ' is-today' : ''}${t ? ` is-${t}` : ''}`}>
                <b>{DAY_LABEL[w]}</b>
                <span>{t ? TYPE_LABEL[t] : '—'}</span>
                <span class="small">{ss.length ? `${ss.length} × ${Math.round(ss.reduce((a, s) => a + (s.durationMin ?? 0), 0))} min` : ''}</span>
              </div>
            );
          })}
        </div>
        <p class="small">{thisWeek.length} sessions logged this week, {Math.round(minutes / 6) / 10} h. Polar workouts come from its export; recovery sessions from the Recovery tab.</p>
      </section>
      <section class="card" data-testid="week-pattern">
        <h2>Your usual week</h2>
        <p class="small">The day type sets the plan Today shows. A match date set in Match day overrides it.</p>
        {WEEKDAYS.map((w) => (
          <div class="row row--plain daytype" key={w}>
            <span class="label">{DAY_LABEL[w]}</span>
            <div class="choice choice--3" role="group" aria-label={`${DAY_LABEL[w]} day type`}>
              {(['training', 'match', 'rest'] as DayType[]).map((t) => (
                <button key={t} type="button" aria-pressed={week[w] === t} onClick={() => void saveWeek({ ...week, [w]: t })} data-testid={`type-${w}-${t}`}>{TYPE_LABEL[t]}</button>
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

/** One-field entry for a field test or a jump: saved through the import pipeline (dated, undoable via Data › Import history). */
export function FieldLog({ id, unit, label }: { id: string; unit?: string; label?: string }) {
  const m = metric(id);
  const u = unit ?? m.unit;
  const [v, setV] = useState('');
  const [msg, setMsg] = useState('');
  const [batch, setBatch] = useState<number | null>(null);
  async function save() {
    const x = Number(v.trim().replace(',', '.'));
    if (!Number.isFinite(x) || v.trim() === '') return setMsg('Enter a number.');
    const db = personalDb();
    const value = toCanonical(id, x, u);
    // Each attempt is its own reading: stamped with the time, so a second jump today is not taken for a correction.
    const d = new Date();
    const at = `${localDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    const plan = await planImport(db, { source: 'self', sourceLabel: 'Field test', fileName: `${m.label}, ${formatDay(localDay())}`, rowsRead: 1, observations: [{ metric: id, date: at, value, unit: m.unit, ...(u !== m.unit ? { originalValue: x, originalUnit: u } : {}), source: 'self', tier: m.tier }], sessions: [], skipped: [], warnings: [] });
    if (plan.held.length && !msg.startsWith('Unusual')) return setMsg(`Unusual value: ${plan.held[0]!.reason} Tap Save again to keep it.`);
    const r = await commitImport(db, plan, new Set(plan.held.map((h) => h.key)), 'form');
    touch();
    setV('');
    setBatch(r.batchId);
    setMsg(`Saved ${x} ${u}.`);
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

const TESTS: { id: string; unit?: string; how: string }[] = [
  { id: 'cmj_height', unit: 'cm', how: 'best of 3 jumps, hands on hips (cat. 22)' },
  { id: 'grip_strength', how: 'best of 3, dominant hand (cat. 22)' },
  { id: 'isometric_pull', how: 'peak force, 3 s pulls (cat. 27)' },
  { id: 'hrr_1min', how: 'drop in heart rate 1 min after a hard effort (cat. 25)' },
  { id: 'lactate_threshold_hr', how: 'from a lab or field test (cat. 23)' }
];

const CAPACITIES: { name: string; ids: string[]; how: string }[] = [
  { name: 'Aerobic capacity', ids: ['vo2max_fitness_test'], how: 'VO₂max: Polar fitness test, or CPET (cat. 23)' },
  { name: 'Maximal strength', ids: ['isometric_pull'], how: '1RM or isometric pull (cat. 27)' },
  { name: 'Power', ids: ['cmj_height'], how: 'jump height (cat. 22)' },
  { name: 'Recovery', ids: ['hrv_rmssd_night', 'hrr_1min'], how: 'overnight HRV, HR recovery (cat. 25)' },
  { name: 'Protein synthesis', ids: ['dexa_alm'], how: 'DXA lean mass (cat. 27)' },
  { name: 'Metabolic flexibility', ids: ['lactate_threshold_hr'], how: 'lactate threshold (cat. 23)' },
  { name: 'Injury resistance', ids: ['joints'], how: 'knees, shoulders, Achilles in the morning check-in (cat. 24)' },
  { name: 'Neuromuscular', ids: ['grip_strength'], how: 'grip, rate of force development (cat. 22)' }
];

const fmtV = (id: string, v: number, unit?: string) => `${Number((unit ? fromCanonical(id, v, unit) : v).toFixed(metric(id).decimals > 1 && !unit ? 2 : 1))} ${unit ?? metric(id).unit}`;

function Rfd() {
  const rows = useMarkerRows() ?? [];
  const latest = latestByMetric(rows);
  const [snap, setSnap] = useState<LegacySnapshot | null | undefined>(undefined);
  useEffect(() => { void latestSnapshot(personalDb(), 'metabolic').then(setSnap); }, []);
  const protocols = (snap?.consts.RFD_PROTOCOLS as Record<string, JsValue>[] | undefined) ?? [];
  return (
    <>
      <section class="card" data-testid="capacities">
        <h2 class="eyebrow">What is measured</h2>
        <div class="rows">
          {CAPACITIES.map((c) => {
            const r = c.ids.map((id) => latest.get(id)).find((x) => x && !x.estimate) ?? c.ids.map((id) => latest.get(id)).find(Boolean);
            return (
              <div class="row row--tall" key={c.name}>
                <span class="label label--stack"><b>{c.name}</b><span class="small">{r ? `${metric(r.metric).label} · ${formatDay(r.date)}${r.estimate ? ' · estimate' : ''}` : `Not tested · ${c.how}`}</span></span>
                <span class={`value${r?.estimate ? ' value--est' : ''}`}>{r ? fmtV(r.metric, r.value, r.metric === 'cmj_height' ? 'cm' : undefined) : '—'}</span>
              </div>
            );
          })}
        </div>
        <p class="small">The dashboard’s “% of an age-33 peak” model is not carried over: it was built from the capped system scores.</p>
      </section>

      <section class="card" data-testid="field-tests">
        <h2 class="eyebrow eyebrow--teal">Monthly field tests · tier F</h2>
        {TESTS.map((t) => {
          const b = baseline(history(rows, t.id).map((r) => ({ date: r.date, value: r.value })));
          return (
            <div class="fieldtest" key={t.id}>
              <FieldLog id={t.id} unit={t.unit} />
              <p class="small">
                {t.how}.{' '}
                {b.base === null ? `Baseline after 3 entries (${history(rows, t.id).length} so far).` : `Baseline ${fmtV(t.id, b.base, t.unit)}; latest ${b.change! >= 0 ? '+' : ''}${(b.change! * 100).toFixed(0)}%.`}
              </p>
            </div>
          );
        })}
      </section>

      <section class="card">
        <h2>RFD protocols</h2>
        {snap === null && <p class="small"><a href="#/markers/import/dashboard">Import old dashboard</a> and choose your June Metabolic Intelligence dashboard's saved .html page to see its RFD protocols here.</p>}
        {protocols.map((p) => (
          <div class="method" key={String(p.name)}>
            <div class="method__top"><b>{String(p.name)}</b><span class="pill pill--grey">dashboard {String(p.grade ?? '')}</span></div>
            <p class="small">{[p.load, p.vol, p.rest && `rest ${p.rest}`, p.freq].filter(Boolean).map(String).join(' · ')}</p>
            {p.ev && <p class="small">{String(p.ev)}</p>}
          </div>
        ))}
        {protocols.length > 0 && <p class="small">From your dashboard; its grades are its own (v08 grades ingredients, not training methods).</p>}
      </section>
    </>
  );
}

function Match() {
  const { match, ready } = useTrainSettings();
  const stackRows = useStackRows();
  const [draft, setDraft] = useState<MatchDay | null>(null);
  const [caf, setCaf] = useState<number[]>([]);
  const today = localDay();
  useEffect(() => { void loadCaffeine(today).then(setCaf); }, [dataVersion.value]);
  useEffect(() => { if (ready && draft === null) setDraft(match ?? { date: addDays(today, (6 - new Date().getDay() + 7) % 7 || 7), firstServe: '10:00', label: '' }); }, [ready]);
  const p = pack.value;
  if (!ready || !draft || !p) return null;
  const active = activeStack(p, stackChoice.value, stackRows, draft.date);
  const steps = matchPlan(p, active, draft.firstServe || '10:00');
  const cs = caffeineStatus(caf);
  const add = (mg: number) => void saveCaffeine(today, [...caf, mg]);
  return (
    <>
      <section class="agecard matchcard" data-testid="match-card">
        <div class="matchcard__fields">
          <span>Next match day</span>
          <input type="date" value={draft.date} onInput={(e) => setDraft({ ...draft, date: (e.currentTarget as HTMLInputElement).value })} aria-label="Match date" data-testid="match-date" />
          <label class="matchcard__serve">First serve <input type="time" value={draft.firstServe} onInput={(e) => setDraft({ ...draft, firstServe: (e.currentTarget as HTMLInputElement).value })} data-testid="first-serve" /></label>
        </div>
        <button class="btn btn--small" onClick={() => void saveMatch(draft)} data-testid="match-save">{match && match.date === draft.date && match.firstServe === draft.firstServe ? 'Saved' : 'Save'}</button>
      </section>

      <section class="card" data-testid="match-plan">
        <div class="rows">
          {steps.map((s) => (
            <div class="row row--tall planstep" key={s.title}>
              <span class="planstep__time"><b>{s.time}</b><span class="small">{s.rel}</span></span>
              <span class="label label--stack"><b>{s.title} {s.grade && <span class="pill pill--info">{s.grade}</span>}</b><span class="small">{s.note}</span></span>
            </div>
          ))}
        </div>
        <p class="small">Doses, grades and timing from data pack v08, for items in your active stack.</p>
      </section>

      <div class="grid2">
        <section class="card" data-testid="caffeine">
          <b class="eyebrow">Caffeine today</b>
          <p class={`bigval${cs.overDaily ? ' value--flag' : ''}`}>{cs.total} <span class="small">/ {CAFFEINE.dailyMg} mg</span></p>
          <div class="bar"><div class={`bar__fill ${cs.total > CAFFEINE.dailyMg ? 'bar__fill--alert' : cs.total >= 0.8 * CAFFEINE.dailyMg ? 'bar__fill--warn' : 'bar__fill--ok'}`} style={{ width: `${Math.min(100, (100 * cs.total) / CAFFEINE.dailyMg)}%` }} /></div>
          <div class="chips">
            {[50, 100, 200].map((mg) => <button key={mg} class="chip" onClick={() => add(mg)} data-testid={`caf-${mg}`}>+{mg}</button>)}
            {caf.length > 0 && <button class="chip" onClick={() => void saveCaffeine(today, caf.slice(0, -1))}>Undo</button>}
          </div>
          <p class="small">{cs.overDaily ? 'Above the 400 mg a day EFSA considers safe for healthy adults.' : 'Count coffee, tea and gum too. EFSA: up to 400 mg a day, 200 mg at once.'}</p>
        </section>
        <section class="card">
          <b class="eyebrow">Jump check (CMJ)</b>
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
      <section class="card" data-testid="recovery">
        <div class="card__head"><b class="eyebrow">Your recovery protocols</b><span class="small">this week</span></div>
        {recovery.length === 0 && <p class="small">Add the protocols you follow and how often a week; each Log adds a dated session.</p>}
        {recovery.map((p) => <ProtocolRow key={p.id} p={p} done={thisWeek.filter((s) => s.kind === p.id).length} onLog={(m) => void log(p, m)} onRemove={() => void saveRecovery(recovery.filter((x) => x.id !== p.id))} onUndo={last?.id === p.id ? async () => { await undoImport(personalDb(), last.batchId); touch(); setLast(null); } : undefined} />)}
        {adding ? (
          <div class="chips">
            {RECOVERY_PRESETS.filter((x) => !recovery.some((r) => r.id === x.id)).map((x) => (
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
        <p class="small">The old dashboard’s outcome targets are not used: v08 grades ingredients, not lifestyle protocols.</p>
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
      {onUndo && <p class="small" role="status">Logged. <button type="button" class="linkbtn" onClick={onUndo} data-testid={`undo-log-${p.id}`}>Undo</button></p>}
    </div>
  );
}
