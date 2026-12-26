import { scienceOn } from '../setup/setup';
import { useEffect, useState } from 'preact/hooks';
import type { MarkerLog } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { getSetting, setSetting, stackChoice, touch } from '../data/settings';
import { commitImport, liveRows, planImport, undoImport } from '../import/pipeline';
import { almi, coldOnStrengthDays, isStrength, outsideStudied, stsPowerRel, useScience, type Claim, type Science } from '../content/science';
import { formatDay, isUndated } from '../markers/dates';
import { useMarkerRows, useProfile, useSessions } from '../markers/data';
import { history, latestByMetric } from '../markers/latest';
import { ageOn } from '../markers/profile';
import { metric, toCanonical } from '../metrics/registry';
import { activeStack } from '../stack/active';
import { addDays } from '../train/plan';
import { AgeRefLine, shown } from './AgeRef';
import { localDay } from '../ui/day';
import { useStackRows } from './Stack';
import { titleCase } from '../ui/title';

/**
 * The science foundation's screens (1.10.0-alpha.19): a page per cell system (Library › Biology), the
 * power goal path (Train › Power goal) and the cold-water rule (Train › Recovery). Each topic reads at
 * three levels: Simply first, For you with the user's own markers, The science one tap away.
 */

function useAge(): number | null {
  const profile = useProfile();
  return profile ? ageOn(profile, localDay()) : null;
}

const GRADE_CLASS: Record<string, string> = { A: 'pill--ok', B: 'pill--info', C: 'pill--warn', D: 'pill--grey' };

/** The cited papers of a claim, as links, each marked when only its abstract or a summary was read. */
function Cites({ ids, s }: { ids: string[]; s: Science }) {
  return (
    <>
      {ids.map((id, k) => {
        const src = s.sources[id];
        if (!src) return null;
        return (
          <span key={id}>
            {k > 0 ? '; ' : ''}
            <a href={src.url} target="_blank" rel="noopener noreferrer">{src.cite}</a>
            {src.read === 'abstract' ? ' (abstract only)' : ''}
          </span>
        );
      })}
    </>
  );
}

