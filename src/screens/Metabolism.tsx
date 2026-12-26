import './Metabolism.css';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import explain from '../content/categories-v1.json';
import { useFoods } from '../content/foods';
import { rangeFor, rangePlace, refFor, useScience, YOUNG_AGE, type Science } from '../content/science';
import type { Category, Tier } from '../data/pack-types';
import { pack } from '../data/pack-state';
import { stackChoice } from '../data/settings';
import {
  categoryLimits, GOAL_FIRST, GOAL_NAME, headline, listOrder, markerViews, measuredCount, nextStep, slots, STATUS_LONG, statusOf, supplements,
  systemsOf, watchlist, isMeasured, isMinor, lowerFirst, validityRank, type CategoryStatus, type MarkerView, type SupplementView
} from '../markers/categories';
import { gradeRank, isProduct, typeOf, verdictRank, verdictWord } from '../content/verdicts';
import { useDietNutrients, useMarkerRows, useProfile } from '../markers/data';
import { categoryFoods, isOpen, LEVEL_TEXT, NOT_IN_DATA_LABEL, type FoodView } from '../markers/foods';
import { latestByMetric } from '../markers/latest';
import { ageOn } from '../markers/profile';
import { addHref } from '../markers/add-href';
import { readingDay, readingText } from '../markers/reading';
import { MEASURABLE, SPECIALTY, UNMEASURED } from '../markers/systems';
import { metric } from '../metrics/registry';
import { setup } from '../setup/setup';
import type { Goal } from '../setup/rules';
import { activeStack, formatDose, limitFlags, type LimitFlag } from '../stack/active';
import { comparable } from './AgeRef';
import { localDay } from '../ui/day';
import { FocusHead, StatusDot } from './FocusCards';
import { capacitiesOf, yourCapacity } from '../health/capacity-links';
import { familyOf, TIER_EASE, TIER_WORD as TIER_SHORT } from '../markers/families';
import { provenance, provenanceText, type Provenance } from '../markers/provenance';
import { capShort } from '../setup/blueprint';
import type { WatchLevel } from '../today/watch';
import { lazyPart } from '../app/lazy';
import { hasLifestyle } from '../lifestyle/has';

// Board 154 (staging builds): the category's three lifestyle actions, with the Playbook's engine.
const CategoryLifestyle = lazyPart<{ cat: number }>(() => import('./CategoryLifestyle').then((m) => m.CategoryLifestyle), { quiet: true });
import { SubHead } from './MainHead';
import { catShort } from './MapGraph';
import { mapFrom } from './MapHead';
import { useWatch } from './Watch';
import { useStackRows } from './Stack';
import { HeadIcon } from '../ui/head-icons';

/**
 * A marker category's page (1.10.0-alpha.28, Phase 1 of the "Longevity marker categories" design; board 96 since
 * navigation build 3, 1.10.0-alpha.43, when Markers › Metabolism's list became Map › Categories): your readings beside
 * the values at 25 and at your age, the markers, where each value came from, and the graded foods, supplements and
 * upper limits that concern it. Loads on first visit.
 */

const GRID = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z';

const fmt = (v: number) => String(Number(v.toFixed(2)));
const goalOf = (): Goal | null => setup.value?.picks[0] ?? null;
const ALL_SYSTEMS = [...MEASURABLE, ...SPECIALTY, ...UNMEASURED];

/** Everything a category screen reads, from the same sources as Map › Your Values and the capacities. */
export function useData() {
  const rows = useMarkerRows();
  const profile = useProfile();
  const s = useScience();
  const age = profile ? ageOn(profile, localDay()) : null;
  const latest = latestByMetric(rows ?? []);
  const cmp = (ref: Parameters<typeof comparable>[0], r: Parameters<typeof comparable>[1]) => comparable(ref, r, latest, rows ?? []);
  const info = (m: string) => ({ estimate: metric(m).estimate });
  const views = (c: Category) => markerViews(c, latest, s, age, cmp, info);
  return { ready: !!rows && !!pack.value, rows: rows ?? [], latest, age, s, views };
}

/**
 * My Focus › Metabolism (board 66): the three categories that come first for your goal, each with its headline, and the
 * next marker to add. Without a goal (or as a coach), the first three in pack order.
 */
