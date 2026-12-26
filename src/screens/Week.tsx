import { useEffect, useState } from 'preact/hooks';
import { getSetting, setSetting } from '../data/settings';
import { addDays, mondayOf } from '../train/plan';
import { fourWeeks, weekMarks, weeksInARow, WEEK_GOAL, type MarkKind } from '../today/action-log';
import { calm } from '../app/prefs';
import { formatDay } from '../markers/dates';
import type { History } from './history-data';
import { markRepaired } from '../today/action-log-store';
import { briefingOn } from '../today/history';
import { TestSlot, WeekPattern } from './Pairs';
import { dayName, guardrailsIn, primedLine, targetProgress, targetsFor, targetText, weekLoad, weeklyLine, type Target } from '../today/week-plan';
import { ageOn, profile } from '../markers/profile';
import { localDay } from '../ui/day';
import { HR_SETTINGS_HREF, strainTolerance, waiting28, WORD_MEANS } from '../train/cardio';
import { sleepByMorning, useHistory } from './history-data';
import { WeekMotion } from './Motion';
import './phase6d.css';
import { HeadIcon } from '../ui/head-icons';

/** Today › Week (Phase 6, build D, 1.10.0-alpha.39; board 110). */

/** Targets by the Monday of the week they are for. */
export const TARGET_KEY = 'week.targets';
type StoredTargets = Record<string, Pick<Target, 'fam' | 'n'>>;

const GLYPH: Record<MarkKind, string> = { primed: 'P', on: '✓', recover: 'R', fix: '↺', missed: '·', today: '·', none: '', ahead: '' };
const SAY: Record<MarkKind, string> = { primed: 'primed, on plan', on: 'on plan', recover: 'a recovery day that counts', fix: 'missed and can still count', missed: 'missed', today: 'today', none: 'no actions', ahead: 'still to come' };
const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Today › Week: the week in motion from Health Connect (board 118, 1.10.0-alpha.50), then the week's plan (board 110). */
export function WeekTab() {
  return (
    <>
      <WeekMotion />
      <WeekPlan />
    </>
  );
}

