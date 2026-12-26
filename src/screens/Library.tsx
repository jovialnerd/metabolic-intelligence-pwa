import { useEffect, useState } from 'preact/hooks';
import { subparam, subroute } from '../app/router';
import { MainHead } from './MainHead';
import { opensFor } from '../setup/opens';
import { setup } from '../setup/setup';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { stackChoice } from '../data/settings';
import type { JsValue } from '../legacy/js-literal';
import { latestSnapshot } from '../legacy/snapshot';
import { referenceTables, type ReferenceTables } from '../content/reference';
import { formatDay } from '../markers/dates';
import { useMarkerRows, useProfile } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { ageOn } from '../markers/profile';
import { metric } from '../metrics/registry';
import { activeStack, formatDose, keyNutrient, passesGate } from '../stack/active';
import { localDay } from '../ui/day';
import { useStackRows } from './Stack';
import { lazyPart, lazyScreen } from '../app/lazy';

// Cooking and buying (Phase 15, boards 175–176; 1.10.0-alpha.74), loaded with the item's page.
const CookingCard = lazyPart(() => import('./Kitchen').then((m) => m.CookingCard), { quiet: true });
const BuyingCard = lazyPart(() => import('./Kitchen').then((m) => m.BuyingCard), { quiet: true });
// A supplement's early signal (Phase 16, board 178; 1.10.0-alpha.75).
const EarlySignalCard = lazyPart(() => import('./EarlySignal').then((m) => m.EarlySignalCard), { quiet: true });
import { EvidenceBehindCard, EvidenceByCategory, EvidenceSummary, GradedForCard, SystemsBehindCard } from './LibraryFor';
import { isProduct, typeOf, VERDICT_ORDER, verdictClass, verdictWord } from '../content/verdicts';
import type { Ingredient } from '../data/pack-types';

/** The science foundation's pages (1.10.0-alpha.19): loaded on first use, with the science pack. */
const SystemPage = lazyPart<{ id: string }>(() => import('./Science').then((m) => m.SystemPage));
const SystemsList = lazyScreen(() => import('./Science').then((m) => m.SystemsList));

const TABS = [['ingredients', 'Ingredients'], ['evidence', 'Evidence map'], ['biology', 'Biology']] as const;