export function FocusMetabolism() {
  const d = useData();
  const p = pack.value;
  if (!d.ready || !p) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const goal = goalOf();
  const { first, panels, hidden } = listOrder(p.categories, goal);
  const shown = [...first, ...panels.flatMap((g) => g.cats)].slice(0, 3);
  const all = p.categories.length - hidden.length;
  const next = shown.map((c) => ({ c, step: measuredCount(c, d.latest).measured === 0 ? nextStep(c, d.latest) : null })).find((x) => x.step);
  return (
    <a class="card fcard" href="#/markers/cats/all" data-testid="focus-metabolism">
      <FocusHead icon={GRID} tone="tone-teal" title="Metabolism" more={`All ${all}`} />
      <span class="small">{goal && first.length ? `The three that come first for ${GOAL_NAME[goal]}` : 'The first three categories'}</span>
      <span class="metfocus">
        {shown.map((c) => {
          const h = headline(c, d.views(c), d.latest, d.age);
          const st = statusOf(c.id);
          return (
            <span class="metfocus__row" key={c.id} data-testid={`focus-met-${c.id}`}>
              <span class={`metnum metnum--${st}`} aria-hidden="true">{c.id}</span>
              <span class="metrow__text">
                <b>{c.name}</b>
                <span class="small">{h.count ? <><b class={`mettone--${st}`}>{h.count}</b> {h.text}</> : h.line}</span>
              </span>
            </span>
          );
        })}
      </span>
      {next && (
        <span class="fcard__line" data-testid="focus-met-next">
          <StatusDot tone="none" />
          <span>Next{goal && first.length ? ` for ${GOAL_NAME[goal]}` : ''}: {next.step} for {next.c.id} {next.c.name}.</span>
        </span>
      )}
    </a>
  );
}

const URGENCY: Record<WatchLevel, string> = { now: 'Talk to your doctor today', staff: 'Talk to your staff or doctor', watch: 'Keep an eye on it' };
const LEVEL_RANK: Record<WatchLevel, number> = { now: 0, staff: 1, watch: 2 };
/** Values to Watch items that are not named after their metric. */
const WATCH_METRICS: Record<string, string[]> = { almi: ['dexa_alm'], bp: ['bp_systolic', 'bp_diastolic'], bp_high: ['bp_systolic', 'bp_diastolic'], pulse: ['hr_night'] };

/** "Adults 20–79, NHANES 2011–14": who a reference was measured in, its first clause. */
const studied = (population: string) => population.split(/, (?=[A-Z])|; /)[0] ?? population;

/**
 * Map › a category (#/markers/cat/<id>; board 96, 1.10.0-alpha.43): where you stand against the values at 25 and at
 * your age, with the reference's source, who was studied and any alert; its markers, measured first; where each
 * value came from and how fresh it is; and what the evidence says, from the data pack's grades. Then what moves it,
 * the limits, what it reflects and the cell systems behind it, as on Markers › Metabolism before.
 */
/**
 * `firstWeek` (1.10.0-alpha.49): day 1 of the guided first week (board 83) opens this page with a banner on top, the
 * next day's step under the markers, and Back to Today.
 */
