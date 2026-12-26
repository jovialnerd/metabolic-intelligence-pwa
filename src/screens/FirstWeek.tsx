import { useEffect } from 'preact/hooks';
import { subparam } from '../app/router';
import { ageRefs, useScience, YOUNG_AGE } from '../content/science';
import { pack } from '../data/pack-state';
import { addHref } from '../markers/add-href';
import { useMarkerRows } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { ageOn, profile } from '../markers/profile';
import { metric } from '../metrics/registry';
import { FIRST_BARS } from '../setup/blueprint';
import { planOf } from '../setup/polar';
import { DAY_ONE_DAYS, setupDay } from '../setup/rules';
import { setup } from '../setup/setup';
import { BASE } from '../today/baseline';
import { leadMornings, PATTERN_MORNINGS, vsLine, weekLine, type WeekFacts } from '../today/first-week';
import { localDay } from '../ui/day';
import { comparable } from './AgeRef';
import { FD_ICON, FdIcon, Track } from './FirstDays';
import { FirstWeekCard, markSeen, useWeekFacts } from './FirstWeekCard';
import { CategoryScreen } from './Metabolism';
import { SubHead } from './MainHead';
import { usePairs } from './pairs-data';
import { Icon, ICON } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

/**
 * The guided first week's screens (design Phase 3, boards 82–85; 1.10.0-alpha.49), at #/today/first[/1|2|7]:
 * the list itself, day 1's first category, day 2's first age comparison and day 7's first week. After the week they
 * still open, as day 7.
 */
export function FirstWeekScreen() {
  const day = setupDay(setup.value, localDay()) ?? DAY_ONE_DAYS;
  const f = useWeekFacts(setup.value ? day : null);
  const n = subparam.value;
  if (!setup.value) {
    return (
      <main class="screen" data-testid="first-none">
        <SubHead back="#/today" crumb="Home › Your First Week" label="Home" />
        <p class="small">The first week starts once onboarding is done.</p>
      </main>
    );
  }
  if (!f) return <main class="screen" aria-busy="true"><SubHead back="#/today" crumb="Home › Your First Week" label="Home" /></main>;
  if (n === '1') return <DayOneScreen f={f} />;
  if (n === '2') return <DayTwoScreen />;
  if (n === '7') return <DaySevenScreen f={f} />;
  return (
    <main class="screen" data-testid="first-list">
      <SubHead back="#/today" crumb="Home › Your First Week" label="Home" />
      <FirstWeekCard f={f} />
    </main>
  );
}

function Win({ title, text, testid }: { title: string; text: string; testid: string }) {
  return (
    <div class="win fwin" data-testid={testid}>
      <Icon d={ICON.spark} size={22} />
      <span><b>{title}</b>{text}</span>
    </div>
  );
}

const num = (v: number) => String(Number(v.toFixed(1)));
/** "Overnight HRV" → "overnight HRV": only the first letter, so abbreviations keep their capitals. */
const low = (t: string) => `${t.charAt(0).toLowerCase()}${t.slice(1)}`;

/** Day 1 (board 83): the category your first reading landed in, as Map shows it, with tomorrow's step. */
function DayOneScreen({ f }: { f: WeekFacts }) {
  if (!f.first) {
    const plan = planOf(setup.value);
    return (
      <main class="screen" data-testid="first-day1-wait">
        <SubHead back="#/today" crumb="Home › Your First Week › Day 1" label="Home" />
        <section class="card fcard uxhero">
          <h2 class="fcard__title"><FdIcon d={FD_ICON.clock} class="icon--accent" />Your First Category</h2>
          <p class="small">Your first reading fills it: {low(plan.test.title)}{f.watch ? ', or a night with your watch' : ''}. {plan.test.text}</p>
          <a class="btn btn--primary btn--block uxcta" href="#/today/checkin" data-testid="first-day1-take">Take My First Reading ›</a>
        </section>
      </main>
    );
  }
  return (
    <CategoryScreen
      id={f.first.catId}
      firstWeek={{
        top: <Win testid="first-day1-win" title="Day 1 done: your first category is filled" text={`${f.first.catName} has its first reading. Tomorrow your ${low(f.bars)} stands beside the values for ${YOUNG_AGE} and for your age.`} />,
        next: (
          <section class="card fcard uxhero uxhero--soft" data-testid="first-day1-next">
            <span class="eyebrow eyebrow--accent">{f.day >= 2 ? 'Today · Day 2' : 'Tomorrow · Day 2'}</span>
            <h2 class="fcard__title"><HeadIcon f="age" />First Age Comparison</h2>
            <p class="small">Your {low(f.bars)} beside the value at {YOUNG_AGE} and the value for your age.</p>
            <a class="btn btn--small btn--soft" href="#/today/first/2" data-testid="first-day1-go">See Where I Stand ›</a>
          </section>
        )
      }}
    />
  );
}

