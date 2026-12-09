import { useEffect, useState } from 'preact/hooks';
import { subparam, subroute } from '../app/router';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { stackChoice } from '../data/settings';
import type { JsValue } from '../legacy/js-literal';
import { latestSnapshot, type LegacySnapshot } from '../legacy/snapshot';
import { formatDay } from '../markers/dates';
import { useMarkerRows, useProfile } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { ageOn } from '../markers/profile';
import { metric } from '../metrics/registry';
import { activeStack, formatDose, keyNutrient, passesGate } from '../stack/active';
import { localDay } from './CheckIn';
import { useStackRows } from './Stack';

const TABS = [['', 'Ingredients'], ['evidence', 'Evidence map'], ['biology', 'Biology']] as const;

export function Library() {
  if (subroute.value === 'ingredient') return <IngredientDetail id={subparam.value} />;
  const tab = subroute.value === 'evidence' || subroute.value === 'biology' ? subroute.value : '';
  const p = pack.value;
  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Library</h1>
        <p>{p ? `Data pack ${p.pack}: ${p.ingredients.length} ingredients, ${p.rows.length} graded rows, ${p.ledger.length} ledger entries` : 'Loading the data pack…'}</p>
      </header>
      <nav class="segmented segmented--links" aria-label="Library sections">
        {TABS.map(([id, label]) => (
          <a key={label} href={`#/library${id ? `/${id}` : ''}`} aria-current={tab === id ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {p && tab === '' && <Ingredients />}
      {p && tab === 'evidence' && <EvidenceMap />}
      {tab === 'biology' && <Biology />}
    </main>
  );
}

const VERDICTS = ['All', 'Keep', 'Conditional', 'Drop', 'Insufficient evidence'] as const;
const verdictClass = (v: string) => (v.startsWith('Keep') ? 'pill--ok' : v === 'Conditional' ? 'pill--info' : v === 'Drop' ? 'pill--alert' : 'pill--grey');

function Ingredients() {
  const p = pack.value!;
  const stackRows = useStackRows();
  const [q, setQ] = useState('');
  const [v, setV] = useState<string>('All');
  const inStack = new Set(activeStack(p, stackChoice.value, stackRows, localDay()).map((i) => i.ingredient.id));
  const shown = p.ingredients
    .filter((i) => (v === 'All' || i.verdict.startsWith(v)) && (!q.trim() || `${i.name} ${i.v04Names ?? ''} ${i.role ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => Number(inStack.has(b.id)) - Number(inStack.has(a.id)) || a.name.localeCompare(b.name));
  return (
    <>
      <label class="field search">
        <span class="sr-only">Search ingredients</span>
        <input type="search" placeholder="Search ingredients" value={q} onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} data-testid="ingredient-search" />
      </label>
      <div class="filters" role="group" aria-label="Filter by verdict">
        {VERDICTS.map((x) => <button key={x} type="button" aria-pressed={v === x} onClick={() => setV(x)}>{x === 'Insufficient evidence' ? 'Not enough evidence' : x}</button>)}
      </div>
      <section class="card" data-testid="ingredient-list">
        <div class="rows">
          {shown.map((i) => (
            <a class="row row--tall link ingrow" key={i.id} href={`#/library/ingredient/${i.id}`}>
              <span class="label label--stack">
                <b>{i.name}{inStack.has(i.id) && <span class="dot dot--stack" title="In your stack" />}</b>
                <span class="small">{[i.role, i.nsf === 'Yes' ? 'NSF' : i.nsf === 'Exempt (food)' ? 'food' : 'no NSF product'].filter(Boolean).join(' · ')}</span>
              </span>
              <span class="ingrow__tags">
                <span class={`pill ${verdictClass(i.verdict)}`}>{i.verdict === 'Insufficient evidence' ? 'Not enough' : i.verdict}</span>
                {i.grade && <span class="grade">{i.grade}</span>}
              </span>
            </a>
          ))}
          {shown.length === 0 && <p class="small">No ingredient matches.</p>}
        </div>
      </section>
    </>
  );
}

function IngredientDetail({ id }: { id: string }) {
  const p = pack.value;
  const stackRows = useStackRows();
  const [all, setAll] = useState(false);
  if (!p) return <main class="screen" />;
  const i = p.ingredients.find((x) => x.id === id);
  if (!i) return <main class="screen"><p>Not in data pack {p.pack}. <a href="#/library">Library</a></p></main>;
  const ledger = p.ledger.filter((l) => l.ingredientId === i.id).sort((a, b) => Number(b.qualifies) - Number(a.qualifies) || (b.year ?? 0) - (a.year ?? 0));
  const counted = ledger.filter((l) => l.qualifies).length;
  const cats = p.rows.filter((r) => r.ingredientId === i.id).map((r) => ({ r, c: p.categories.find((c) => c.id === r.categoryId) }));
  const key = keyNutrient(p, i.id);
  const active = activeStack(p, stackChoice.value, stackRows, localDay()).find((x) => x.ingredient.id === i.id);
  const shown = all ? ledger : ledger.slice(0, 3);
  return (
    <main class="screen">
      <header class="screen-head">
        <a class="backlink" href="#/library">‹ Library</a>
        <h1 data-testid="ingredient-name">{i.name}</h1>
        <div class="chips">
          <span class={`pill ${verdictClass(i.verdict)}`}>{i.verdict.toUpperCase()}</span>
          {i.grade && <span class="pill pill--warn">Grade {i.grade}</span>}
          <span class={`pill ${passesGate(i) ? 'pill--ok' : 'pill--grey'}`}>NSF: {i.nsf}</span>
          {!i.v04Names && <span class="pill pill--ink">New in v08</span>}
        </div>
      </header>

      <section class="card" data-testid="ledger">
        <div class="card__head"><b class="eyebrow">Evidence 2024–26</b><b>{counted} counted of {ledger.length}</b></div>
        {i.evidenceSummary && <p class="small">{i.evidenceSummary}</p>}
        <div class="rows">
          {shown.map((l, k) => (
            <div class="row row--tall" key={k}>
              <span class="label label--stack">
                <b>{l.link ? <a href={l.link} target="_blank" rel="noopener noreferrer">{l.citation ?? 'Source'}</a> : l.citation ?? 'Source'}</b>
                <span class="small">{[l.yearText ?? l.year, l.type, l.leadCountry, l.qualifies ? 'counted' : 'not counted'].filter(Boolean).join(' · ')}</span>
                {l.finding && <span class="small">{l.finding}</span>}
              </span>
            </div>
          ))}
        </div>
        {ledger.length > 3 && <button class="btn btn--small" onClick={() => setAll(!all)} data-testid="ledger-all">{all ? 'Show fewer' : `All ${ledger.length} ledger rows`}</button>}
      </section>

      <section class="card facts">
        <span>Dose</span><span>{i.doseBasis ?? (i.doseG ? formatDose(i.doseG) : '—')}</span>
        <span>Timing</span><span>{i.timing ?? '—'}</span>
        <span>Role</span><span>{[i.role, ...cats.map(({ r, c }) => `${c?.name ?? `cat. ${r.categoryId}`} (${r.grade})`)].filter(Boolean).join(' · ') || '—'}</span>
        <span>Products</span><span>{i.nsfProducts ?? '—'}</span>
        {active && <><span>Your stack</span><span>{formatDose(active.doseG)} a day{active.change ? ` since ${formatDay(active.change.effectiveDate)}` : ''} · <a href={`#/stack/change/${i.id}`}>change</a></span></>}
      </section>

      {(key || i.safety || i.interactions || i.monitor) && (
        <section class="card">
          {key && <p><b>Upper limit</b> · {key.label}: {key.strictestUl} {key.unit} a day ({key.ulAppliesTo === 'Supplements' ? 'supplements' : 'total intake'}){key.note ? `; ${key.note}` : ''}</p>}
          {i.safety && <p><b>Safety</b> · {i.safety}</p>}
          {i.interactions && <p><b>Interactions</b> · {i.interactions}</p>}
          {i.monitor && <p><b>Monitor</b> · {i.monitor}</p>}
        </section>
      )}
    </main>
  );
}

const GRADE_ORDER = ['A', 'B', 'C', 'D'];

function EvidenceMap() {
  const p = pack.value!;
  const [open, setOpen] = useState<number | null>(null);
  const byCat = new Map<number, typeof p.rows>();
  for (const r of p.rows) byCat.set(r.categoryId, [...(byCat.get(r.categoryId) ?? []), r]);
  const cats = [...byCat].map(([id, rows]) => {
    const sorted = [...rows].sort((a, b) => GRADE_ORDER.indexOf(a.grade) - GRADE_ORDER.indexOf(b.grade));
    return { id, name: p.categories.find((c) => c.id === id)?.name ?? `Category ${id}`, rows: sorted, best: sorted[0]?.grade ?? '' };
  }).sort((a, b) => GRADE_ORDER.indexOf(a.best) - GRADE_ORDER.indexOf(b.best) || b.rows.length - a.rows.length);
  const ing = (id: string) => p.ingredients.find((i) => i.id === id);
  return (
    <>
      <p class="small note">Replaces the dashboard’s points map. Each marker category lists only the ingredients v08 grades for that role: {p.rows.length} rows in {cats.length} categories. Dashed = no NSF single-ingredient product.</p>
      <section class="card" data-testid="evidence-map">
        {cats.map((c) => (
          <div class="evcat" key={c.id}>
            <button type="button" class="evcat__head" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)} data-testid={`cat-${c.id}`}>
              <span class={`grade grade--${c.best}`}>{c.best}</span>
              <span class="evcat__name"><b>{c.name}</b> <span class="small">· {c.rows.length} row{c.rows.length === 1 ? '' : 's'}</span></span>
              <span aria-hidden="true">{open === c.id ? '−' : '+'}</span>
            </button>
            {open === c.id && (
              <div class="chips evcat__items">
                {c.rows.map((r) => {
                  const i = ing(r.ingredientId);
                  return (
                    <a key={r.ingredientId} class={`chip${i && passesGate(i) ? '' : ' chip--nogate'}`} href={`#/library/ingredient/${r.ingredientId}`} title={r.rationale ?? undefined}>
                      <b class={`grade-text grade-text--${r.grade}`}>{r.grade}</b>{i?.name.replace(/\s*\(.*\)$/, '') ?? r.ingredientId}
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}

type Chip = { tier: 'R' | 'S' | 'F'; label: string; metric?: string };
/** What could measure each loop, by tier (app content; the loop text itself is the dashboard's). */
const CYCLE_CHIPS: [RegExp, Chip[]][] = [
  [/NAD/i, [{ tier: 'R', label: 'hs-CRP', metric: 'crp' }, { tier: 'S', label: 'IL-6' }, { tier: 'S', label: 'Blood NAD⁺' }]],
  [/mTOR|autophag/i, [{ tier: 'F', label: 'VO₂max', metric: 'vo2max_fitness_test' }, { tier: 'F', label: 'Lactate threshold', metric: 'lactate_threshold_hr' }]],
  [/senescen|SASP/i, [{ tier: 'S', label: 'SASP proteins' }, { tier: 'S', label: 'p16 in T cells' }]],
  [/insulin/i, [{ tier: 'R', label: 'Fasting insulin', metric: 'insulin' }, { tier: 'R', label: 'HbA1c', metric: 'hba1c' }, { tier: 'R', label: 'Triglycerides', metric: 'triglycerides' }]],
  [/epigen|transposon/i, [{ tier: 'S', label: 'Methylation clock, not for individual decisions' }]],
  [/redox|calcium|sarcopen/i, [{ tier: 'S', label: 'DXA lean mass', metric: 'dexa_alm' }, { tier: 'F', label: 'Grip', metric: 'grip_strength' }, { tier: 'F', label: 'Jump', metric: 'cmj_height' }]]
];

function Biology() {
  const [snap, setSnap] = useState<LegacySnapshot | null | undefined>(undefined);
  const [view, setView] = useState<'cycles' | 'timeline' | 'systems'>('cycles');
  const rows = useMarkerRows() ?? [];
  const profile = useProfile();
  useEffect(() => { void latestSnapshot(personalDb(), 'bioage').then(setSnap); }, []);
  if (snap === undefined) return null;
  if (snap === null)
    return (
      <section class="card">
        <h2>From your BioAge dashboard</h2>
        <p>Its vicious cycles, decline timeline and system texts show here once the dashboard page is imported on this phone.</p>
        <a class="btn btn--primary btn--block" href="#/markers/import/dashboard">Import old dashboard</a>
      </section>
    );
  const latest = latestByMetric(rows);
  const cycles = (snap.consts.VICIOUS_CYCLES as Record<string, JsValue>[] | undefined) ?? [];
  const timeline = (snap.consts.TIMELINE_DATA as Record<string, JsValue>[] | undefined) ?? [];
  const systems = (snap.consts.AGING_DATA as Record<string, JsValue>[] | undefined) ?? [];
  const age = profile ? ageOn(profile, localDay()) : null;
  const inBand = (band: string) => { const [lo, hi] = band.split('-').map(Number); return age !== null && lo !== undefined && hi !== undefined && age >= lo && age < hi + (hi === 65 ? 50 : 0); };
  const chipValue = (c: Chip) => { const r = c.metric ? latest.get(c.metric) : undefined; return r && !r.estimate ? ` ${Number(r.value.toFixed(metric(r.metric).decimals > 1 ? 2 : 1))}` : ''; };
  return (
    <>
      <div class="filters" role="tablist" aria-label="Biology views">
        {(['cycles', 'timeline', 'systems'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} aria-pressed={view === v} onClick={() => setView(v)} data-testid={`bio-${v}`}>{v === 'cycles' ? 'Cycles' : v === 'timeline' ? 'Timeline' : 'Systems'}</button>)}
      </div>
      <p class="small note">Text from your dashboard ({snap.fileName}); it has no source in the v08 ledger. Chips show what you can actually measure, by tier.</p>
      {view === 'cycles' && (
        <section class="card" data-testid="cycles">
          {cycles.map((c, k) => {
            const title = String(c.title ?? '');
            const chips = CYCLE_CHIPS.find(([re]) => re.test(title))?.[1] ?? [];
            const steps = Array.isArray(c.steps) ? (c.steps as Record<string, JsValue>[]).map((s) => String(s.text ?? '')).join(' → ') : '';
            return (
              <div class="method" key={k}>
                <b>{title}</b>
                <p class="small">{steps}</p>
                {c.impact && <p class="small">{String(c.impact)}</p>}
                <div class="chips">{chips.map((x) => <span key={x.label} class="chip"><span class={`tier tier--${x.tier} tier--sm`}>{x.tier}</span>{x.label}{chipValue(x)}</span>)}</div>
              </div>
            );
          })}
        </section>
      )}
      {view === 'timeline' && (
        <section class="card" data-testid="timeline">
          {timeline.map((b, k) => (
            <div class={`band${inBand(String(b.age)) ? ' band--you' : ''}`} key={k}>
              <span class="band__age">{String(b.age).replace('-', '–')}</span>
              <span class="label label--stack"><b>{String(b.title ?? '')}{inBand(String(b.age)) ? ' · your band' : ''}</b><span class="small">{String(b.text ?? '')}</span></span>
            </div>
          ))}
        </section>
      )}
      {view === 'systems' && (
        <section class="card" data-testid="bio-systems-list">
          <div class="sysgrid">
            {systems.map((s) => <div key={String(s.id)}><b>{String(s.name ?? s.id)}</b><span class="value--flag small">↓{String(s.decline ?? '?')}%</span></div>)}
          </div>
          <p class="small">The dashboard’s estimate of each system’s decline from 33 to 65, unsourced.</p>
        </section>
      )}
    </>
  );
}