export function CategoryScreen({ id, firstWeek }: { id: number; firstWeek?: { top: ComponentChildren; next: ComponentChildren } }) {
  const d = useData();
  const stackRows = useStackRows();
  const diet = useDietNutrients();
  const watch = useWatch();
  const p = pack.value;
  const c0 = p?.categories.find((x) => x.id === id);
  const caps = capacitiesOf(id);
  const from = mapFrom.value;
  const viaCap = from === 'cats' ? undefined : caps.find((x) => x.id === (from ?? yourCapacity()));
  const short = c0 ? catShort(id, c0.name) : `Category ${id}`;
  const head = firstWeek ? (
    <SubHead back="#/today" crumb={`Home › Your First Week › ${short}`} label="Home" />
  ) : viaCap ? (
    <SubHead back={`#/markers/cap/${viaCap.id}`} crumb={`Map › ${capShort(viaCap.name)} › ${short}`} label={capShort(viaCap.name)} />
  ) : (
    <SubHead back="#/markers/cats" crumb={`Map › Categories › ${short}`} label="Categories" />
  );
  if (!d.ready || !p) return <main class="screen" aria-busy="true">{head}</main>;
  const c = c0;
  if (!c) return <main class="screen">{head}<p>This category is not in data pack {p.pack}.</p></main>;
  const today = localDay();
  const st = statusOf(c.id);
  const views = d.views(c);
  const h = headline(c, views, d.latest, d.age);
  const goal = goalOf();
  const first = goal ? GOAL_FIRST[goal].includes(c.id) : false;
  const items = activeStack(p, stackChoice.value, stackRows, localDay());
  const inStack = new Map(items.map((i) => [i.ingredient.id, i.doseG]));
  const supps = supplements(p, c.id, inStack);
  const watchRows = watchlist(p, c.id);
  const limits = categoryLimits(supps, limitFlags(p, items, diet));
  const systems = systemsOf(c.id).map((sid) => ALL_SYSTEMS.find((x) => x.id === sid)).filter((x) => !!x);
  // the markers, measured first, then the easiest to measure
  const markers = slots(c).map((sl) => {
    const got = sl.metrics.some((m) => { const r = d.latest.get(m); return !!r && isMeasured(r); });
    const ages = !!d.s && sl.metrics.some((m) => { const ref = refFor(d.s!, m); return !!ref && !ref.none; });
    return { ...sl, t: (sl.tier ?? 'X') as Tier, got, ages };
  });
  // measured first; then (schema 2) by clinical validity, research only and not recommended last; then the easiest to measure
  markers.sort((a, b) => Number(b.got) - Number(a.got) || validityRank(a.validity) - validityRank(b.validity) || TIER_EASE.indexOf(a.t) - TIER_EASE.indexOf(b.t));
  const measured = markers.filter((m) => m.got).length;
  const metrics = [...new Set(markers.flatMap((m) => m.metrics))];
  const prov = metrics.map((m) => provenance(d.rows, m, today)).filter((x): x is Provenance => !!x);
  // where you stand: the first reading with a published reference leads the signals
  const withRefs = views.some((v) => v.refs);
  const lead = views.find((v) => v.ref && !v.ref.none)?.ref ?? null;
  const leadSrc = lead && d.s ? d.s.sources[lead.source] : undefined;
  const alerts = (watch?.items ?? []).filter((x) => (WATCH_METRICS[x.id] ?? [x.id]).some((m) => metrics.includes(m)));
  const top = alerts.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level])[0];
  // what the evidence says: the data pack's graded rows for this category
  const graded = p.rows.filter((r) => r.categoryId === c.id);
  const nGraded = new Set(graded.map((r) => r.ingredientId)).size;
  const best = graded.map((r) => r.grade).sort()[0];
  const nA = new Set(graded.filter((r) => r.grade === 'A').map((r) => r.ingredientId)).size;
  const family = familyOf(c.id);
  return (
    <main class="screen" data-testid="category" data-cat={c.id}>
      {head}
      {firstWeek?.top}
      <header class="screen-head">
        <h1 data-testid="cat-name">{c.name}</h1>
        <p data-testid="cat-meta">
          {[family, `${markers.length} markers`, caps.length ? `feeds ${caps.map((x) => capShort(x.name)).join(', ')}` : 'not linked to a capacity'].filter(Boolean).join(' · ')}
        </p>
      </header>

      <section class="card fcard" aria-labelledby="cat-read" data-testid="cat-readings">
        <span class="fcard__head">
          <h2 class="fcard__title" id="cat-read"><HeadIcon f="age" />Where You Stand</h2>
          {d.age !== null && withRefs && <span class="small">you’re {Math.floor(d.age)}</span>}
        </span>
        <div data-testid="cat-headline">
          <span class="metpills">
            <span class={`pill metpill--${st}`}>{STATUS_LONG[st]}</span>
            {first && <span class="pill pill--warn">First for {GOAL_NAME[goal!]}</span>}
          </span>
          {h.count ? <p class="fcard__big metbig">{h.count}<small> {h.text}</small></p> : <p class="metlead">{h.line}</p>}
          {st === 'range' && <p class="small">Here a healthy range says more than your age does, so the values by age carry no verdict.</p>}
        </div>
        {withRefs && st === 'scored' && <p class="small" data-testid="cat-bars-key">Each reading beside the values at {YOUNG_AGE} and at your age.</p>}
        {views.map((v) => <Reading key={v.metric} v={v} st={st} s={d.s} />)}
        <div class="catsig" data-testid="cat-signals">
          <div>Source<b>{leadSrc ? <a href={leadSrc.url} target="_blank" rel="noopener noreferrer">{leadSrc.cite}</a> : 'Your own trend'}</b></div>
          <div>Who was studied<b>{lead ? studied(lead.population) : 'No study by age yet'}</b></div>
          <div>Urgency<b data-testid="cat-urgency">{top ? <a href="#/today/watch">{URGENCY[top.level]}</a> : 'No alert'}</b></div>
        </div>
      </section>

      <section class="card fcard" aria-labelledby="cat-mk" data-testid="cat-markers">
        <span class="fcard__head">
          <h2 class="fcard__title" id="cat-mk"><HeadIcon f="blood" />Markers</h2>
          <span class="small" data-testid="cat-measured">{measured} of {markers.length} measured</span>
        </span>
        {markers.map((m, i) => (
          <div class={`catmk${isMinor(m.validity) ? ' catmk--minor' : ''}`} key={`${m.name}${i}`} data-testid={`mk-${i}`} data-measured={m.got ? 'yes' : 'no'} data-validity={m.validity}>
            <b>{m.name.charAt(0).toUpperCase() + m.name.slice(1)}</b>
            <span class="catmk__meta">
              <span class={`maptier maptier--${m.t}`} title={TIER_LONG[m.t]}>{m.t} · {TIER_SHORT[m.t]}</span>
              {m.validity && <span class={`catmk__valid catmk__valid--${VALIDITY_CLASS[m.validity]}`} data-testid={`mk-valid-${i}`}>{m.validity}</span>}
              {m.ages && <span>Age values</span>}
              {!m.metrics.length && <span>not recorded in the app yet</span>}
            </span>
            {(m.tells || m.howToRead) && (
              <details class="catmk__more">
                <summary>What it tells you</summary>
                {m.tells && <p class="small">{m.tells}</p>}
                {m.howToRead && <p class="small"><b>How to read it</b> · {m.howToRead}</p>}
              </details>
            )}
            {m.got ? <span class="pill pill--ok">Measured</span>
              : m.t === 'X' ? <span class="pill pill--grey">Research</span>
              : !m.metrics.length ? null
              : <a class="btn btn--small btn--soft" href={addHref(m.metrics[0]!, m.t)} data-testid={`mk-add-${i}`}>Add</a>}
          </div>
        ))}
      </section>
      {firstWeek?.next}

      {prov.length > 0 && (
        <section class="card fcard" aria-labelledby="cat-prov-h" data-testid="cat-prov">
          <h2 class="fcard__title" id="cat-prov-h"><HeadIcon f="time" />When It Was Measured</h2>
          <div class="catprov">
            {prov.map((pv) => (
              <div key={pv.metric} data-testid={`prov-${pv.metric}`} data-fresh={pv.fresh.status}>
                <StatusDot tone={pv.fresh.status === 'fresh' || pv.fresh.status === 'any' ? 'good' : 'watch'} />
                <span><b>{metric(pv.metric).label}</b><span class="small">{provenanceText(pv)}</span></span>
              </div>
            ))}
          </div>
          <p class="small" data-testid="cat-prov-note">Reviewed by no one: these are wellness readings. Stored on this phone only; each import can be undone in Map › Your Values › Inputs.</p>
        </section>
      )}

      <section class="card fcard" aria-labelledby="cat-moves" data-testid="cat-moves">
        <span class="fcard__head">
          <h2 class="fcard__title" id="cat-moves"><HeadIcon f="evidence" />What the Evidence Says</h2>
          <a class="fcard__more" href="#/library/evidence">Library ›</a>
        </span>
        <div class="catev" data-testid="cat-evidence">
          {nGraded ? <span class={`mapgrade mapgrade--${best}`}>{best}</span> : <span class="mapgrade mapgrade--none">–</span>}
          <span>
            <b>{nGraded ? `${nGraded} graded food${nGraded === 1 ? '' : 's'} or supplement${nGraded === 1 ? '' : 's'}` : 'Nothing graded for this category yet'}</b>
            <span class="small">{nA ? `${nA} at grade A · ` : ''}grades from data pack {p.pack}, 2024–2026 studies</span>
          </span>
        </div>
        {hasLifestyle() && <CategoryLifestyle cat={c.id} />}
        <h3 class="eyebrow">What Moves It</h3>
        {p.schema === 2 ? <PackFoods cat={c.id} /> : <Foods cat={c.id} />}
        {supps.length ? (
          <>
            <h3 class="eyebrow">Supplements Graded for This Category</h3>
            {supps.map((sp) => <Supplement key={sp.ingredient.id} sp={sp} />)}
          </>
        ) : (
          <p class="small" data-testid="cat-no-supps">No supplement is graded here: none has enough 2024–26 human evidence for this role.</p>
        )}
        {watchRows.length > 0 && (
          <details class="metwatch" data-testid="cat-watch">
            <summary>Not enough evidence yet ({watchRows.length})</summary>
            {watchRows.map((w) => (
              <div class="metwatch__row" key={w.name}>
                <span><b>{w.name}</b><span class="small">{w.reason}</span></span>
                <span class={`pill metgrade--${w.grade}`}>{w.grade}</span>
              </div>
            ))}
          </details>
        )}
      </section>

      {limits.length > 0 && <Limits limits={limits} />}

      <WhatItReflects c={c} />

      {systems.length > 0 && (
        <section class="card fcard" aria-labelledby="cat-link">
          <h2 class="fcard__title" id="cat-link"><HeadIcon f="evidence" />Cell Systems Behind It</h2>
          <div class="chips">
            {systems.map((x) => <a class="chip" key={x!.id} href={`#/library/system/${x!.id}`}>{x!.name}</a>)}
          </div>
          <p class="small">Each opens its page in Library. The Map’s overview shows how they link to the capacities.</p>
        </section>
      )}
    </main>
  );
}