/** Day 2 (board 84): the first bars' marker beside the value at 25 and for your age, with the study behind them. */
function DayTwoScreen() {
  const sci = useScience();
  const rows = useMarkerRows();
  const p = pack.value;
  const plan = planOf(setup.value);
  const bars = FIRST_BARS[plan.bars];
  const ref = sci?.references.find((r) => r.id === plan.bars);
  const latest = latestByMetric(rows ?? []);
  const r = ref ? ref.metrics.map((m) => latest.get(m)).filter((x) => !!x && !x.estimate).sort((a, b) => b!.date.localeCompare(a!.date))[0] : undefined;
  const you = ref && r ? comparable(ref, r, latest, rows ?? []) : null;
  useEffect(() => {
    if (you !== null) void markSeen('age');
  }, [you !== null]);
  const head = <SubHead back="#/today" crumb="Home › Your First Week › Day 2" label="Home" />;
  if (!sci || !rows || !p || !ref || !bars) return <main class="screen" aria-busy="true">{head}</main>;
  const exact = ageOn(profile.value, localDay());
  const age = exact !== null && exact >= 0 ? Math.floor(exact) : null;
  const refs = ageRefs(ref, age);
  const catId = metric(ref.metrics.find((m) => metric(m).category !== undefined) ?? ref.metrics[0]!).category;
  const catName = p.categories.find((c) => c.id === catId)?.name;
  const src = sci.sources[ref.source];
  const unit = ref.unit;
  const rowsBar: [string, number | null, string][] = refs ? [
    [`Age ${YOUNG_AGE}`, refs.young.value, 'young'],
    ['You', you, 'you'],
    ...(refs.yours && !refs.same ? [['Your age', refs.yours.value, 'peer'] as [string, number, string]] : [])
  ] : [];
  const max = Math.max(...rowsBar.map((x) => x[1] ?? 0)) / 0.85 || 1;
  const firstMetric = ref.metrics.find((m) => metric(m).category !== undefined) ?? ref.metrics[0]!;
  return (
    <main class="screen" data-testid="first-day2">
      {head}
      {you !== null && refs ? (
        <Win testid="first-day2-win" title="Day 2 done: your first age comparison" text={vsLine(you, refs.young, refs.yours && refs.yours.nearest ? { ...refs.yours, label: `${refs.yours.label}, the study’s nearest band to your age` } : refs.yours, unit, refs.same)} />
      ) : (
        <Win testid="first-day2-wait" title="Day 2: your first age comparison" text={`It needs one reading of your ${low(bars.metric)}. ${bars.why}`} />
      )}
      <div class="hs-title">
        <span class="hs-title__icon"><FdIcon d={FD_ICON.bars} class="icon--sun" size={24} /></span>
        <div>
          <h1>{bars.metric}</h1>
          {catId !== undefined && <p class="small">Category {catId}{catName ? ` · ${catName}` : ''}</p>}
        </div>
      </div>
      <section class="card fcard" aria-labelledby="fd2-bars">
        <h2 class="fcard__title" id="fd2-bars"><HeadIcon f="age" />Age {YOUNG_AGE} · You · {refs?.yours && !refs.same ? `Age ${refs.yours.label}` : 'Your Age'}</h2>
        {refs ? (
          <span class="hs-bars" data-testid="first-day2-bars">
            {rowsBar.map(([label, val, k]) => (
              <span class={`hs-bar hs-bar--${k}`} key={k}>
                <span class="hs-bar__label">{label}</span>
                <span class="hs-bar__track">{val !== null && <span class="hs-bar__fill" style={{ width: `${(100 * val) / max}%` }} />}</span>
                <span class="hs-bar__value">{val === null ? '—' : `${num(val)}`}</span>
              </span>
            ))}
          </span>
        ) : <p class="small">{ref.none ?? 'No published values by age for this marker.'}</p>}
        <p class="small">{unit ? `Values in ${unit}. ` : ''}{bars.why}</p>
        {age === null && <p class="small">Add your birth date in Profile for your age’s value.</p>}
        {src && <p class="small" data-testid="first-day2-source">{ref.label}. Source: <a href={src.url} target="_blank" rel="noopener noreferrer">{src.cite}</a>, {ref.population}.</p>}
        {you === null && <a class="btn btn--small btn--soft" href={addHref(firstMetric, metric(firstMetric).tier)} data-testid="first-day2-add">Add It ›</a>}
      </section>
      {catId !== undefined && (
        <section class="card fcard" aria-labelledby="fd2-moves">
          <h2 class="fcard__title" id="fd2-moves"><HeadIcon f="insight" />What Moves It</h2>
          <p class="small">The category page lists the foods and supplements graded for it, with the evidence grade beside each.</p>
          <a class="headlink" href={`#/markers/cat/${catId}`} data-testid="first-day2-cat">Open {catName ?? `Category ${catId}`} ›</a>
        </section>
      )}
    </main>
  );
}

const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * Day 7 (board 85, as built): the first week, not a first pattern. The pattern line needs 14 mornings, so this shows
 * the mornings so far from the day pairs and how many are left, then the baselines the briefing builds.
 */