function WeekPlan() {
  const h = useHistory();
  const today = localDay();
  const mon = mondayOf(today);
  const next = addDays(mon, 7);
  const [stored, setStored] = useState<StoredTargets | undefined>(undefined);
  const [pick, setPick] = useState(0);
  useEffect(() => { void getSetting<StoredTargets>(TARGET_KEY, {}).then(setStored); }, []);
  if (!h || stored === undefined) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const age = ageOn(profile.value, today);
  const under18 = age !== null && age >= 0 && age < 18;
  const brief = (d: string) => briefingOn(h.parts, d, { checkIns: h.checkIns, under18 });
  const w = weekMarks(h.log, mon, today, under18);
  const sleep = sleepByMorning(h.rows);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter((d) => d <= today);
  const primed = days.filter((d) => (h.log[d]?.status ?? brief(d).status) === 'primed');
  const pl = primedLine(primed, sleep);
  const load = weekLoad(h.parts.efforts, mon, today);
  const wait = waiting28(h.waiting, today).length;
  const cardio = wait ? null : strainTolerance(h.sessions.filter((s) => !s.removed), today);
  const offers = targetsFor(h.log, mon, today, under18);
  const kept = stored[next] ?? null;
  const offer = kept ? { fam: kept.fam, n: kept.n, now: offers.find((o) => o.fam === kept.fam)?.now ?? 0 } : offers[pick % offers.length]!;
  const current = stored[mon] ?? null;
  const inRow = weeksInARow(h.log, mon, under18);
  const label = w.marks.map((m) => `${dayName(m.day)} ${SAY[m.kind]}`).join(', ');
  return (
    <>
      <section class="card fcard" data-testid="week-plan" aria-labelledby="wk-h">
        <span class="fcard__head">
          <h2 class="fcard__title" id="wk-h"><HeadIcon f="actions" />Week on Plan</h2>
          <span class={`pill ${w.onPlan >= WEEK_GOAL ? 'pill--ok' : 'pill--grey'}`} data-testid="week-goal">{w.onPlan >= WEEK_GOAL ? 'Goal reached' : `Goal ${WEEK_GOAL} of 7`}</span>
        </span>
        <p class="wk__big" data-testid="week-count">{w.onPlan} of 7 days</p>
        <div class="wk__days" role="img" aria-label={`${label}.`} data-testid="week-days">
          {w.marks.map((m, i) => <span key={m.day}><i class={m.kind} data-kind={m.kind} aria-hidden="true">{GLYPH[m.kind]}</i>{LETTER[i]}</span>)}
        </div>
        <div class="wk__legend" aria-hidden="true">
          <span><i style="background:var(--st-primed)" />Primed</span>
          <span><i style="background:var(--accent)" />On plan</span>
          <span><i style="background:var(--st-recover)" />Recovery, counts</span>
          <span><i style="box-shadow:0 0 0 1.5px var(--accent) inset" />Can still count</span>
        </div>
        <p class="small">
          {under18 ? 'A day counts when you did its training or sleep action; recovery days count too.' : 'A day counts when you did one of its actions; recovery days count too.'}
          {w.fix && <> <b data-testid="week-fix">{dayName(w.fix)} can still count:</b> do its 10-minute walk today.</>}
          {inRow >= 2 && !calm.value && <> {inRow} weeks in a row at {WEEK_GOAL} or more.</>}
        </p>
        {w.fix && <button type="button" class="btn btn--small btn--soft" onClick={() => void markRepaired(w.fix!, today)} data-testid="week-repair">I Did the Walk</button>}
        {current && <p class="small" data-testid="week-target-now">This week’s target: {targetText(current)} · {targetProgress(h.log, current, mon, today, under18)} so far.</p>}
      </section>
      <FourWeeks h={h} />
      {primed.length > 0 && (
        <section class="card fcard" data-testid="week-primed">
          <h2 class="fcard__title"><HeadIcon f="heart" />{primed.length} Primed Day{primed.length === 1 ? '' : 's'}</h2>
          <p class="small">{pl.names}.{pl.line ? ` ${pl.line}` : ''}</p>
        </section>
      )}
      <section class="card fcard" data-testid="week-load">
        <h2 class="fcard__title"><HeadIcon f="move" />Load and Health</h2>
        {load.thisWeek > 0 || load.lastWeek > 0 || load.avg ? (
          <div class="d6bars" data-testid="week-loadbars">
            {([['This week', load.thisWeek, ''], ['Last week', load.lastWeek, ''], ['4-week average', load.avg, 'd6bar--muted']] as const).filter(([, v]) => v !== null).map(([l, v, c]) => (
              <div key={l} class={`d6bar ${c}`}><span>{l}</span><span class="d6bar__t"><i style={`width:${Math.min(100, (v! / Math.max(load.thisWeek, load.lastWeek, load.avg ?? 0, 1)) * 100).toFixed(1)}%`} /></span><b>{v!.toLocaleString('en-CA')}</b></div>
            ))}
          </div>
        ) : <p class="small">Load shows once workouts have an effort rating (effort × minutes).</p>}
        {cardio && <p class="small" data-testid="week-cardio">Cardio Load: Strain <b>{Math.round(cardio.strain)}</b> a day against Tolerance <b>{Math.round(cardio.tolerance)}</b>; by Polar’s method, <b>{cardio.word}</b>: {WORD_MEANS[cardio.word].replace(/^./, (c) => c.toLowerCase())} <a href="#/today/cardio" data-testid="week-cardio-open">Cardio Load Buildup ›</a></p>}
        {wait > 0 && <p class="small" data-testid="week-cardio-wait">Cardio Load: {wait} {wait === 1 ? 'workout' : 'workouts'} in the last 28 days {wait === 1 ? 'waits' : 'wait'} for your heart-rate settings. <a href={HR_SETTINGS_HREF}>Set them ›</a></p>}
        <p class="small" data-testid="week-health">{weeklyLine(h.checkIns, mon)} Guardrails this week: {guardrailsIn(h.log, mon)}.</p>
      </section>
      <WeekPattern />
      <TestSlot compact />
      {offers.length > 0 && (
        <section class="card fcard" data-testid="week-target">
          <span class="fcard__head"><h2 class="fcard__title"><HeadIcon f="actions" />Next Week: One Target</h2><span class="pill pill--grey">One step up</span></span>
          <b data-testid="week-target-text">{targetText(offer)}</b>
          <p class="small">This week: {offer.now}. Targets climb a step at a time and count from Monday.</p>
          {kept ? (
            <p class="small" data-testid="week-target-kept">Kept for next week.</p>
          ) : (
            <div class="btnrow">
              <button type="button" class="btn btn--small btn--soft" onClick={() => { const t = { ...Object.fromEntries(Object.entries(stored).filter(([k]) => k >= addDays(mon, -56))), [next]: { fam: offer.fam, n: offer.n } }; setStored(t); void setSetting(TARGET_KEY, t); }} data-testid="week-target-keep">Keep It</button>
              {offers.length > 1 && <button type="button" class="btn btn--small btn--outline" onClick={() => setPick(pick + 1)} data-testid="week-target-other">Pick Another</button>}
            </div>
          )}
        </section>
      )}
      <p class="small">No alert when a week falls short.</p>
    </>
  );
}