const EXPLAIN = (explain as { categories: Record<string, { simply: string; science: string }> }).categories;

/** What It Reflects, Simply or Science (board 62); the data pack's definition where the content has no entry. */
function WhatItReflects({ c }: { c: Category }) {
  const [mode, setMode] = useState<'simply' | 'science'>('simply');
  const e = EXPLAIN[String(c.id)];
  if (!e && !c.definition) return null;
  return (
    <section class="card fcard" aria-labelledby="cat-what" data-testid="cat-what">
      <div class="metwhat__head">
        <h2 class="fcard__title" id="cat-what"><HeadIcon f="insight" />What It Reflects</h2>
        {e && (
          <div class="segmented metwhat__toggle" role="group" aria-label="Explanation">
            <button type="button" aria-pressed={mode === 'simply'} onClick={() => setMode('simply')}>Simply</button>
            <button type="button" aria-pressed={mode === 'science'} onClick={() => setMode('science')}>Science</button>
          </div>
        )}
      </div>
      <p class="metbody" data-testid={`cat-${e ? mode : 'definition'}`}>{e ? e[mode] : c.definition}</p>
    </section>
  );
}

const VALIDITY_CLASS: Record<string, string> = { Established: 'est', 'Useful with limits': 'use', 'Research only': 'res', 'Not recommended': 'not' };