/** Science claims with their grade, who was studied, and a note when the user is outside those ages. */
export function Claims({ claims, s, age, testid }: { claims: Claim[]; s: Science; age: number | null; testid?: string }) {
  return (
    <ul class="claims" data-testid={testid}>
      {claims.map((c, k) => (
        <li key={k}>
          {c.text} (<Cites ids={c.sources} s={s} />)
          {(c.grade || c.studiedIn) && (
            <span class="claims__meta">
              {c.grade && <span class={`pill ${GRADE_CLASS[c.grade]}`} title={s.grades[c.grade]}>Grade {c.grade}{c.gradeNote ? `, ${c.gradeNote}` : ''}</span>}
              {c.studiedIn && <span class="small"> Studied in: {c.studiedIn}.</span>}
              {outsideStudied(c, age) && <span class="small" data-testid="outside-ages"> You are {Math.floor(age!)}, outside the ages studied.</span>}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** "The science" behind a disclosure, so Simply and For you come first. */
function ScienceDetails({ claims, s, age, testid }: { claims: Claim[]; s: Science; age: number | null; testid: string }) {
  return (
    <details class="science" data-testid={testid}>
      <summary>Show the science</summary>
      <Claims claims={claims} s={s} age={age} />
    </details>
  );
}

/** The user's measured markers for a topic, each beside its references at 25 and at their age. */
function MarkerRows({ ids, age, testid }: { ids: string[]; age: number | null; testid: string }) {
  const rows = useMarkerRows() ?? [];
  const latest = latestByMetric(rows);
  return (
    <div class="rows" data-testid={testid}>
      {ids.map((id) => {
        const r = latest.get(id);
        return (
          <div class="row row--tall" key={id} data-testid={`foryou-${id}`}>
            <span class="label label--stack">
              <b>{metric(id).label}</b>
              <span class="small">{r ? `${isUndated(r.date) ? 'undated' : formatDay(r.date)}${r.estimate ? ' · estimate' : ''}` : 'Not measured yet'}</span>
              <AgeRefLine metricId={id} age={age} />
            </span>
            <span class={`value${r?.estimate ? ' value--est' : ''}`}>{r ? shown(id, r, latest) : '—'}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Library › Biology › Systems: the 20 systems, sourced ones first. */
export function SystemsList() {
  const s = useScience();
  if (!s) return <section class="card" aria-busy="true" data-testid="bio-systems-list" />;
  const sorted = [...s.systems].sort((a, b) => Number(b.sourced) - Number(a.sourced));
  return (
    <section class="card" data-testid="bio-systems-list">
      <div class="rows">
        {sorted.map((x) => (
          <a class="row row--tall link" key={x.id} href={`#/library/system/${x.id}`} data-testid={`system-${x.id}`}>
            <span class="label label--stack"><b>{x.name}</b><span class="small">{x.simply.split('. ')[0]!.replace(/\.$/, '')}.</span></span>
            <span class={`pill ${x.sourced ? 'pill--ok' : 'pill--grey'}`}>{x.sourced ? 'sourced' : 'not yet sourced'}</span>
          </a>
        ))}
      </div>
      <p class="small">{s.systems.filter((x) => x.sourced).length} systems are sourced; the others carry the old dashboard’s account, labelled, until their sources are read. No percentages: no study measures them in people.</p>
    </section>
  );
}

/** One cell system: Simply, For you, The science. */
export function SystemPage({ id }: { id: string }) {
  const s = useScience();
  const age = useAge();
  const stackRows = useStackRows();
  if (!s) return <main class="screen" aria-busy="true" />;
  const x = s.systems.find((y) => y.id === id);
  if (!x) return <main class="screen"><p>No system “{id}”. <a href="#/library/biology/systems">Biology</a></p></main>;
  const p = pack.value;
  const inStack = x.stackNote && p ? activeStack(p, stackChoice.value, stackRows, localDay()).some((i) => i.ingredient.id === x.stackNote!.ingredient) : false;
  return (
    <main class="screen">
      <header class="screen-head">
        <a class="backlink" href="#/library/biology/systems">‹ Biology</a>
        <h1 data-testid="system-name">{x.name}</h1>
        <div class="chips">{x.sourced ? <span class="pill pill--ok">Sourced</span> : <span class="pill pill--grey" data-testid="not-sourced">The dashboard’s account, not yet sourced</span>}</div>
      </header>
      <section class="card">
        <h2 class="eyebrow">Simply</h2>
        <p data-testid="system-simply">{x.simply}</p>
      </section>
      <section class="card">
        <h2 class="eyebrow">For You</h2>
        {x.forYou && <p class="small">{x.forYou}</p>}
        {inStack && <p class="alertbox" data-testid="stack-note">{x.stackNote!.text}</p>}
        <MarkerRows ids={x.markers} age={age} testid="system-markers" />
        {age === null && <p class="small">Add your birth date in <a href="#/markers/profile">Profile</a> to see the values for your age.</p>}
      </section>
      {x.science && <section class="card"><ScienceDetails claims={x.science} s={s} age={age} testid="system-science" /></section>}
    </main>
  );
}

/** Logs a 30-second chair rise as relative power (W/kg); the chair height is remembered. */
export function ChairRiseLog() {
  const rows = useMarkerRows() ?? [];
  const height = latestByMetric(rows).get('height');
  const [rises, setRises] = useState('');
  const [chair, setChair] = useState('');
  const [tall, setTall] = useState('');
  const [msg, setMsg] = useState('');
  const [batch, setBatch] = useState<number | null>(null);
  useEffect(() => { void getSetting<string>('train.chairCm', '').then(setChair); }, []);
  async function save() {
    const n = Number(rises), c = Number(chair.replace(',', '.')) / 100;
    if (rises.trim() === '' || !Number.isInteger(n) || n < 0) return setMsg('Enter the number of full stands.');
    const h = height ? height.value : Number(tall.replace(',', '.')) / 100;
    // The count alone has published values by age (Suetta 2019, 1.10.0-alpha.26); power also needs the chair and your height.
    const w = chair.trim() && (height || tall.trim()) ? stsPowerRel(n, h, c) : null;
    const db = personalDb();
    const d = new Date();
    // Each test is its own reading, stamped to the second, so a second test today is not taken for a correction.
    const at = `${localDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    const observations = [{ metric: 'sts_30s', date: at, value: n, unit: 'stands', source: 'self', tier: 'F' as const }];
    if (w !== null && Number.isFinite(w)) {
      observations.push({ metric: 'sts_power_rel', date: at, value: Math.round(w * 100) / 100, unit: 'W/kg', source: 'self', tier: 'F' as const });
      if (!height) observations.push({ metric: 'height', date: at, value: toCanonical('height', Number(tall.replace(',', '.')), 'cm'), unit: 'm', source: 'self', tier: 'F' as const });
    }
    const plan = await planImport(db, { source: 'self', sourceLabel: 'Field test', fileName: `Chair rise, ${formatDay(localDay())}`, rowsRead: observations.length, observations, sessions: [], skipped: [], warnings: [] });
    const r = await commitImport(db, plan, new Set(plan.held.map((x) => x.key)), 'form');
    if (chair.trim()) await setSetting('train.chairCm', chair);
    touch();
    setRises('');
    setBatch(r.batchId);
    setMsg(w !== null && Number.isFinite(w) ? `Saved ${n} stands, ${w.toFixed(2)} W/kg.` : `Saved ${n} stands. Add the chair height and your height for power in W/kg.`);
  }
  return (
    <div class="fieldlog fieldlog--wide" data-testid="chair-rise">
      <b class="small">Log a 30-second chair rise: arms crossed, as many full stands as you can (a 45 cm chair without arms, as in the published values)</b>
      <label><span class="small">Full stands in 30 s</span><span class="fieldlog__in"><input type="text" inputMode="numeric" value={rises} placeholder="—" onInput={(e) => setRises((e.currentTarget as HTMLInputElement).value)} data-testid="sts-rises" /></span></label>
      <label><span class="small">Chair height</span><span class="fieldlog__in"><input type="text" inputMode="decimal" value={chair} placeholder="—" onInput={(e) => setChair((e.currentTarget as HTMLInputElement).value)} data-testid="sts-chair" /><span class="small">cm</span></span></label>
      {!height && <label><span class="small">Your height</span><span class="fieldlog__in"><input type="text" inputMode="decimal" value={tall} placeholder="—" onInput={(e) => setTall((e.currentTarget as HTMLInputElement).value)} data-testid="sts-height" /><span class="small">cm</span></span></label>}
      <button class="btn btn--small btn--outline" onClick={() => void save()} data-testid="save-sts">Save</button>
      {msg && (
        <p class="small" role="status">
          {msg}{' '}
          {batch !== null && msg.startsWith('Saved') && <button type="button" class="linkbtn" onClick={async () => { await undoImport(personalDb(), batch); touch(); setBatch(null); setMsg('Removed.'); }}>Undo</button>}
        </p>
      )}
    </div>
  );
}

/** First and latest reading: what has moved, with no projection. */
function moved(id: string, rows: MarkerLog[], latest: Map<string, MarkerLog>): string | null {
  const h = history(rows, id).filter((r) => !r.estimate && !isUndated(r.date));
  if (h.length < 2) return null;
  // history() is newest first.
  const last = h[0]!, first = h[h.length - 1]!;
  const scale = id === 'cmj_height' ? 100 : 1;
  const unit = id === 'cmj_height' ? 'cm' : metric(id).unit;
  if (id === 'dexa_alm') { const ht = latest.get('height'); if (!ht) return null; const d = almi(last.value, ht.value) - almi(first.value, ht.value); return `${d >= 0 ? '+' : ''}${d.toFixed(2)} kg/m² since ${formatDay(first.date)}`; }
  const d = (last.value - first.value) * scale;
  return `${d >= 0 ? '+' : ''}${Number(d.toFixed(Math.max(1, metric(id).decimals - (scale > 1 ? 2 : 0))))} ${unit} since ${formatDay(first.date)}`;
}

/** Train › Power goal: why, what drives it, what to do, what to measure, what has moved. */
export function GoalPath() {
  const s = useScience();
  const age = useAge();
  const rows = useMarkerRows() ?? [];
  const sessions = liveRows(useSessions());
  if (!s) return <section class="card" aria-busy="true" />;
  const g = s.goals.find((x) => x.id === 'power')!;
  const latest = latestByMetric(rows);
  const since = addDays(localDay(), -30);
  const strength = sessions.filter((x) => isStrength(x.kind) && x.start.slice(0, 10) >= since).length;
  const sysName = (id?: string) => s.systems.find((x) => x.id === id)?.name;
  return (
    <div data-testid="goal-path">
      <section class="card card--tint">
        <h2>{titleCase(g.title)}</h2>
        <p class="small">{g.intro}</p>
      </section>
      <section class="card" data-testid="goal-why">
        <h2 class="eyebrow">Why It Matters</h2>
        <p>{g.why.simply}</p>
        <ScienceDetails claims={g.why.science} s={s} age={age} testid="goal-why-science" />
      </section>
      <section class="card" data-testid="goal-drives">
        <h2 class="eyebrow">What Drives It</h2>
        <div class="rows">
          {g.drives.map((d, k) => (
            <div class="row row--tall" key={k}>
              <span class="label label--stack">
                <b>{d.system ? <a href={`#/library/system/${d.system}`}>{sysName(d.system)}</a> : d.text.split(':')[0]}</b>
                <span class="small">{d.system ? d.text : ((t) => t.charAt(0).toUpperCase() + t.slice(1))(d.text.split(':').slice(1).join(':').trim())}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
      <section class="card" data-testid="goal-do">
        <h2 class="eyebrow">What to Do</h2>
        <Claims claims={g.do} s={s} age={age} />
        <div class="chips">{[...new Map(g.do.map((d) => [d.where, d.whereLabel]))].map(([href, label]) => <a key={href} class="chip" href={href}>{scienceOn.value ? label : label.replace(/\bRFD\b/g, 'Power')} ›</a>)}</div>
      </section>
      <section class="card" data-testid="goal-measure">
        <h2 class="eyebrow">What to Measure, and What Has Moved</h2>
        <div class="rows">
          {g.measure.map((m) => {
            const r = latest.get(m.metric);
            const mv = moved(m.metric, rows, latest);
            return (
              <div class="row row--tall" key={m.metric} data-testid={`measure-${m.metric}`}>
                <span class="label label--stack">
                  <b>{m.label}</b>
                  <span class="small">{m.how} · {m.often}{r ? ` · last ${isUndated(r.date) ? 'undated' : formatDay(r.date)}` : ' · not measured yet'}</span>
                  {mv && <span class="small" data-testid={`moved-${m.metric}`}>{mv}</span>}
                  <AgeRefLine metricId={m.metric} age={age} />
                  {m.metric === 'sts_power_rel' && <span class="small">No age reference: your own trend.</span>}
                </span>
                <span class={`value${r?.estimate ? ' value--est' : ''}`}>{r ? shown(m.metric, r, latest) : '—'}</span>
              </div>
            );
          })}
          <div class="row row--tall" data-testid="measure-strength">
            <span class="label label--stack"><b>Strength sessions</b><span class="small">Logged in the last 30 days</span></span>
            <span class="value">{strength}</span>
          </div>
        </div>
        <ChairRiseLog />
        <p class="small">{g.unknown}</p>
      </section>
    </div>
  );
}

/** Train › Recovery: cold water after matches, not after lifting, with any day this month that broke the rule. */
export function ColdCard() {
  const s = useScience();
  const age = useAge();
  const sessions = liveRows(useSessions());
  if (!s) return null;
  const c = s.interventions.find((x) => x.id === 'cold')!;
  const since = addDays(localDay(), -30);
  const days = coldOnStrengthDays(sessions.filter((x) => x.start.slice(0, 10) >= since));
  return (
    <section class="card" data-testid="cold-rule">
      <h2>{titleCase(c.title)}</h2>
      <p>{c.simply}</p>
      {days.length > 0
        ? <p class="alertbox" data-testid="cold-strength-days">Cold water on a strength day in the last 30 days: {days.map(formatDay).join(', ')}.</p>
        : <p class="small" data-testid="cold-ok">No cold-water session on a strength day in the last 30 days.</p>}
      <p class="small">{c.caution} (<Cites ids={c.cautionSources} s={s} />)</p>
      <ScienceDetails claims={c.science} s={s} age={age} testid="cold-science" />
    </section>
  );
}

