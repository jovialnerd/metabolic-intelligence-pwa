import { useState } from 'preact/hooks';
import { subparam } from '../app/router';
import { shift } from '../today/baseline';
import {
  bestOf, compareRows, hm, lastMornings, MEASURE_WORD, median, PAIR_N, patternOf, patternShort, patternWords, SLEEP_LONG_YOUTH,
  TEST_DAYS, testDay, testResult, testText, TESTABLE, valueText, type Measure, type Morning, type PairTest, type Rules
} from '../today/pairs';
import { AgeRefLine } from './AgeRef';
import { endTest, startTest, usePairs, usePairTest, type Pairs } from './pairs-data';
import './pairs.css';
import { HeadIcon } from '../ui/head-icons';

/**
 * Day pairs (design Phase 2, boards 79–81) and the two-week test (Phase 5's "Patterns and tests", boards 93, 97 and
 * 101), 1.10.0-alpha.47. Everything here reads the same mornings (pairs-data.ts) and the same pattern (pairs.ts), so
 * Today, Day pairs, What came before, Plan and Week never disagree.
 */

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayParts = (d: string) => { const x = new Date(`${d}T12:00:00Z`); return { wd: WD[x.getUTCDay()]!, date: `${x.getUTCDate()} ${MON[x.getUTCMonth()]}` }; };
export const dayLabel = (d: string) => { const p = dayParts(d); return `${p.wd} ${p.date}`; };

const METRIC: Record<Measure, string | null> = { hrv: 'hrv_rmssd_night', jump: 'cmj_height', energy: null };
const measureOf = (pr: Pairs): Measure => (pr.measures as string[]).includes(subparam.value) ? (subparam.value as Measure) : pr.lead;

/** The chips under a morning: what came before it. */
function Before({ m, wide, rules }: { m: Morning; wide?: boolean; rules: Rules }) {
  const chips: [string, string, boolean][] = [];
  const food = rules.conds.includes('doses');
  if (m.sleep !== undefined) chips.push(['sleep', `Sleep ${hm(m.sleep)}`, m.sleep >= rules.sleepLong]);
  if (m.doses && food) chips.push(['doses', `Doses ${m.doses.taken}/${m.doses.planned}`, false]);
  if (m.carbs !== undefined && food) chips.push(['carbs', m.carbs ? 'Carbohydrate timed' : 'Carbohydrate not ticked', false]);
  if (m.lights !== undefined && wide) chips.push(['lights', m.lights ? 'Lights out ticked' : 'Lights out not ticked', false]);
  if (m.hard !== undefined) chips.push(['hard', m.hard ? 'Hard session' : 'Rest or light day', false]);
  if (m.hrvBand) chips.push(['band', m.hrvBand === 'in' ? 'HRV in band' : 'HRV below band', false]);
  if (!chips.length) return <span class="small">Nothing recorded the day before</span>;
  return <span class="chips pairchips">{chips.map(([k, t, gold]) => <span key={k} class={`chip${gold ? ' chip--gold' : ''}`} data-chip={k}>{t}</span>)}</span>;
}

