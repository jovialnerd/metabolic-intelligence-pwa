import './hero.css';
import type { MarkerLog } from '../data/db';
import { formatDay, isUndated } from '../markers/dates';
import { useMarkerRows, useProfile } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { ageOn } from '../markers/profile';
import { MEASURABLE, SPECIALTY, UNMEASURED } from '../markers/systems';
import { metric } from '../metrics/registry';
import { ageRefs, refFor, useScience, YOUNG_AGE, type AgeRefs, type Science, type ScienceRef } from '../content/science';
import { CAPACITIES, capacityReading, type CapacityDef } from '../health/capacities';
import { pack } from '../data/pack-state';
import { capacityByKey, capacityLinks, alsoFeeds, type CapLink } from '../health/capacity-links';
export { yourCapacity } from '../health/capacity-links';
import { TIER_EASE } from '../markers/families';
import { provenance, provenanceText } from '../markers/provenance';
import type { Category } from '../data/pack-types';
import { comparable, shown } from './AgeRef';
import { localDay } from '../ui/day';
import { FocusHead, StatusDot } from './FocusCards';
import { ICON, Icon } from './TodayCards';
import { useEffect } from 'preact/hooks';
import { MapCrumb, MapHead, mapFrom } from './MapHead';
import { MapGraph } from './MapGraph';
import { CatRow, catState } from './MapRows';
import { capShort } from '../setup/blueprint';
import { planOf } from '../setup/polar';
import { setup } from '../setup/setup';
import { coachOnly as onlyCoach } from '../setup/opens';
import { nextBest, TIER_LONG, type NextBest } from '../health/next-best';
import { TIER_WORD } from '../markers/families';
import { ageRefText } from './AgeRef';
import { HeadIcon } from '../ui/head-icons';

/**
 * Today › Health Score (1.10.0-alpha.19): the 8 performance capacities, each as your own latest reading beside
 * the published value at 25 and at your own age. It no longer uses the BioAge dashboard's model: its
 * "peak at 33" and "typical at 65" percentages and its supplement-point scores have no source, so they are gone.
 */

const HEART = 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20zM7 12h2.5l1.5-2.5 2 4.5 1.5-2H17';

/** An icon and tone for a capacity. */
const LOOK: Record<string, [string, string]> = {
  aerobic: ['M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7', 'tone-teal'],
  strength: ['M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12', 'icon--sun'],
  // 1.10.0-alpha.31: Athletic Drive (Power Output before), with the runner of welcome 1 and board 77
  power: ['M14.5 3.2a1.7 1.7 0 1 0 .01 0M8.5 9.5l4.2-1.6 3.1 3.6 3.2.6M12.7 7.9 10.6 13M10.6 13l3.2 3.1-1 4.9M10.6 13l-3 4.2H4.5', 'icon--sun'],
  recovery: [ICON.moon, 'tone-sleep'],
  protein: ['M4 20c8 0 16-6 16-16C10 4 4 10 4 20zM4 20l8-8', 'tone-good'],
  metabolic: ['M7 7h11l-3-3M17 17H6l3 3', 'icon--accent'],
  injury: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'tone-teal'],
  neuromuscular: [ICON.pulse, 'tone-pink']
};

const ALL_SYSTEMS = [...MEASURABLE, ...SPECIALTY, ...UNMEASURED];

/** A cell system as Map › Systems words it, and what measures it there. */
function systemLine(id: string, latest: Map<string, MarkerLog>): { name: string; text: string; tone: 'good' | 'watch' | 'none' } {
  const def = ALL_SYSTEMS.find((s) => s.id === id);
  const name = def?.name ?? id;
  if (!def) return { name, text: 'Not in the app’s system list', tone: 'none' };
  if (def.markers) {
    const r = def.markers.map((m) => latest.get(m)).find(Boolean);
    if (r) return { name, text: `${metric(r.metric).label} ${shown(r.metric, r, latest)}${r.estimate ? ' · estimate' : ''}`, tone: !r.estimate || metric(r.metric).estimate ? 'good' : 'watch' };
    return { name, text: `Not measured yet: ${def.markers.map((m) => metric(m).label).join(' or ')}`, tone: 'none' };
  }
  if (def.test) return { name, text: `Specialty test: ${def.test}`, tone: 'watch' };
  return { name, text: 'No human marker yet', tone: 'none' };
}

