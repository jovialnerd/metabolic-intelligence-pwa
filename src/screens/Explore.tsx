import { useScience, valueAt, YOUNG_AGE } from '../content/science';
import { pack } from '../data/pack-state';
import { CAPACITIES } from '../health/capacities';
import { capacityByKey, capacityLinks } from '../health/capacity-links';
import { nextBest } from '../health/next-best';
import { TIER_WORD } from '../markers/families';
import { subparam } from '../app/router';
import { capShort, FIRST_BARS, GOAL_SHORT, headline, pairMeasure } from '../setup/blueprint';
import { setupCapacity } from '../setup/capacity';
import { GOALS } from '../setup/goals';
import { planOf, polarSport } from '../setup/polar';
import type { Goal } from '../setup/rules';
import { sampleById, sampleFor, SAMPLES, type Sample } from '../setup/samples';
import { scienceOn } from '../setup/setup';
import { CAP_ICON, FD_ICON, FdIcon } from './FirstDays';
import { EvidenceSummary } from './LibraryFor';
import { OpensList, opensRows } from './Opens';
import { HeadIcon } from '../ui/head-icons';

/**
 * Coach mode (design boards 90 and 91, 1.10.0-alpha.45): with Coach as the only pick, Today's feed is Explore, the
 * science view of the whole app, and See It As previews how the app sets itself up for each kind of person, from
 * sample profiles. A preview only reads: it never writes a setup or any data, and holds nothing about a real person.
 */

const PROFILES: [Goal, string][] = [['athlete', FD_ICON.pulse], ['longevity', FD_ICON.clock], ['everyday', FD_ICON.sun]];

/** #/today/explore: the map, the playbooks by profile, the evidence, and what is coming for clients. */
export function Explore() {
  const p = pack.value;
  return (
    <main class="screen" data-testid="explore">
      <a class="backlink" href="#/today">‹ Today</a>
      <header class="screen-head">
        <h1>Explore</h1>
        <p>Every capacity, category and grade the app uses, with the study behind each.</p>
      </header>
      <ExploreHero />
      <section class="card fcard" aria-labelledby="ex-map-h" data-testid="explore-map">
        <h2 class="fcard__title" id="ex-map-h"><HeadIcon f="evidence" />The Map · {CAPACITIES.length} Capacities</h2>
        <div class="rows">
          {CAPACITIES.map((c) => (
            <a class="row row--tall link" key={c.id} href={`#/markers/cap/${c.id}`} data-testid={`explore-cap-${c.id}`}>
              <span class="label label--stack"><b>{capShort(c.name)}</b><span class="small">Fed by {capacityLinks(c).length} categories</span></span>
            </a>
          ))}
        </div>
      </section>
      <PlaybooksCard />
      {p && <EvidenceSummary p={p} more />}
      <section class="card fcard" aria-labelledby="ex-short-h" data-testid="explore-shortcuts">
        <h2 class="fcard__title" id="ex-short-h"><HeadIcon f="evidence" />The Playbooks Themselves</h2>
        <span class="fcard__line"><a href="#/library/biology">Library › Biology: the 20 systems</a></span>
        <span class="fcard__line"><a href="#/train/rfd">Training › {scienceOn.value ? 'RFD' : 'Power'} playbooks</a> · <a href="#/train/match">Match day</a></span>
        <span class="fcard__line"><a href="#/plan">Day-type plans</a></span>
      </section>
      <section class="card fcard" aria-labelledby="ex-clients-h" data-testid="explore-clients">
        <h2 class="fcard__title" id="ex-clients-h"><HeadIcon f="setup" />Client Tools</h2>
        <p class="small">Coming later. Today the app holds only your own data, and nothing about anyone else.</p>
      </section>
    </main>
  );
}

/** The coach's hero: on Today's feed and at the top of Explore. */
export function ExploreHero({ open }: { open?: boolean }) {
  return (
    <section class="card fcard uxhero" aria-labelledby="ex-hero-h" data-testid="explore-hero">
      <span class="fcard__head">
        <span class="fcard__title" id="ex-hero-h"><FdIcon d={FD_ICON.key} />Coach Mode</span>
        <span class="pill pill--grey" data-testid="explore-science">{scienceOn.value ? 'Science on' : 'Science off'}</span>
      </span>
      <p class="uxhero__kick">The science view of the whole app.</p>
      <h2>Every capacity, category and grade, with the study behind each.</h2>
      <p class="uxhero__how">Explore the way the app reasons before you rely on it. Your own data, if you add any, stays separate from what you explore.</p>
      {open && <a class="btn btn--primary btn--block uxcta" href="#/today/explore" data-testid="explore-open">Open Explore ›</a>}
    </section>
  );
}

/** Today's feed with Coach as the only pick: the hero, opening Explore, and the playbooks by profile. */
export function CoachFocus() {
  return (
    <>
      <ExploreHero open />
      <PlaybooksCard />
    </>
  );
}

function PlaybooksCard() {
  return (
    <section class="card fcard" aria-labelledby="ex-pb-h" data-testid="explore-playbooks">
      <span class="fcard__head">
        <h2 class="fcard__title" id="ex-pb-h"><HeadIcon f="evidence" />Playbooks by Profile</h2>
        <a class="fcard__more" href="#/today/see" data-testid="explore-see">See it as ›</a>
      </span>
      <div class="rows">
        {PROFILES.map(([g, icon]) => {
          const x = sampleFor(g);
          return (
            <a class="row row--tall link" key={g} href={x ? `#/today/see/${x.id}` : '#/today/see'} data-testid={`explore-profile-${g}`}>
              <span class="uxbp__ic"><FdIcon d={icon} /></span>
              <span class="label label--stack"><b>{GOAL_SHORT[g]}</b><span class="small">{GOALS[g].tagline}</span></span>
            </a>
          );
        })}
      </div>
    </section>
  );
}