const TIER_LONG: Record<string, string> = { R: 'routine lab', S: 'specialty lab or clinic', F: 'home or field test', X: 'research only' };

function Reading({ v, st, s }: { v: MarkerView; st: CategoryStatus; s: Science | null }) {
  const m = metric(v.metric);
  const ref = v.ref && !v.ref.none ? v.ref : null;
  const noVerdict = st !== 'scored';
  return (
    <div class="metmarker" data-testid={`read-${v.metric}`}>
      <span class="metmarker__head">
        <b>{m.label}</b>
        {ref && <span class="small">{ref.better && !noVerdict ? `${ref.better} is better` : 'no verdict'}</span>}
      </span>
      {ref && v.refs && v.you !== null && <Bars v={v} />}
      {ref && v.refs && v.you !== null && !noVerdict && <VerdictLine v={v} />}
      <span class="icard__last" data-testid={`last-${v.metric}`}>Last reading <b>{readingText(v.metric, v.row.value)}</b> · {readingDay(v.row.date)}{v.row.estimate || m.estimate ? ' · estimate' : ''}</span>
      {s && <RangeLine s={s} v={v} />}
      {ref ? (
        <span class="small">{ref.label}{ref.unit ? `, ${ref.unit}` : ''} · {ref.population}{ref.typical && s ? `. ${s.typicalNote}` : ''}</span>
      ) : v.ref?.none ? (
        <span class="small">{v.ref.none}</span>
      ) : (
        <span class="small">No published value by age for this marker yet: your own trend.</span>
      )}
    </div>
  );
}

const PLACE_WORD = { below: 'Yours is below it.', within: 'Yours is within it.', above: 'Yours is above it.' } as const;