interface CapView {
  c: CapacityDef;
  r?: MarkerLog;
  ref?: ScienceRef;
  refs?: AgeRefs | null;
  /** The reading in the reference's unit, when it can stand beside it. */
  you: number | null;
}

/** Everything the tab, a capacity's page and the My Focus card show: one reading, so they always agree. */
function useCapacities(): { views: CapView[]; age: number | null; s: Science | null; ready: boolean } {
  const rows = useMarkerRows();
  const profile = useProfile();
  const s = useScience();
  const age = profile ? ageOn(profile, localDay()) : null;
  const latest = latestByMetric(rows ?? []);
  const views = CAPACITIES.map((c): CapView => {
    const r = capacityReading(c, latest);
    const ref = r && s ? refFor(s, r.metric) : s ? refFor(s, c.metrics[0]!) : undefined;
    const refs = ref && !ref.none ? ageRefs(ref, age) : null;
    return { c, r, ref, refs, you: r && ref && !ref.none ? comparable(ref, r, latest, rows ?? []) : null };
  });
  return { views, age, s, ready: !!rows && !!s };
}

const fmt = (v: number) => String(Number(v.toFixed(2)));

/** Age 25, you and your age, as bars on one scale (the largest of the three fills 85%). */
function Bars({ v, big }: { v: CapView; big?: boolean }) {
  const { refs, you, ref } = v;
  if (!refs || !ref) return null;
  const rows: [string, number | null, string, string?][] = [
    [`Age ${YOUNG_AGE}`, refs.young.value, 'young', refs.young.label],
    ['You', you, 'you'],
    ...(refs.yours && !refs.same ? [['Your age', refs.yours.value, 'peer', `${refs.yours.label}${refs.yours.nearest ? ', nearest band' : ''}`] as [string, number, string, string]] : [])
  ];
  const max = Math.max(...rows.map((x) => x[1] ?? 0)) / 0.85 || 1;
  return (
    <span class={`hs-bars${big ? ' hs-bars--big' : ''}`} data-testid={`bars-${v.c.id}`}>
      {rows.map(([label, val, k, note]) => (
        <span class={`hs-bar hs-bar--${k}`} key={k}>
          <span class="hs-bar__label">{label}{big && note && <span class="hs-bar__note">{note}</span>}</span>
          <span class="hs-bar__track">{val !== null && <span class="hs-bar__fill" style={{ width: `${(100 * val) / max}%` }}>{big ? `${fmt(val)} ${ref.unit}` : ''}</span>}</span>
          {!big && <span class="hs-bar__value">{val === null ? '—' : fmt(val)}</span>}
        </span>
      ))}
    </span>
  );
}

/** The reading, or what would measure it. */
function readingText(v: CapView, latest: Map<string, MarkerLog>): string {
  if (!v.r) return `Not tested yet · ${v.c.how}`;
  // Metabolic flexibility (1.10.0-alpha.26): HOMA-IR needs the glucose drawn the same morning as the insulin.
  if (v.ref?.derive === 'homa')
    return v.you === null
      ? `Fasting insulin ${shown(v.r.metric, v.r, latest)} · ${formatDay(v.r.date)} · add the fasting glucose from the same draw for HOMA-IR`
      : `HOMA-IR ${fmt(v.you)}, from fasting insulin and glucose · ${formatDay(v.r.date)}`;
  return `${metric(v.r.metric).label} ${shown(v.r.metric, v.r, latest)} · ${isUndated(v.r.date) ? 'undated' : formatDay(v.r.date)}${v.r.estimate ? ' · estimate' : ''}`;
}