/** Board 79: last night and yesterday beside this morning, on Today. */
export function YesterdayCard() {
  const pr = usePairs();
  const [t] = usePairTest();
  if (!pr || t === undefined) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const m = pr.lead;
  const ms = pr.mornings[m];
  const today = ms.find((x) => x.day === pr.today);
  const prior = lastMornings(ms.filter((x) => x.day < pr.today));
  const med = median(prior.map((x) => x.v));
  const pat = patternOf(ms, m, pr.rules);
  const n = Math.min(ms.length, PAIR_N);
  const diff = today && med !== null ? today.v - med : null;
  const w = MEASURE_WORD[m];
  return (
    <section class="card fcard" aria-labelledby="yt-h" data-testid="yesterday-today">
      <span class="fcard__head">
        <h2 class="fcard__title" id="yt-h"><HeadIcon f="insight" />Yesterday → Today</h2>
        <a class="fcard__more" href="#/today/pairs" data-testid="yt-pairs">Day pairs ›</a>
      </span>
      <div class="ytrow">
        <span class="small">Yesterday · {dayLabel(shift(pr.today, -1))}</span>
        <Before m={pr.now} rules={pr.rules} />
      </div>
      <div class="ytrow" data-testid="yt-today">
        <span class="small">Today</span>
        {today ? (
          <span><b class="ytval">{valueText(m, today.v)} {w.unit}</b> {w.name === 'Energy' ? 'energy' : w.name}{diff !== null && <span class="small"> · {diff >= 0 ? '+' : '−'}{valueText(m, Math.abs(diff))} vs your {prior.length}-morning median</span>}</span>
        ) : <span class="small">No {w.name === 'Energy' ? 'energy' : w.name} yet this morning. <a href="#/today/checkin">Check in ›</a></span>}
      </div>
      {t && testDay(t, pr.today) <= TEST_DAYS ? (
        <p class="small" data-testid="yt-test">Testing: {testText(t.cond, pr.rules)} · day {testDay(t, pr.today)} of {TEST_DAYS}. Nothing is concluded before day {TEST_DAYS}.</p>
      ) : t ? (
        <p class="small" data-testid="yt-test">Your two-week test is done. <a href="#/today/pairs">See what the day pairs show ›</a></p>
      ) : pat ? (
        <p class="small" data-testid="yt-pattern">{patternShort(pat)} <span class="pill pill--warn">{PAIR_N} mornings · lined up, not proven</span></p>
      ) : (
        <p class="small" data-testid="yt-wait">After {PAIR_N} mornings, one line says what came before your best days: {n} of {PAIR_N} so far.</p>
      )}
    </section>
  );
}

function MeasureSwitch({ pr, m, base }: { pr: Pairs; m: Measure; base: string }) {
  if (pr.measures.length < 2) return null;
  return (
    <nav class="segmented segmented--links" aria-label="Measure">
      {pr.measures.map((x) => <a key={x} href={x === pr.lead ? base : `${base}/${x}`} aria-current={x === m ? 'page' : undefined} data-testid={`pairs-m-${x}`}>{MEASURE_WORD[x].name}</a>)}
    </nav>
  );
}