const AGO = ['This week', 'Last week', '2 weeks ago', '3 weeks ago'];

/**
 * Your Four Weeks (navigation build 4, 1.10.0-alpha.44; board 101 and Calm mode): each of the last four weeks as days
 * on plan, mornings checked in and workouts, out of the week. Consistency instead of a streak.
 */
function FourWeeks({ h }: { h: History }) {
  const today = localDay();
  const age = ageOn(profile.value, today);
  const youth = age !== null && age >= 0 && age < 18;
  const checkIns = new Set(h.checkIns.map((c) => c.date.slice(0, 10)));
  const workouts = h.sessions.filter((s) => !s.removed).map((s) => s.start);
  const weeks = fourWeeks(h.log, checkIns, workouts, today, youth);
  const days = weeks.reduce((a, w) => a + w.days, 0);
  const of = weeks.reduce((a, w) => a + w.of, 0);
  return (
    <section class="card fcard" data-testid="four-weeks" aria-labelledby="fw-h">
      <h2 class="fcard__title" id="fw-h"><HeadIcon f="time" />Your Four Weeks</h2>
      <p class="small">Consistency, not streaks: how much of each week went to plan.</p>
      <div class="fw">
        {weeks.map((w, i) => (
          <div class="fw__row" key={w.mon} data-testid={`four-weeks-${i}`}>
            <span class="fw__k">{AGO[i]}<span class="small">from {formatDay(w.mon)}</span></span>
            <span class="fw__bar" role="img" aria-label={`${w.days} of ${w.of} days on plan`}><i style={{ width: `${(100 * w.days) / 7}%` }} /></span>
            <span class="small fw__v">{w.days} of {w.of} days · {w.mornings} check-in{w.mornings === 1 ? '' : 's'} · {w.workouts} workout{w.workouts === 1 ? '' : 's'}</span>
          </div>
        ))}
      </div>
      <p class="small" data-testid="four-weeks-total">Across the four weeks: {days} of {of} days on plan.</p>
    </section>
  );
}

/** Calm mode on Today: the four weeks, where the daily scores were. */
export function FourWeeksCard() {
  const h = useHistory();
  if (!h) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  return <FourWeeks h={h} />;
}