/** What the comparison rests on, or why there is none. */
function refNote(v: CapView, age: number | null): string {
  if (!v.ref) return 'No published reference by age for this measure yet: your own trend.';
  if (v.ref.none) return v.ref.none;
  const unit = v.ref.unit ? `, ${v.ref.unit}` : '';
  const tail = v.refs?.yours ? `your age (${Math.floor(age!)}): ${v.refs.yours.label}${v.refs.yours.nearest ? ', the nearest band' : ''}` : 'add your birth date in Profile for your age’s value';
  return `${v.ref.label}${unit}; ${tail}.`;
}

const sysName = (id: string) => (ALL_SYSTEMS.find((x) => x.id === id)?.name ?? id).replace(/\s*\(.*\)$/, '');

/** Map › Capacities, all 8 (#/markers/caps): Health Score until 1.10.0-alpha.43, the top of the Capacities lens. */
export function CapacitiesAll() {
  const { views, age, ready } = useCapacities();
  const rows = useMarkerRows();
  const head = (
    <>
      <MapHead current="cap" />
      <MapCrumb steps={[['Map'], ['All 8 capacities']]} />
    </>
  );
  if (!ready) return <main class="screen" aria-busy="true">{head}</main>;
  const latest = latestByMetric(rows ?? []);
  const measured = views.filter((v) => v.r).length;
  const withRef = views.filter((v) => v.refs && v.you !== null).length;
  return (
    <main class="screen" data-testid="map-caps">
      {head}
      <section class="card fcard" aria-labelledby="hs-h" data-testid="health-summary">
        <span class="fcard__title" id="hs-h"><Icon d={HEART} size={20} class="tone-good" />Capabilities</span>
        <span class="fcard__huge" data-testid="health-score">{measured}<small> of {views.length} measured</small></span>
        <p class="small" data-testid="health-ages">
          Each capacity: your latest measurement beside published values at {YOUNG_AGE} and at {age === null ? 'your age' : `your age, ${Math.floor(age)}`}. {withRef} can be compared now.
          {age === null && <> Add your birth date in <a href="#/markers/profile">Profile</a> for your age’s values.</>}
        </p>
        <span class="fcard__line fcard__line--top">
          <StatusDot tone={measured ? 'good' : 'none'} />
          <span><b>Your measurements only.</b> No supplement points and no projections; the old dashboard’s fixed-age percentages are not used.</span>
        </span>
      </section>
      <div class="tabhead tabhead--sub">
        <h2 data-testid="cap-heading">Core Metabolic Capacities</h2>
      </div>
      {views.map((v, i) => {
        const [icon, tone] = LOOK[v.c.id]!;
        return (
          <a class="card fcard hs-cap" key={v.c.id} href={`#/markers/cap/${v.c.id}`} data-testid={`cap-${i}`}>
            <FocusHead icon={icon} tone={tone} title={v.c.name} />
            <Bars v={v} />
            <span class={`fcard__line${v.r ? '' : ' fcard__line--muted'}`}>
              <StatusDot tone={v.r ? 'good' : 'none'} />
              {readingText(v, latest)}
            </span>
          </a>
        );
      })}
      <section class="card">
        <h2>Where This Comes From</h2>
        <p class="small">The references are published values for all adults (one value; where a study reports two groups, their midpoint), from the sources on each capacity’s page. The capacities and the systems behind them follow the BioAge dashboard’s Performance Impact tab.</p>
        <a href="#/train/rfd">Field tests that measure the rest: Train › RFD</a>
      </section>
    </main>
  );
}

/**
 * Map › one capacity (#/markers/cap/<id>; board 95): the overview graph, the categories behind it (measured first,
 * then the easiest to measure, each with how fresh it is), and what Health Score's page showed: your measurement
 * beside the values at 25 and at your age, and the cell systems behind it.
 */