/** A healthy range under a reading: sourced where one value fits all adults, else the range the lab printed. */
function RangeLine({ s, v }: { s: Science; v: MarkerView }) {
  const r = rangeFor(s, v.metric);
  if (!r) return null;
  const m = metric(v.metric);
  const src = r.source ? s.sources[r.source] : undefined;
  const place = rangePlace(r, v.row.value, v.row);
  const n = (x: number) => Number(x.toFixed(m.decimals ?? 1));
  const cite = src ? <> (<a href={src.url} target="_blank" rel="noopener">{src.cite}</a>)</> : null;
  if (r.lab) {
    const has = v.row.refLow !== undefined || v.row.refHigh !== undefined;
    return (
      <p class="metrange" data-testid={`range-${v.metric}`}>
        {place && <StatusDot tone={place === 'within' ? 'good' : 'watch'} />}
        <span>
          {has ? <><b>Your lab’s range:</b> {v.row.refLow !== undefined ? n(v.row.refLow) : '…'}–{v.row.refHigh !== undefined ? n(v.row.refHigh) : '…'} {m.unit}. {place ? PLACE_WORD[place] : ''}</> : <>{r.text}; this reading has no printed range stored.</>}
          {has && <span class="small"> {r.text}{cite}.</span>}
          {!has && cite}
        </span>
      </p>
    );
  }
  return (
    <p class="metrange" data-testid={`range-${v.metric}`}>
      {place && <StatusDot tone={place === 'within' ? 'good' : 'watch'} />}
      <span><b>Healthy range:</b> {r.text}{cite}. {place ? PLACE_WORD[place] : ''}</span>
    </p>
  );
}

/** Age 25, you and your age on one scale (the largest fills 85%), as on Health Score. */
function Bars({ v }: { v: MarkerView }) {
  const refs = v.refs!;
  const rows: [string, number | null, string][] = [
    [`Age ${YOUNG_AGE}`, refs.young.value, 'young'],
    ['You', v.you, 'you'],
    ...(refs.yours && !refs.same ? [['Your age', refs.yours.value, 'peer'] as [string, number, string]] : [])
  ];
  const max = Math.max(...rows.map((x) => x[1] ?? 0)) / 0.85 || 1;
  return (
    <span class="hs-bars" data-testid={`bars-${v.metric}`}>
      {rows.map(([label, val, k]) => (
        <span class={`hs-bar hs-bar--${k}`} key={k}>
          <span class="hs-bar__label">{label}</span>
          <span class="hs-bar__track">{val !== null && <span class="hs-bar__fill" style={{ width: `${(100 * val) / max}%` }} />}</span>
          <span class="hs-bar__value">{val === null ? '—' : fmt(val)}</span>
        </span>
      ))}
    </span>
  );
}

function VerdictLine({ v }: { v: MarkerView }) {
  if (!v.real) return <p class="small" data-testid={`verdict-${v.metric}`}>An estimate or undated reading: bars only, no age reading.</p>;
  const yours = v.refs?.yours;
  if (!yours) return <p class="small" data-testid={`verdict-${v.metric}`}>Add your birth date in Profile to compare with your age.</p>;
  const rl = v.readsLike;
  const word = v.verdict === 'better' ? 'Better than your age’s value.' : v.verdict === 'same' ? 'Level with your age’s value.' : v.verdict === 'worse' ? 'Behind your age’s value.' : null;
  const like =
    rl?.kind === 'age' ? `Reads like about ${rl.age}.` :
    rl?.kind === 'younger' ? `Reads like ${rl.age} or younger.` :
    rl?.kind === 'older' ? `Beyond the oldest band, ${rl.label}.` :
    rl?.kind === 'peak' ? `No “reads like” age: the values peak at ${rl.label}, not at ${YOUNG_AGE}.` : null;
  return (
    <p class="metverdict" data-testid={`verdict-${v.metric}`}>
      <StatusDot tone={v.verdict === 'better' || v.verdict === 'same' ? 'good' : v.verdict === 'worse' ? 'watch' : 'none'} />
      <span>{word && <b>{word}</b>} {like}</span>
    </p>
  );
}

/**
 * Foods and practices graded for this category, from the data pack (schema 2: the merged workbook grades foods row by
 * row like supplements; 1.10.0-alpha.61). Grade A and B open, C and D folded; grades and words are the workbook's.
 */