function DaySevenScreen({ f }: { f: WeekFacts }) {
  const pr = usePairs();
  useEffect(() => {
    if (f.day >= DAY_ONE_DAYS) void markSeen('week');
  }, [f.day]);
  const head = <SubHead back="#/today" crumb="Home › Your First Week › Day 7" label="Home" />;
  if (!pr) return <main class="screen" aria-busy="true">{head}</main>;
  const ms = pr.mornings[pr.lead].slice(-7);
  const slots = [...ms.map((m) => ({ day: m.day, v: m.v as number | null })), ...Array.from({ length: 7 - ms.length }, (_, i) => ({ day: `empty-${i}`, v: null as number | null }))];
  const unit = pr.lead === 'hrv' ? 'ms' : pr.lead === 'energy' ? 'of 5' : 'cm';
  const top = Math.max(...ms.map((m) => m.v), 1);
  const n = leadMornings(f);
  return (
    <main class="screen" data-testid="first-day7">
      {head}
      <Win testid="first-day7-win" title={f.day >= DAY_ONE_DAYS ? 'Day 7 done: your first week' : `Day ${f.day} of 7: your first week so far`} text={weekLine(f)} />
      <section class="card fcard" aria-labelledby="fd7-m" data-testid="first-day7-mornings">
        <span class="fcard__head">
          <h2 class="fcard__title" id="fd7-m"><FdIcon d={FD_ICON.pulse} class="icon--accent" />Your Mornings So Far</h2>
          <a class="fcard__more" href="#/today/pairs">Day pairs ›</a>
        </span>
        {ms.length ? (
          <div class="fcols" role="img" aria-label={`${pr.lead === 'hrv' ? 'HRV' : pr.lead === 'energy' ? 'Energy' : 'Jump height'}, last ${ms.length} mornings: ${ms.map((m) => num(m.v)).join(', ')} ${unit}`}>
            {slots.map((m) => (
              <span class={`fcol${m.v === null ? ' fcol--empty' : ''}`} key={m.day} aria-hidden="true">
                <b>{m.v === null ? '' : num(m.v)}</b>
                <i style={{ height: `${m.v === null ? 4 : Math.max(4, (m.v / top) * 100)}%` }} />
                <span>{m.v === null ? '' : WD[new Date(`${m.day}T12:00:00`).getDay()]}</span>
              </span>
            ))}
          </div>
        ) : <p class="small">No mornings yet: {pr.lead === 'hrv' ? 'a night with your watch' : 'a morning check-in'} adds the first.</p>}
        <Track done={Math.min(n, PATTERN_MORNINGS)} of={PATTERN_MORNINGS} label={`${Math.min(n, PATTERN_MORNINGS)} of ${PATTERN_MORNINGS} mornings`} />
        <p class="small" data-testid="first-day7-left">
          {n >= PATTERN_MORNINGS ? 'Fourteen mornings in: Day pairs shows your first pattern line, lined up, not proven.' : `${Math.min(n, PATTERN_MORNINGS)} of ${PATTERN_MORNINGS} mornings. After ${PATTERN_MORNINGS}, one line says what came before your best days, lined up, not proven.`}
        </p>
      </section>
      {f.watch ? (
        <section class="card fcard" aria-labelledby="fd7-b" data-testid="first-day7-baselines">
          <h2 class="fcard__title" id="fd7-b"><HeadIcon f="heart" />Your Baselines</h2>
          <div class="momentum">
            <div class="momentum__head"><span>7-day HRV</span><b>{f.hrvNights >= BASE.minWindow ? 'Started' : `${f.hrvNights} of ${BASE.minWindow} nights`}</b></div>
            <Track done={Math.min(f.hrvNights, BASE.minWindow)} of={BASE.minWindow} label={`${Math.min(f.hrvNights, BASE.minWindow)} of ${BASE.minWindow} nights`} />
          </div>
          <div class="momentum">
            <div class="momentum__head"><span>Your usual range</span><b>{Math.min(f.hrvNights, BASE.minNights)} of {BASE.minNights} nights</b></div>
            <Track done={Math.min(f.hrvNights, BASE.minNights)} of={BASE.minNights} label={`${Math.min(f.hrvNights, BASE.minNights)} of ${BASE.minNights} nights`} />
          </div>
          <p class="small">The briefing gives its status once your usual range is set.</p>
        </section>
      ) : (
        <section class="card fcard" aria-labelledby="fd7-w" data-testid="first-day7-watch">
          <h2 class="fcard__title" id="fd7-w"><HeadIcon f="heart" />Sharper With a Watch</h2>
          <p class="small">Energy is how you feel. A watch through Health Connect adds overnight HRV and heart rate, and the briefing gives its status once 14 nights set your usual range.</p>
          <a class="headlink" href="#/markers/import">Add a watch’s export ›</a>
        </section>
      )}
    </main>
  );
}