export function CapacityScreen({ capKey }: { capKey: string }) {
  const { views, age, s, ready } = useCapacities();
  const rows = useMarkerRows();
  const want = capacityByKey(capKey)?.id;
  const v = views.find((x) => x.c.id === want) ?? views[0]!;
  useEffect(() => { mapFrom.value = v.c.id; }, [v.c.id]);
  const short = capShort(v.c.name);
  const head = (
    <>
      <MapHead current="cap" />
      <MapCrumb steps={[['Map', '#/markers/caps'], [short]]} />
    </>
  );
  const p = pack.value;
  if (!ready || !s || !p) return <main class="screen" aria-busy="true">{head}</main>;
  const today = localDay();
  const latest = latestByMetric(rows ?? []);
  const [icon, tone] = LOOK[v.c.id]!;
  const src = v.ref ? s.sources[v.ref.source] : undefined;
  const cats = capacityLinks(v.c)
    .map((l) => ({ l, c: p.categories.find((x) => x.id === l.id) }))
    .filter((x): x is { l: CapLink; c: Category } => !!x.c)
    .map(({ l, c }) => ({ l, c, st: catState(c, latest) }));
  cats.sort((a, b) => Number(b.st.measured > 0) - Number(a.st.measured > 0) || TIER_EASE.indexOf(a.st.easiest) - TIER_EASE.indexOf(b.st.easiest));
  const lit = cats.filter((x) => x.st.measured > 0).length;
  const st = setup.value;
  const plan = st && !st.kept ? planOf(st) : null;
  const mine = !!plan && plan.rule.cap === v.c.id;
  const coachOnly = onlyCoach(st);
  const firstNode = mine && !coachOnly && !latest.has(plan.test.metric) && lit === 0;
  // board 87: on your capacity, the reading to add next (the first-node card stands in while nothing is measured)
  const best = mine && !coachOnly ? nextBest(capacityLinks(v.c), p.categories, latest, s, !!st?.has?.includes('watch')) : [];
  const catName = (id: number) => p.categories.find((c) => c.id === id)?.name ?? String(id);
  return (
    <main class="screen" data-testid="health-detail" data-cap={v.c.id}>
      {head}
      <section class="mapov" aria-label="Overview" data-testid="map-overview">
        <div class="mapov__top">
          <span>Overview · <b data-testid="map-lit">{lit} of {cats.length}</b> measured</span>
          <span>Tap a capacity or a node</span>
        </div>
        <MapGraph capId={v.c.id} measured={(id) => cats.some((x) => x.c.id === id && x.st.measured > 0)} catName={catName} />
        <div class="mapov__key" aria-hidden="true"><span><i class="mapk mapk--on" />Measured</span><span><i class="mapk mapk--off" />Not yet</span></div>
      </section>
      {firstNode && plan && (
        <section class="card fcard uxhero uxhero--soft" aria-labelledby="hd-first" data-testid="detail-first-node">
          <h2 id="hd-first" class="fcard__title">Light Your First Node</h2>
          <p class="small">{plan.test.title}: {plan.test.text}</p>
          <a class="btn btn--primary btn--block uxcta" href="#/today/checkin" data-testid="detail-first-go">Take My First Reading ›</a>
        </section>
      )}
      {mine && !coachOnly && <NextBestCard list={best} short={short} age={age} hero={!firstNode} hasWatch={!!st?.has?.includes('watch')} />}
      <section class="card fcard" aria-labelledby="hd-cats" data-testid="detail-categories">
        <span class="fcard__head">
          <h2 class="fcard__title" id="hd-cats"><Icon d={icon} size={20} class={tone} />{v.c.name}</h2>
          <span class="pill pill--grey" data-testid="cap-lit">{lit} of {cats.length}</span>
        </span>
        <p class="small" data-testid="detail-leans">
          {mine ? `The capacity ${plan.sport ?? 'your goal'} leans on. ` : ''}The categories behind it, measured first, then the easiest to measure. Each opens its markers, your values and their sources.
        </p>
        <div class="sysrows">
          {cats.map(({ l, c, st: cs }) => (
            <CatRow key={c.id} c={c} st={cs} today={today} href={`#/markers/cat/${c.id}`} testid={`detail-cat-${c.id}`}
              note={[l.via ? `Through ${sysName(l.via)}` : 'Measures it directly', alsoFeeds(c.id, v.c.id)].filter(Boolean).join(' · ')} />
          ))}
        </div>
      </section>
      <section class="card fcard" aria-labelledby="hd-model" data-testid="detail-refs">
        <h2 id="hd-model" class="fcard__title">{v.refs ? `Age ${YOUNG_AGE} · You · ${v.refs.yours && !v.refs.same ? `Age ${v.refs.yours.label}` : 'Your Age'}` : 'Your measurement'}</h2>
        <Bars v={v} big />
        <p class="small" data-testid="detail-how">{refNote(v, age)}</p>
        {v.ref && src && !v.ref.none && (
          <p class="small">
            Source: <a href={src.url} target="_blank" rel="noopener noreferrer">{src.cite}</a>, {v.ref.population}.
            {v.ref.note ? ` ${v.ref.note}` : ''}{v.ref.check ? ` ${s.checkNote}` : ''}
          </p>
        )}
      </section>
      <section class="card fcard" aria-labelledby="hd-meas" data-testid="detail-measured">
        <h2 id="hd-meas" class="fcard__title"><StatusDot tone={v.r ? 'good' : 'none'} />{v.r ? 'Your Measurement' : 'Not Measured Yet'}</h2>
        {v.r && <span class="fcard__big">{v.ref?.derive === 'homa' && v.you !== null ? `HOMA-IR ${fmt(v.you)}` : shown(v.r.metric, v.r, latest)}</span>}
        <span class="small">{readingText(v, latest)}</span>
        {v.r && <span class="small" data-testid="detail-prov">{provLine(rows ?? [], v.r.metric, today)}</span>}
        {v.c.goal && <a href={v.c.goal}>Why it changes with age, and what to do: the power goal path ›</a>}
      </section>
      <section class="card fcard" aria-labelledby="hd-sys" data-testid="detail-systems">
        <span class="fcard__head">
          <h2 class="fcard__title" id="hd-sys"><HeadIcon f="evidence" />Systems Behind It</h2>
          <a class="fcard__more" href="#/markers/systems" data-testid="map-systems-link">All 20 ›</a>
        </span>
        <div class="sysrows">
          {v.c.systems.map((id) => {
            const l = systemLine(id, latest);
            return (
              <a class="sysrow" key={id} href={`#/library/system/${id}`}>
                <span class="sysrow__name">
                  <b>{l.name}</b>
                  <span class={`sysrow__sig${l.tone === 'good' ? '' : ' sysrow__sig--muted'}`}><StatusDot tone={l.tone} />{l.text}</span>
                </span>
              </a>
            );
          })}
        </div>
        <p class="small">Each opens its page in Library, with the science behind it.</p>
      </section>
    </main>
  );
}

