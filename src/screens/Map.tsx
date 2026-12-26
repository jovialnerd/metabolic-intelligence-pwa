import './map.css';
import { useEffect } from 'preact/hooks';
import { subparam } from '../app/router';
import { pack } from '../data/pack-state';
import { capacityByKey, capacityLinks, alsoFeeds, yourCapacity } from '../health/capacity-links';
import { headline, HIDDEN, STATUS_LONG, statusOf, type CategoryStatus } from '../markers/categories';
import { useMarkerRows } from '../markers/data';
import { isUndated } from '../markers/dates';
import { FAMILIES } from '../markers/families';
import { latestByMetric } from '../markers/latest';
import { whenText } from '../markers/provenance';
import { MEASURABLE, SPECIALTY, UNMEASURED } from '../markers/systems';
import { METRICS } from '../metrics/registry';
import { capShort } from '../setup/blueprint';
import { opensFor } from '../setup/opens';
import { setup } from '../setup/setup';
import { TIER_EASE } from '../markers/families';
import { localDay } from '../ui/day';
import { FocusBody } from './FocusBody';
import { CapacitiesAll, CapacityScreen } from './HealthScore';
import { MapHead, mapFrom } from './MapHead';
import { CatRow, catState } from './MapRows';
import { CategoryScreen, useData } from './Metabolism';
import { BodyCard, useTodayData } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

/**
 * Map (navigation build 3, 1.10.0-alpha.43; design boards 88, 95 and 96): Health Score, Body, Bio-age, Markers,
 * Systems, Metabolism and Network in one tab, seen through four lenses: Capacities, Categories, Bio-age and Body.
 * Sorted lists with a breadcrumb lead; the overview graph sits above the capacity's list. Loads on first visit.
 *
 * #/markers               your capacity (the one onboarding's plan leans on), else all 8
 * #/markers/caps          all 8 capacities (Health Score before)
 * #/markers/cap/<id>      one capacity: the graph, its categories, your measurement, its systems
 * #/markers/cats[/all]    the categories behind your capacity, or all 32 by family
 * #/markers/cat/<id>      one category: where you stand, markers, where each value came from, the evidence
 * #/markers/bioage        Bio-age (its own screen, with the lenses)
 * #/markers/body          Body
 * #/markers/values        every value, newest first, with its source (Markers before)
 */

const ALL_SYSTEMS = [...MEASURABLE, ...SPECIALTY, ...UNMEASURED];
const sysName = (id: string) => (ALL_SYSTEMS.find((x) => x.id === id)?.name ?? id).replace(/\s*\(.*\)$/, '');

export function MapHome() {
  const mine = yourCapacity();
  return mine ? <CapacityScreen capKey={mine} /> : <CapacitiesAll />;
}

export function MapCaps() {
  return <CapacitiesAll />;
}

export function MapCap() {
  return <CapacityScreen capKey={subparam.value} />;
}

export function MapCategory() {
  const id = Number(subparam.value);
  return <CategoryScreen id={Number.isFinite(id) ? id : 0} />;
}