function PackFoods({ cat }: { cat: number }) {
  const p = pack.value!;
  const byId = new Map(p.ingredients.map((i) => [i.id, i]));
  const rows = p.rows
    .filter((r) => r.categoryId === cat && byId.has(r.ingredientId) && !isProduct(byId.get(r.ingredientId)!))
    .map((r) => ({ r, i: byId.get(r.ingredientId)! }))
    .sort((a, b) => gradeRank(a.r.grade) - gradeRank(b.r.grade) || verdictRank(a.i.verdict) - verdictRank(b.i.verdict) || a.i.name.localeCompare(b.i.name));
  if (!rows.length) return null;
  const open = rows.filter((x) => x.r.grade === 'A' || x.r.grade === 'B');
  const rest = rows.filter((x) => !(x.r.grade === 'A' || x.r.grade === 'B'));
  const one = (x: (typeof rows)[number]) => (
    <div class="metsupp" key={x.i.id} data-testid={`pfood-${x.i.id}`}>
      <span class="metsupp__head">
        <b>{x.i.name}</b>
        <span class={`pill metgrade--${x.r.grade}`}>{x.r.grade} here</span>
      </span>
      <span class="small">
        {[typeOf(x.i) === 'Practice' ? 'Practice' : null, verdictWord(x.i.verdict), x.r.doseG ? `${formatDose(x.r.doseG)} a day in the studies` : null, x.r.preparation && x.r.preparation !== 'As sold' ? x.r.preparation : null].filter(Boolean).join(' · ')}
      </span>
      {x.r.finding && <span class="small">{x.r.finding}</span>}
      {x.r.sourcing && x.r.sourcing !== 'None' && <span class="small">Sourcing: {x.r.sourcing}</span>}
    </div>
  );
  return (
    <div class="metfoods" data-testid="cat-foods">
      <h3 class="eyebrow">Foods</h3>
      {open.length ? open.map(one) : <p class="small" data-testid="cat-no-foods">No food or practice has a grade A or B benefit for this category.</p>}
      {rest.length > 0 && (
        <details class="metwatch" data-testid="cat-foods-rest">
          <summary>Graded C or D ({rest.length})</summary>
          {rest.map(one)}
        </details>
      )}
      <p class="small">Grades for this category from workbook {p.source.workbook.replace(/^.*_(v\d+)\.xlsx$/i, '$1')}, 2024–2026 studies. Amounts are what the studies used, not a target.</p>
    </div>
  );
}

const FOOD_PILL: Record<string, string> = {
  trial: 'pill--ok', claim: 'pill--ok', high: 'pill--ok', meets: 'pill--ok', source: 'pill--info', low: 'pill--info',
  small: 'pill--grey', below: 'pill--grey', amount: 'pill--grey', notindata: 'pill--grey', lab: 'pill--grey', unsupported: 'pill--warn'
};