/** Where a value came from: its source, how many readings, the last one and whether a new one is due. */
function provLine(rows: MarkerLog[], metricId: string, today: string): string {
  const pv = provenance(rows, metricId, today);
  return pv ? provenanceText(pv) : '';
}

/** My Focus card: how many capacities are measured, and the first one with references. */
export function FocusHealth() {
  const { views, ready } = useCapacities();
  if (!ready) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const n = views.filter((v) => v.r).length;
  const first = views.find((v) => v.refs && v.you !== null);
  return (
    <a class="card fcard" href="#/markers/caps" data-testid="focus-health">
      <FocusHead icon={HEART} tone="tone-good" title="Capabilities" more="Capacities" />
      <span class="fcard__big">{n}<small> of {views.length} capacities measured</small></span>
      {first && (
        <span class="fcard__line" data-testid="focus-health-line">
          <StatusDot tone="good" />
          {`${first.c.name.split(' (')[0]}: you ${fmt(first.you!)} · age ${YOUNG_AGE} ${fmt(first.refs!.young.value)}${first.refs!.yours && !first.refs!.same ? ` · your age ${fmt(first.refs!.yours.value)}` : ''} ${first.ref!.unit}`}
        </span>
      )}
    </a>
  );
}

/**
 * Your Next Best Reading (board 87, 1.10.0-alpha.45): the marker to add next for your capacity, why, and the two after
 * it. While nothing is measured the first-node card leads, so this shows only the list.
 */