export function Library() {
  if (subroute.value === 'ingredient') return <IngredientDetail id={subparam.value} />;
  if (subroute.value === 'system') return <SystemPage id={subparam.value} />;
  if (subroute.value === 'categories') return <main class="screen" data-testid="library-categories">{pack.value ? <EvidenceByCategory p={pack.value} /> : <p class="small">Loading the data pack…</p>}</main>;
  // #/library opens where your profile does (1.10.0-alpha.45): the ingredients, or the evidence map
  const tab = subroute.value === 'evidence' || subroute.value === 'biology' || subroute.value === 'ingredients' ? subroute.value : opensFor(setup.value).library;
  const p = pack.value;
  return (
    <main class="screen">
      <MainHead title="Library" />
      <p class="small mainhead__note" data-testid="library-pack">{p ? `Data pack ${p.pack}: ${p.ingredients.length} ingredients, ${p.rows.length} graded rows, ${p.ledger.length} ledger entries` : 'Loading the data pack…'}</p>
      <nav class="segmented segmented--links" aria-label="Library sections">
        {TABS.map(([id, label]) => (
          <a key={label} href={`#/library/${id}`} aria-current={tab === id ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {p && tab === 'ingredients' && <><GradedForCard p={p} /><Ingredients /></>}
      {p && tab === 'evidence' && <><EvidenceBehindCard p={p} /><EvidenceSummary p={p} more /><EvidenceMap /></>}
      {tab === 'biology' && <>{p && <SystemsBehindCard p={p} />}<Biology /></>}
    </main>
  );
}

/** Item types a schema-2 pack lists, in this order; a schema-1 pack has supplements and food powders only. */
const TYPES = [
  { key: 'products', label: 'Supplements & powders', test: (i: Ingredient) => isProduct(i) },
  { key: 'foods', label: 'Foods', test: (i: Ingredient) => typeOf(i) === 'Food' },
  { key: 'practices', label: 'Practices', test: (i: Ingredient) => typeOf(i) === 'Practice' }
] as const;

function Ingredients() {
  const p = pack.value!;
  const stackRows = useStackRows();
  const [q, setQ] = useState('');
  const [v, setV] = useState<string>('All');
  const [t, setT] = useState<string>('products');
  const inStack = new Set(activeStack(p, stackChoice.value, stackRows, localDay()).map((i) => i.ingredient.id));
  const types = TYPES.filter((x) => p.ingredients.some(x.test));
  const ofType = p.ingredients.filter((i) => (types.find((x) => x.key === t) ?? types[0]!).test(i));
  // The verdict filters are the verdicts this list uses, in the workbook's order.
  const verdicts = ['All', ...VERDICT_ORDER.filter((x) => ofType.some((i) => i.verdict === x))];
  const shown = ofType
    .filter((i) => (v === 'All' || i.verdict === v) && (!q.trim() || `${i.name} ${i.v04Names ?? ''} ${i.role ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => Number(inStack.has(b.id)) - Number(inStack.has(a.id)) || a.name.localeCompare(b.name));
  return (
    <>
      <label class="field search">
        <span class="sr-only">Search ingredients</span>
        <input type="search" placeholder="Search ingredients" value={q} onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} data-testid="ingredient-search" />
      </label>
      {types.length > 1 && (
        <div class="segmented" role="group" aria-label="Item type" data-testid="ingredient-types">
          {types.map((x) => (
            <button key={x.key} type="button" aria-pressed={t === x.key} onClick={() => { setT(x.key); setV('All'); }}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      <div class="filters" role="group" aria-label="Filter by verdict">
        {verdicts.map((x) => <button key={x} type="button" aria-pressed={v === x} onClick={() => setV(x)}>{verdictWord(x)}</button>)}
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
                <span class={`pill ${verdictClass(i.verdict)}`}>{verdictWord(i.verdict, true)}</span>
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
  if (!i) return <main class="screen"><p>Not in data pack {p.pack}. <a href="#/library/ingredients">Library</a></p></main>;
  const ledger = p.ledger.filter((l) => l.ingredientId === i.id).sort((a, b) => Number(b.qualifies) - Number(a.qualifies) || (b.year ?? 0) - (a.year ?? 0));
  const counted = ledger.filter((l) => l.qualifies).length;
  const cats = p.rows.filter((r) => r.ingredientId === i.id).map((r) => ({ r, c: p.categories.find((c) => c.id === r.categoryId) }));
  const key = keyNutrient(p, i.id);
  const active = activeStack(p, stackChoice.value, stackRows, localDay()).find((x) => x.ingredient.id === i.id);
  const shown = all ? ledger : ledger.slice(0, 3);
  return (
    <main class="screen">
      <header class="screen-head">
        <a class="backlink" href="#/library/ingredients">‹ Library</a>
        <h1 data-testid="ingredient-name">{i.name}</h1>
        <div class="chips">
          <span class={`pill ${verdictClass(i.verdict)}`}>{i.verdict.toUpperCase()}</span>
          {i.grade && <span class="pill pill--warn">Grade {i.grade}</span>}
          {i.type && i.type !== 'Supplement' && <span class="pill pill--grey" data-testid="ingredient-type">{i.type}</span>}
          {isProduct(i) && <span class={`pill ${passesGate(i) ? 'pill--ok' : 'pill--grey'}`}>NSF: {i.nsf}</span>}
          {!i.v04Names && <span class="pill pill--ink">{p.schema === 2 ? 'New in this workbook' : 'New since v04'}</span>}
          {i.earlySignal?.startsWith('Early signal') && <span class="pill pill--warn" data-testid="early-pill">EARLY SIGNAL</span>}
        </div>
      </header>

      <CookingCard id={i.id} />
      <EarlySignalCard id={i.id} />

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

      <BuyingCard id={i.id} organicLink />

      <section class="card facts">
        <span>Dose</span><span>{i.doseBasis ?? (i.doseG ? formatDose(i.doseG) : '—')}</span>
        <span>Timing</span><span>{i.timing ?? '—'}</span>
        <span>Role</span><span>{[i.role, ...cats.map(({ r, c }) => `${c?.name ?? `cat. ${r.categoryId}`} (${r.grade})`)].filter(Boolean).join(' · ') || '—'}</span>
        {i.preparation && i.preparation !== 'As sold' && <><span>Preparation</span><span>{i.preparation}</span></>}
        {isProduct(i) && <><span>Products</span><span>{i.nsfProducts ?? '—'}</span></>}
        {i.sourcing && i.sourcing !== 'None' && <><span>Sourcing</span><span>{i.sourcing}</span></>}
        {i.over65 && i.over65 !== 'Same.' && <><span>65 and over</span><span>{i.over65}</span></>}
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
      <p class="small note">Replaces the dashboard’s points map. Each marker category lists only the ingredients the data pack grades for that role: {p.rows.length} rows in {cats.length} categories. Dashed = no NSF single-ingredient product.</p>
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
  const [ref, setRef] = useState<ReferenceTables | undefined>(undefined);
  // The view is kept in the address (#/library/biology/systems), so a system page's back link returns to it.
  const fromHash = subparam.value === 'timeline' || subparam.value === 'systems' ? subparam.value : 'cycles';
  const [view, setViewState] = useState<'cycles' | 'timeline' | 'systems'>(fromHash);
  const setView = (v: 'cycles' | 'timeline' | 'systems') => { setViewState(v); history.replaceState(null, '', `#/library/biology/${v}`); };
  const rows = useMarkerRows() ?? [];
  const profile = useProfile();
  // Your imported BioAge dashboard when there is one, else the app's built-in reference (1.10.0-alpha.18).
  useEffect(() => { void latestSnapshot(personalDb(), 'bioage').then((snap) => referenceTables(snap, 'bioage')).then(setRef); }, []);
  if (ref === undefined) return null;
  const imported = ref.from === 'import';
  const latest = latestByMetric(rows);
  const cycles = (ref.consts.VICIOUS_CYCLES as Record<string, JsValue>[] | undefined) ?? [];
  const timeline = (ref.consts.TIMELINE_DATA as Record<string, JsValue>[] | undefined) ?? [];
  const age = profile ? ageOn(profile, localDay()) : null;
  // The last band is open-ended; under the first one, the user's age shows on the age-25 row.
  const lastBand = String(timeline[timeline.length - 1]?.age ?? '');
  const inBand = (band: string) => { const [lo, hi] = band.split('-').map(Number); return age !== null && lo !== undefined && hi !== undefined && age >= lo && (age < hi || band === lastBand); };
  const firstLo = Number(String(timeline[0]?.age ?? '30').split('-')[0]);
  const chipValue = (c: Chip) => { const r = c.metric ? latest.get(c.metric) : undefined; return r && !r.estimate ? ` ${Number(r.value.toFixed(metric(r.metric).decimals > 1 ? 2 : 1))}` : ''; };
  return (
    <>
      <div class="filters" role="tablist" aria-label="Biology views">
        {(['cycles', 'timeline', 'systems'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} data-testid={`bio-${v}`}>{v === 'cycles' ? 'Cycles' : v === 'timeline' ? 'Timeline' : 'Systems'}</button>)}
      </div>
      {view !== 'systems' && <p class="small note" data-testid="bio-source">{imported ? `Text from your dashboard (${ref.fileName ?? ''})` : 'Reference text built into the app'}; it has no source in the data pack’s evidence ledger yet.{view === 'cycles' ? ' Chips show what you can actually measure, by tier.' : ''}</p>}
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
          <div class={`band band--start${age !== null && age < firstLo ? ' band--you' : ''}`} data-testid="timeline-25">
            <span class="band__age">25</span>
            <span class="label label--stack"><b>The young reference age{age !== null && age < firstLo ? ` · you are ${Math.floor(age)}` : ''}</b><span class="small">Every marker is compared with published values at about 25 and at your own age. The bands below are the old dashboard’s account, not yet sourced.</span></span>
          </div>
          {timeline.map((b, k) => (
            <div class={`band${inBand(String(b.age)) ? ' band--you' : ''}`} key={k}>
              <span class="band__age">{String(b.age).replace('-', '–')}</span>
              <span class="label label--stack"><b>{String(b.title ?? '')}{inBand(String(b.age)) ? ` · your band, you are ${Math.floor(age!)}` : ''}</b><span class="small">{String(b.text ?? '')}</span></span>
            </div>
          ))}
        </section>
      )}
      {view === 'systems' && <SystemsList />}
    </>
  );
}