const capOf = (x: Sample) => setupCapacity(planOf(x.s).rule.cap);

/** #/today/see: the sample profiles, each with its test, capacity and first bars. */
export function SeeItAs() {
  return (
    <main class="screen" data-testid="see">
      <a class="backlink" href="#/today/explore">‹ Explore</a>
      <header class="screen-head">
        <h1>See It As…</h1>
        <p>Preview how the app sets itself up for each profile. These are sample profiles, not real people, and a preview changes nothing in your app.</p>
      </header>
      {SAMPLES.map((x) => {
        const plan = planOf(x.s);
        const cap = capOf(x);
        return (
          <section class="card fcard" key={x.id} data-testid={`see-${x.id}`}>
            <span class="fcard__title"><FdIcon d={CAP_ICON[cap.id] ?? FD_ICON.bolt} />{x.label}</span>
            <span class="small">Test: {plan.test.title} · map: {capShort(cap.name)} · first bars: {FIRST_BARS[plan.bars]?.metric ?? plan.bars}</span>
            <a class="btn btn--small btn--soft" href={`#/today/see/${x.id}`} data-testid={`see-go-${x.id}`}>Preview ›</a>
          </section>
        );
      })}
    </main>
  );
}

/** #/today/see/<id>: one sample profile's blueprint, its next best readings and where each screen opens for it. */
export function SamplePreview() {
  const x = sampleById(subparam.value);
  const sci = useScience();
  const p = pack.value;
  if (!x) return <SeeItAs />;
  const plan = planOf(x.s);
  const has = x.s.has ?? [];
  const cap = capOf(x);
  const def = capacityByKey(cap.id);
  const head = headline(plan, has, x.age, cap);
  const ref = sci?.references.find((r) => r.id === plan.bars);
  const at = ref ? valueAt(ref, x.age) : null;
  const [main = 'everyday', ...also] = x.s.picks;
  const rows: [string, string, string, string][] = [
    ['main', FD_ICON.sun, 'Leads My Focus', [GOAL_SHORT[main], ...also.map((g, i) => `${i ? '' : 'also '}${GOAL_SHORT[g].toLowerCase()}`)].join(' · ')],
    ['sports', FD_ICON.pulse, 'Sports', (x.s.polar ?? []).map((id, i) => `${i ? '' : 'Main: '}${polarSport(id)?.label ?? id}`).join(' · ') || 'None: the plan follows the goal'],
    ['capacity', CAP_ICON[cap.id] ?? FD_ICON.bolt, 'The capacity on the map', `${cap.name} · fed by ${cap.cats} categories`],
    ['test', FD_ICON.clock, 'Quick test', `${plan.test.title} · ${plan.test.when}`],
    ['bars', FD_ICON.bars, 'First three bars', `${FIRST_BARS[plan.bars]?.metric ?? ''} · age ${YOUNG_AGE}, them, ${at ? at.label : `age ${x.age}`}`],
    ['pairs', FD_ICON.calendar, 'Day pairs', `${pairMeasure(plan, has)} beside yesterday’s food, doses and sleep`]
  ];
  const best = p && def ? nextBest(capacityLinks(def), p.categories, new Map(), sci, has.includes('watch')).slice(0, 3) : [];
  return (
    <main class="screen" data-testid="see-preview" data-sample={x.id}>
      <a class="backlink" href="#/today/see">‹ See It As</a>
      <header class="screen-head">
        <h1>{x.label}</h1>
        <p data-testid="see-note">A sample profile, not a real person. Nothing here changes your setup or your data.</p>
      </header>
      <section class="card fcard uxhero" aria-label="What they see first" data-testid="see-headline">
        <span class="fcard__title"><FdIcon d={FD_ICON.key} />What They See First</span>
        <p class="uxhero__kick">{head.kick}</p>
        <h2>{head.head}</h2>
        <p class="uxhero__how">{head.how}</p>
      </section>
      <section class="card fcard" aria-label="Their blueprint" data-testid="see-blueprint">
        <h2 class="fcard__title"><HeadIcon f="actions" />Their Blueprint</h2>
        {rows.map(([id, d, k, v]) => (
          <div class="uxbp__row" key={id} data-testid={`see-bp-${id}`}>
            <span class="uxbp__ic"><FdIcon d={d} /></span>
            <span><span class="small">{k}</span><b>{v}</b></span>
          </div>
        ))}
      </section>
      {best.length > 0 && (
        <section class="card fcard" aria-labelledby="see-nb-h" data-testid="see-next">
          <h2 class="fcard__title" id="see-nb-h"><HeadIcon f="blood" />Their Next Best Readings</h2>
          <div class="rows">
            {best.map((n) => (
              <div class="row row--tall" key={n.metric} data-testid={`see-next-${n.metric}`}>
                <span class="label label--stack"><b>{n.name}</b><span class="small">{n.cat} · {n.catName}</span></span>
                <span class="pill pill--grey">{TIER_WORD[n.tier]}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      <section class="card fcard" aria-labelledby="see-opens-h">
        <h2 class="fcard__title" id="see-opens-h"><HeadIcon f="setup" />Where Each Screen Opens</h2>
        <OpensList rows={opensRows(x.s, 'their')} links={false} prefix="see-opens" />
      </section>
    </main>
  );
}