/** Board 80: each morning with what came before it, the pattern on top. */
export function DayPairs() {
  const pr = usePairs();
  const [t, reload] = usePairTest();
  if (!pr || t === undefined) return <main class="screen" aria-busy="true" data-testid="pairs" />;
  const m = measureOf(pr);
  const w = MEASURE_WORD[m];
  const last = lastMornings(pr.mornings[m]);
  const split = last.length >= PAIR_N ? bestOf(last) : null;
  const best = new Set(split?.best.map((x) => x.day) ?? []);
  const pat = patternOf(pr.mornings[m], m, pr.rules);
  const words = pat ? patternWords(pat) : null;
  const sub = m === pr.lead ? '' : `/${m}`;
  return (
    <main class="screen" data-testid="pairs" data-measure={m}>
      <a class="backlink" href="#/today">‹ Today</a>
      <header class="screen-head">
        <h1>Day Pairs</h1>
        <p data-testid="pairs-sub">{last.length} {last.length === 1 ? 'morning' : 'mornings'} · each {m === 'energy' ? 'morning’s energy' : m === 'hrv' ? 'morning HRV' : 'jump height'} with what came before it</p>
      </header>
      <MeasureSwitch pr={pr} m={m} base="#/today/pairs" />
      {t && <TestCard t={t} pr={pr} reload={reload} />}
      {words && pat ? (
        <section class="card fcard" aria-labelledby="pp-h" data-testid="pairs-pattern">
          <span class="fcard__head"><h2 class="fcard__title" id="pp-h"><HeadIcon f="insight" />Pattern · {PAIR_N} Mornings</h2><span class="pill pill--warn">Lined up, not proven</span></span>
          <p class="pat"><b>{words.main}</b> {words.so}</p>
          {words.also && <p class="small">{words.also}</p>}
          <p class="small">Updates each morning. <a href={`#/today/before${sub}`} data-testid="pairs-before">See What Came Before ›</a></p>
        </section>
      ) : (
        <section class="card fcard" data-testid="pairs-wait">
          <h2 class="fcard__title"><HeadIcon f="insight" />Pattern · {PAIR_N} Mornings</h2>
          <p class="small">{last.length < PAIR_N
            ? `After ${PAIR_N} mornings with ${m === 'energy' ? 'an energy rating' : m === 'hrv' ? 'morning HRV' : 'a jump test'}, one line says what came before your best ${w.days}: ${last.length} of ${PAIR_N} so far.`
            : !split
              ? `Your last ${PAIR_N} mornings were too alike to pick the best ${5}: no line yet.`
              : `No line yet: nothing came before every one of your best ${w.days} and fewer than half of the others.`}</p>
          {last.length >= PAIR_N && split && <p class="small"><a href={`#/today/before${sub}`} data-testid="pairs-before">See What Came Before ›</a></p>}
        </section>
      )}
      {last.length > 0 && (
        <section class="card fcard" aria-labelledby="pl-h" data-testid="pairs-list">
          <span class="fcard__head"><h2 class="fcard__title" id="pl-h"><HeadIcon f="time" />{w.name}, Newest First</h2><span class="small">{m === 'jump' ? 'average of the tries · cm' : w.unit}</span></span>
          <ol class="pairs">
            {last.map((x) => {
              const p = dayParts(x.day);
              return (
                <li key={x.day} class={best.has(x.day) ? 'pairs__row pairs__row--best' : 'pairs__row'} data-testid={`pair-${x.day}`} data-best={best.has(x.day) ? 'yes' : undefined}>
                  <span class="pairs__day"><b>{p.wd}</b><span class="small">{p.date}</span></span>
                  <b class="pairs__v">{valueText(m, x.v)}</b>
                  <Before m={x} wide rules={pr.rules} />
                </li>
              );
            })}
          </ol>
          <p class="small">{split ? `Gold bar: one of your ${split.best.length} best ${w.days}. ` : ''}Gold chip: {pr.rules.sleepLong === SLEEP_LONG_YOUTH ? '8 h' : '7 h 30'} of sleep or more.</p>
        </section>
      )}
    </main>
  );
}