/** Map › Categories (board 88): the ones behind your capacity, or all 32 by family, each with how fresh it is. */
export function MapCats() {
  const rows = useMarkerRows();
  const d = useData();
  const mine = yourCapacity();
  const cap = mine ? capacityByKey(mine) : undefined;
  const all = subparam.value === 'all' || !cap;
  useEffect(() => { mapFrom.value = 'cats'; }, []);
  const p = pack.value;
  if (!rows || !p || !d.ready) return <main class="screen" aria-busy="true"><MapHead current="cats" /></main>;
  const today = localDay();
  const latest = latestByMetric(rows);
  const byId = new Map(p.categories.map((c) => [c.id, c]));
  const total = p.categories.length;
  const lit = p.categories.filter((c) => catState(c, latest).measured > 0).length;
  const counts: Record<CategoryStatus, number> = { scored: 0, range: 0, needs: 0, learn: 0 };
  for (const c of p.categories) counts[statusOf(c.id)]++;
  /**
   * "3 of 3 measured read younger than your age", "Add ApoB at the next draw": a category's headline, as the
   * Metabolism list showed it, without what the row already says (not measured yet) or what the top says once
   * (add your birth date).
   */
  const line = (id: number) => {
    const c = byId.get(id)!;
    const h = headline(c, d.views(c), d.latest, d.age).line.replace(/^not measured yet;\s*/i, '');
    if (/birth date|^not measured yet$|^\d+ of \d+ markers measured$/i.test(h)) return '';
    return h.charAt(0).toUpperCase() + h.slice(1);
  };
  // your categories in your profile's order: those that measure it first (athlete), lab panels first (longevity) or
  // home tests first (everyday); the order the links come in breaks ties
  const how = opensFor(setup.value).cats;
  const rank = (l: { id: number; via: string | null }) => {
    const c = byId.get(l.id);
    const t = c ? catState(c, latest).easiest : 'X';
    if (how === 'lab') return t === 'R' ? 0 : t === 'S' ? 1 : t === 'F' ? 2 : 3;
    if (how === 'home') return TIER_EASE.indexOf(t);
    return l.via ? 1 : 0;
  };
  const links = cap ? [...capacityLinks(cap)].sort((a, b) => rank(a) - rank(b)) : [];
  const short = cap ? capShort(cap.name) : '';
  const values = [...latest.values()].filter((r) => METRICS[r.metric]?.list);
  const newest = values.filter((r) => !isUndated(r.date)).reduce<string | null>((a, r) => (!a || r.date > a ? r.date : a), null);
  return (
    <main class="screen" data-testid="map-cats">
      <MapHead current="cats" />
      {cap && (
        <nav class="segmented segmented--links mapseg2" aria-label="Which categories" data-testid="cats-switch">
          <a href="#/markers/cats" aria-current={all ? undefined : 'page'} data-testid="cats-mine">Your Categories · {links.length}</a>
          <a href="#/markers/cats/all" aria-current={all ? 'page' : undefined} data-testid="cats-all">All {total}</a>
        </nav>
      )}
      <a class="card fcard maplink" href="#/markers/values" data-testid="map-values-link">
        <span class="fcard__head">
          <span class="fcard__title"><HeadIcon f="blood" />Your Values</span>
          <span class="fcard__more">All ›</span>
        </span>
        <span class="small">
          {values.length
            ? `${values.length} value${values.length === 1 ? '' : 's'}${newest ? `, the newest ${whenText(newest, today)}` : ''}, each with its source and date.`
            : 'Nothing yet. Log a value, import an export, or bring in your dashboard’s values.'}
        </span>
      </a>
      {!all && cap ? (
        <section class="card fcard" aria-labelledby="cats-mine-h" data-testid="cats-mine-list">
          <h2 class="fcard__title" id="cats-mine-h"><HeadIcon f="blood" />Behind {short}</h2>
          <p class="small">The categories behind {short}, the capacity on your map, with how easy each is to measure.</p>
          <div class="sysrows">
            {links.map((l) => {
              const c = byId.get(l.id);
              if (!c) return null;
              return (
                <CatRow key={c.id} c={c} st={catState(c, latest)} today={today} href={`#/markers/cat/${c.id}`} chip testid={`cat-${c.id}`}
                  note={l.via ? `Feeds ${short} through ${sysName(l.via)}` : `Measures ${short} directly`} />
              );
            })}
          </div>
        </section>
      ) : (
        <>
          <section class="card fcard" aria-labelledby="cats-sum-h" data-testid="met-summary">
            <h2 class="fcard__title" id="cats-sum-h"><HeadIcon f="blood" />{total} Longevity Marker Categories</h2>
            <p class="small" data-testid="cats-count">
              {lit} of {total} measured. Grouped by family; each opens its markers, your values and their sources.
              {lit > 0 && d.age === null && <> Add your birth date in <a href="#/markers/profile">Profile</a> to compare them with your age.</>}
            </p>
            <div class="metcounts">
              {(['scored', 'range', 'needs', 'learn'] as const).map((k) => (
                <span key={k} class={`metcount metcount--${k}`} data-testid={`met-count-${k}`}><b>{counts[k]}</b> {STATUS_LONG[k]}</span>
              ))}
            </div>
          </section>
          {FAMILIES.map((f, i) => (
            <section class="card fcard" key={f.name} aria-labelledby={`fam-${i}-h`} data-testid={`fam-${i}`}>
              <h2 class="fcard__title" id={`fam-${i}-h`}><HeadIcon f="blood" />{f.name}</h2>
              <div class="sysrows">
                {f.ids.map((id) => {
                  const c = byId.get(id);
                  if (!c) return null;
                  const note = HIDDEN.includes(id) ? 'Watch-list only: no routine test yet' : [line(id), alsoFeeds(id, null)].filter(Boolean).join(' · ');
                  return <CatRow key={id} c={c} st={catState(c, latest)} today={today} href={`#/markers/cat/${id}`} chip testid={`cat-${id}`} note={note} noteId={`cat-line-${id}`} />;
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  );
}

/** Map › Body (Today › Body before): body composition, how your body feels today, and where to add a reading. */
export function MapBody() {
  const data = useTodayData();
  return (
    <main class="screen" data-testid="map-body">
      <MapHead current="body" />
      <FocusBody tab />
      <BodyCard data={data} />
      <section class="card fcard" aria-labelledby="body-add-h" data-testid="body-add">
        <h2 class="fcard__title" id="body-add-h"><HeadIcon f="blood" />Add a Reading</h2>
        <p class="small">Scale readings feed body composition and Bio-age; a DEXA scan adds bone and lean mass. Each value then shows where it came from on its category’s page.</p>
        <span class="btnrow">
          <a class="btn btn--small btn--soft" href="#/markers/profile/body" data-testid="body-add-scale">New Body Reading</a>
          <a class="btn btn--small btn--soft" href="#/markers/profile/dexa" data-testid="body-add-dexa">New DEXA Scan</a>
        </span>
      </section>
    </main>
  );
}