/** Foods from workbook v10, graded row by row (src/markers/foods.ts): the supported ones open, the rest folded. */
function Foods({ cat }: { cat: number }) {
  const content = useFoods();
  const p = pack.value;
  if (!content || !p) return <p class="small" aria-busy="true">Loading foods…</p>;
  const views = categoryFoods(p, content, cat);
  if (!views.length) return null;
  const open = views.filter(isOpen);
  const rest = views.filter((v) => !isOpen(v));
  return (
    <div class="metfoods" data-testid="cat-foods">
      <h3 class="eyebrow">Foods</h3>
      {open.length ? open.map((v) => <Food key={v.row.food} v={v} />) : <p class="small" data-testid="cat-no-foods">None of this category's foods is graded: their reasons rest on laboratory studies or on values the workbook does not give.</p>}
      {rest.length > 0 && (
        <details class="metwatch" data-testid="cat-foods-rest">
          <summary>Listed for other reasons ({rest.length})</summary>
          {rest.map((v) => <Food key={v.row.food} v={v} />)}
        </details>
      )}
      <p class="small">Per serving, from workbook {content.workbook.file.replace(/^.*_(v\d+)\.xlsx$/i, '$1')} (USDA values). High: 20% or more of the Daily Value; source: 10–19% (FDA). Claims are the EU's authorised health claims.</p>
    </div>
  );
}

function Food({ v }: { v: FoodView }) {
  const missing = (v.row.notInData ?? []).map((n) => NOT_IN_DATA_LABEL[n] ?? n);
  return (
    <div class="metsupp" data-testid={`food-${v.row.food}`}>
      <span class="metsupp__head"><b>{v.name}</b><span class={`pill ${FOOD_PILL[v.level]}`} data-testid={`food-level-${v.row.food}`}>{LEVEL_TEXT[v.level]}</span></span>
      <span class="small">{v.row.g} g serving{v.lines.length ? ` · ${v.lines.map((l) => `${lowerFirst(l.label)} ${amount(l.amount, l.unit)}${l.dv !== null ? ` (${Math.round(l.dv * 100)}% DV)` : ''}`).join(', ')}` : ''}</span>
      <span class="small">{v.row.why}{v.refText ? ` Claim amount: ${v.refText}.` : ''}</span>
      {v.graded.map((g) => (
        <span class="small" key={g.ingredientId} data-testid={`food-pack-${v.row.food}-${g.ingredientId}`}>
          Data pack: {g.name}, {g.grade ? <span class={`pill metgrade--${g.grade}`}>{g.grade} here</span> : g.verdict.toLowerCase()}
        </span>
      ))}
      {v.flags.map((f) => (
        <span class="small small--warn" key={f.nutrientId} data-testid={`food-flag-${v.row.food}-${f.nutrientId}`}>
          One serving gives {amount(f.amount, f.unit)} {lowerFirst(f.label.split(' (')[0]!)}, {f.over ? 'above' : 'close to'} the {f.ul} {f.unit} upper limit for a whole day.
        </span>
      ))}
      {missing.length > 0 && <span class="small">Not in the workbook: {missing.join(', ')}.</span>}
      <span class="small metfood__src">
        {v.sources.map((s) => <span key={s.url}><a href={s.url} target="_blank" rel="noopener" title={s.label}>{s.cite}</a> · </span>)}
        Workbook row {v.row.row}: {v.row.group} · {v.row.reason}
      </span>
    </div>
  );
}

function Supplement({ sp }: { sp: SupplementView }) {
  const i = sp.ingredient;
  return (
    <div class="metsupp" data-testid={`supp-${i.id}`}>
      <span class="metsupp__head"><b>{i.name}</b><span class={`pill metgrade--${sp.grade}`}>{sp.grade} here</span></span>
      <span class="small">{sp.doseG ? `${formatDose(sp.doseG)}${/match days only/i.test(i.doseBasis ?? '') ? ' on match days' : ' a day'}` : 'Dose not set'}{i.timing ? ` · ${i.timing}` : ''}</span>
      {sp.rationale && <span class="small">{sp.rationale}</span>}
      {sp.delivers.length > 0 && (
        <span class="metsupp__gives">
          Delivers {sp.delivers.map((x) => `${lowerFirst(x.label.split(' (')[0]!)} ${amount(x.amount, x.unit)}${x.dv !== null ? ` (${Math.round(x.dv * 100)}% DV)` : ''}`).join(', ')}
          {sp.approximate && <span class="small--warn" title={i.compositionSource ?? undefined}> · approximate{/v04/i.test(i.compositionSource ?? '') ? ' (composition from v04)' : ' composition'}</span>}
        </span>
      )}
      {sp.inStack && <span class="metstack" data-testid={`instack-${i.id}`}>In your stack</span>}
    </div>
  );
}

function amount(v: number, unit: string): string {
  const n = v >= 100 ? Math.round(v) : v >= 10 ? Number(v.toFixed(1)) : Number(v.toFixed(2));
  return `${n} ${unit}`;
}

const STATUS_PILL: Record<string, string> = { 'Within UL': 'pill--ok', 'Near UL': 'pill--warn', 'Above UL': 'pill--alert', 'No UL': 'pill--grey' };
const STATUS_WORD: Record<string, string> = { 'Within UL': 'Within', 'Near UL': 'Near', 'Above UL': 'Above', 'No UL': '—' };

function Limits({ limits }: { limits: LimitFlag[] }) {
  const notes = limits.filter((f) => f.status !== 'Within UL' && f.limit.note);
  return (
    <section class="card fcard" aria-labelledby="cat-lim" data-testid="cat-limits">
      <h2 class="fcard__title" id="cat-lim"><HeadIcon f="stack" />Your Stack Against the Limits</h2>
      <table class="mettable">
        <thead>
          <tr><th scope="col">Nutrient</th><th scope="col" class="num">A day</th><th scope="col">Limit</th><th scope="col">Status</th></tr>
        </thead>
        <tbody>
          {limits.map((f) => (
            <tr key={f.limit.nutrientId} data-testid={`limit-${f.limit.nutrientId}`}>
              <th scope="row">{f.limit.label}</th>
              <td class="num">{amount(f.compared, f.limit.unit ?? '')}</td>
              <td>{amount(f.limit.strictestUl ?? 0, f.limit.unit ?? '')}, {f.supplementOnly ? 'supplement forms' : 'all intake'}</td>
              <td><span class={`pill ${STATUS_PILL[f.status] ?? 'pill--grey'}`}>{STATUS_WORD[f.status] ?? f.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="small">Your stack, as the Stack check counts it. Limits for supplement forms leave out the food powders (beetroot, spirulina and the like); limits on all intake add your usual diet from Profile.</p>
      {notes.map((f) => <p class="small" key={f.limit.nutrientId}>{f.limit.label}: {f.limit.note}</p>)}
    </section>
  );
}