/** Board 81: the best mornings against the others, the caveat, and the test it suggests. */
export function CameBefore() {
  const pr = usePairs();
  const [t, reload] = usePairTest();
  const [busy, setBusy] = useState(false);
  if (!pr || t === undefined) return <main class="screen" aria-busy="true" data-testid="before" />;
  const m = measureOf(pr);
  const w = MEASURE_WORD[m];
  const last = lastMornings(pr.mornings[m]);
  const split = last.length >= PAIR_N ? bestOf(last) : null;
  const pat = patternOf(pr.mornings[m], m, pr.rules);
  const sub = m === pr.lead ? '' : `/${m}`;
  const start = async () => {
    if (!pat || busy) return;
    setBusy(true);
    await startTest({ cond: pat.cond, measure: m, start: pr.today });
    reload();
    setBusy(false);
  };
  const running = t && testDay(t, pr.today) <= TEST_DAYS;
  return (
    <main class="screen" data-testid="before" data-measure={m}>
      <a class="backlink" href={`#/today/pairs${sub}`}>‹ Day Pairs</a>
      <header class="screen-head">
        <h1>What Came Before Your Best Days</h1>
        <p data-testid="before-sub">{split ? `Your ${split.best.length} best ${w.days} against the other ${split.rest.length} mornings` : last.length < PAIR_N ? `${last.length} of ${PAIR_N} mornings so far` : `Your last ${PAIR_N} mornings were too alike to pick the best ones`}</p>
      </header>
      <MeasureSwitch pr={pr} m={m} base="#/today/before" />
      {split && (
        <section class="card fcard" aria-label="Best against the others" data-testid="before-table">
          <table class="cmp">
            <thead><tr><th scope="col">The day or night before</th><th scope="col">Best {split.best.length}</th><th scope="col">Other {split.rest.length}</th></tr></thead>
            <tbody>
              {compareRows(split.best, split.rest, pr.rules).map((r) => (
                <tr key={r.id} data-testid={`before-${r.id}`} class={pat && pat.cond === r.id ? 'cmp--lead' : undefined}><th scope="row">{r.label}</th><td>{r.best}</td><td>{r.other}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section class="card fcard" aria-labelledby="lnp-h" data-testid="before-caveat">
        <h2 class="fcard__title" id="lnp-h"><HeadIcon f="insight" />Lined Up, Not Proven</h2>
        <p class="small">{PAIR_N} mornings is a small sample, and days differ in other ways too: travel, heat, a late meal. Read it as a question to test, not an answer.</p>
        {pat && TESTABLE.has(pat.cond) && pr.rules.conds.includes(pat.cond) ? (
          running ? (
            <p class="small" data-testid="before-running">A test is running: {testText(t!.cond, pr.rules)} · day {testDay(t!, pr.today)} of {TEST_DAYS}. <a href="#/plan">Plan ›</a></p>
          ) : (
            <>
              <p class="small">To test it: {testText(pat.cond, pr.rules).toLowerCase()} for two weeks. The day pairs show whether the line holds; nothing is concluded before day {TEST_DAYS}.</p>
              <button type="button" class="btn btn--primary btn--block" onClick={() => void start()} disabled={busy || !!t} data-testid="before-test">Test It for Two Weeks</button>
              {t && <p class="small">Close your last test’s result first, on Day pairs.</p>}
            </>
          )
        ) : pat ? (
          <p class="small" data-testid="before-notest">A rest or light day before each morning is not something to hold for two weeks; Plan › Training spaces your hard days.</p>
        ) : (
          <p class="small">A test is offered once a line shows: something that came before every one of your best days.</p>
        )}
      </section>
      {METRIC[m] && (
        <section class="card fcard" aria-labelledby="age-h" data-testid="before-age">
          <h2 class="fcard__title" id="age-h"><HeadIcon f="age" />Against the Values for Your Age</h2>
          <AgeRefLine metricId={METRIC[m]!} age={pr.age} />
        </section>
      )}
    </main>
  );
}

/** The two-week test (board 97's card): its day while it runs; after day 14, what it showed and nothing more. */
export function TestCard({ t, pr, reload, compact }: { t: PairTest; pr: Pairs; reload: () => void; compact?: boolean }) {
  const [sure, setSure] = useState(false);
  const day = testDay(t, pr.today);
  const w = MEASURE_WORD[t.measure];
  if (day <= TEST_DAYS) {
    return (
      <section class="card fcard" aria-labelledby="tc-h" data-testid="pair-test" data-day={day}>
        <span class="fcard__head"><h2 class="fcard__title" id="tc-h"><HeadIcon f="move" />Your Test · Day {Math.max(1, day)} of {TEST_DAYS}</h2><span class="pill pill--grey">Testing</span></span>
        <b data-testid="pair-test-text">{testText(t.cond, pr.rules)}, two weeks</b>
        <p class="small">From your pattern. The day pairs show whether the line holds. Nothing is concluded before day {TEST_DAYS}.</p>
        {compact ? <p class="small"><a href="#/today/pairs">Day pairs ›</a></p> : (
          <p class="small">
            {sure ? <><button type="button" class="btn btn--small btn--soft" onClick={() => void endTest(t, 'stopped', pr.today).then(reload)} data-testid="pair-test-stop-yes">Stop It</button> <button type="button" class="btn btn--small btn--soft" onClick={() => setSure(false)}>Keep Going</button></>
              : <button type="button" class="btn btn--small btn--soft" onClick={() => setSure(true)} data-testid="pair-test-stop">Stop the Test</button>}
          </p>
        )}
      </section>
    );
  }
  const r = testResult(t, pr.mornings[t.measure], pr.rules);
  const v = (x: number | null) => (x === null ? '–' : `${valueText(t.measure, x)} ${w.unit}`);
  return (
    <section class="card fcard" aria-labelledby="tc-h" data-testid="pair-test" data-day="done">
      <span class="fcard__head"><h2 class="fcard__title" id="tc-h"><HeadIcon f="move" />Your Test · Done</h2><span class="pill pill--warn">Lined up, not proven</span></span>
      <b>{testText(t.cond, pr.rules)}, {dayLabel(t.start)} to {dayLabel(shift(t.start, TEST_DAYS - 1))}</b>
      <p class="small" data-testid="pair-test-kept">{r.recorded ? `Kept on ${r.kept} of the ${r.recorded} days it was recorded.` : 'Not recorded on any of the 14 days.'}</p>
      <p class="small" data-testid="pair-test-result">{w.name}, the middle value: {v(r.during)} over {r.nDuring} {r.nDuring === 1 ? 'morning' : 'mornings'} of the test{r.nBefore ? `, ${v(r.before)} over the ${r.nBefore} ${r.nBefore === 1 ? 'morning' : 'mornings'} before it.` : '; there were no mornings before it to set beside.'}</p>
      <p class="small">One more look, not an answer: other things changed in those weeks too.</p>
      {!compact && <button type="button" class="btn btn--small btn--soft" onClick={() => void endTest(t, 'closed', pr.today).then(reload)} data-testid="pair-test-close">Close the Test</button>}
    </section>
  );
}

/** Plan › Day and Today › Week: the test, when one is running or waiting to be read. */
export function TestSlot({ compact }: { compact?: boolean }) {
  const pr = usePairs();
  const [t, reload] = usePairTest();
  if (!pr || !t) return null;
  return <TestCard t={t} pr={pr} reload={reload} compact={compact} />;
}

/** The pattern card: Today › Week's "One Pattern" (board 110) and Insights' "Seen in Your Data", from the same engine as Day pairs. */
function PatternCard({ title, testid }: { title: string; testid: string }) {
  const pr = usePairs();
  if (!pr) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const ms = pr.mornings[pr.lead];
  const pat = patternOf(ms, pr.lead, pr.rules);
  const n = Math.min(ms.length, PAIR_N);
  return (
    <section class="card fcard" data-testid={testid}>
      <span class="fcard__head"><h2 class="fcard__title"><HeadIcon f="insight" />{title}</h2><a class="fcard__more" href="#/today/pairs">Day pairs ›</a></span>
      {pat ? (
        <>
          <p class="pat">{patternWords(pat).main}</p>
          <span class="chips"><span class="pill pill--warn">{pat.bestWith} of {pat.best} · lined up, not proven</span></span>
        </>
      ) : <p class="small">No pattern yet: {n < PAIR_N ? `one line comes after ${PAIR_N} mornings, ${n} so far` : `nothing came before every one of your best ${MEASURE_WORD[pr.lead].days} and fewer than half of the others`}.</p>}
    </section>
  );
}

/** Today › Week (board 110). */
export function WeekPattern() {
  return <PatternCard title="One Pattern" testid="week-pattern" />;
}

/** Insights › Cards: the same pattern, where the old correlation patterns were (1.10.0-alpha.48). */
export function SeenPattern() {
  return <PatternCard title="Seen in Your Data" testid="seen-pattern" />;
}