function NextBestCard({ list, short, age, hero, hasWatch }: { list: NextBest[]; short: string; age: number | null; hero: boolean; hasWatch: boolean }) {
  const n = list[0];
  const then = hero ? list.slice(1, 3) : list.slice(0, 3);
  const values = (x: NextBest) => (x.ref ? ageRefText(x.ref, age) : null);
  if (!n) {
    return (
      <section class="card fcard" data-testid="next-best-none">
        <h2 class="fcard__title"><HeadIcon f="blood" />Every Reading Behind {short}</h2>
        <p class="small">You measure every marker behind it that the app records. Keep them fresh: each category below says when one is due.</p>
      </section>
    );
  }
  const reasons = [
    n.via ? `Feeds ${short} through ${sysName(n.via)}` : `Measures ${short} directly`,
    n.device ? (hasWatch ? 'Your watch or strap can measure it' : 'Needs a watch, chest strap or meter') : TIER_LONG[n.tier],
    values(n) ? `Published values by age: ${values(n)}` : 'No published values by age yet: your own trend comes first'
  ];
  return (
    <>
      {hero && (
        <section class="card fcard uxhero nbr" aria-labelledby="nb-h" data-testid="next-best">
          <span class="fcard__head">
            <span class="fcard__title" id="nb-h"><Icon d={ICON.spark} size={20} class="icon--accent" />Your Next Best Reading</span>
            <span class={`maptier maptier--${n.tier}`}>{TIER_WORD[n.tier]}</span>
          </span>
          <h3 class="nbr__name" data-testid="next-best-name">{n.name}</h3>
          <p class="small">{n.cat} · {n.catName}</p>
          <ul class="nbr__why" data-testid="next-best-why">
            {reasons.map((r) => <li key={r}><Icon d={CHECK} size={16} class="icon--accent" /><span>{r}</span></li>)}
          </ul>
          <a class={`btn btn--block ${n.tier === 'F' ? 'btn--primary uxcta' : 'btn--soft'}`} href={n.href} data-testid="next-best-go">
            {n.tier === 'F' ? 'Light This Node ›' : 'Add It When You Have It ›'}
          </a>
        </section>
      )}
      {then.length > 0 && (
        <section class="card fcard" aria-labelledby="nb-then" data-testid="next-best-then">
          <h2 class="fcard__title" id="nb-then"><HeadIcon f="blood" />{hero ? 'Then' : 'Your Next Best Readings'}</h2>
          <div class="nbr__then">
            {then.map((x) => (
              <a class="nbr__row" key={x.metric} href={x.href} data-testid={`next-then-${x.metric}`}>
                <span class={`maptier maptier--${x.tier}`}>{TIER_WORD[x.tier]}</span>
                <span><b>{x.name}</b><span class="small">{x.cat} · {x.catName}{x.ref ? ' · published values by age' : ''}</span></span>
              </a>
            ))}
          </div>
          <p class="small" data-testid="next-best-how">How it picks: easiest to measure first (home, then a routine lab, then specialty), categories that measure {short} directly before indirect ones, and readings with published values by age. Research-only tests are never suggested.</p>
        </section>
      )}
    </>
  );
}

const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
