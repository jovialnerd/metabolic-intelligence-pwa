import { useEffect, useMemo, useState } from 'preact/hooks';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, setSetting } from '../data/settings';
import { liveRows } from '../import/pipeline';
import { useMarkerRows, useSessions } from '../markers/data';
import { AUTO_TICK, endOf, tickSession, type DaySession } from '../today/evening';
import { sportName } from '../train/workouts';
import { titleCase } from '../ui/title';
import { useMinute } from './evening-hook';
import { latestByMetric } from '../markers/latest';
import { formatDay } from '../markers/dates';
import { ageOn, profile } from '../markers/profile';
import { planOf } from '../setup/polar';
import { setupDay } from '../setup/rules';
import { setup } from '../setup/setup';
import { testDays } from '../setup/quicktest-store';
import { actionSlots, caffeineCut, caffeineGuard, todaysActions, type Action, type StackPick } from '../today/actions';
import { GUARD_DAY_KEY, GUARD_LOG_KEY, guardShown, noteShown, notePassed, passedToday, pickGuard, steppedBack, type GuardDay, type GuardLog } from '../today/guard-budget';
import type { Guard } from '../today/status';
import { sessionFor } from '../today/plan-store';
import { weekdayOf } from '../train/plan';
import { localDay } from '../ui/day';
import { staffItems } from '../today/staff';
import type { ActionDayLog, ActionLog } from '../today/action-log';
import { readActionLog, writeActionDay } from '../today/action-log-store';
import { lastTimeLine } from '../today/last-time';
import { dayValues, oneSource } from '../today/baseline';
import { usePlanFor } from './DayPlan';
import { sportGoal, type TodayData } from './TodayCards';
import { hasLifestyle } from '../lifestyle/has';
import type { Playbook } from '../lifestyle/playbook';
import { GRADES_NOTICE_SHORT } from '../lifestyle/notice';
import './actions.css';
import { HeadIcon } from '../ui/head-icons';

/**
 * Today's Three for Today, the guardrail of the morning, staff cards and youth mode (Phase 6, build C,
 * 1.10.0-alpha.38; boards 103, 112 and 115). The wording is the bank in src/today/actions.ts.
 */

const ACTIONS_KEY = 'today.actions';
/** The guardrails that offer a rest day or an easy session (board 112). */
const GUARD_CHOICE = new Set(['norest', 'hard2', 'load', 'long', 'travel', 'hr2']);
interface ActionDay {
  day: string;
  swaps: number[];
  done: string[];
  not: string[];
  /** The training action ticked from a logged workout (1.10.0-alpha.41), with the workout it came from. */
  auto?: { id: string; kind: string; start: string; end: number };
  /** Actions whose automatic tick was undone today: they are not ticked again. */
  undone?: string[];
}

const CAFFEINE = (id: string, name: string) => id === 'I69' || /caffeine|coffee/i.test(name);
const TEST_DAYS = [1, 4];

/** Everything Three for Today and the guardrail screen read, from one place (1.10.0-alpha.42). */
function useActions(data: TodayData) {
  const b = data.b;
  const today = localDay();
  const { plan, type, settings, firstServe, ready } = usePlanFor(today);
  const rows = useMarkerRows();
  const st = setup.value;
  const age = ageOn(profile.value, today);
  const youth = age !== null && age >= 0 && age < 18;
  const [state, setState] = useState<ActionDay | null>(null);
  const [log, setLog] = useState<GuardLog | null>(null);
  const [gday, setGday] = useState<GuardDay | null>(null);
  const [taken, setTaken] = useState<Map<string, number> | null>(null);
  const [tests, setTests] = useState<{ days: string[] } | null>(null);
  const [alog, setAlog] = useState<ActionLog | null>(null);
  const sessions = useSessions();
  const now = useMinute();
  // Staging builds: the Playbook fills the slots (lifestyle phase 4). Loaded with its engine on first use; undefined
  // while it loads, so the card does not change under you.
  const [pb, setPb] = useState<{ daily: typeof import('../lifestyle/daily'); book: Playbook } | null | undefined>(hasLifestyle() ? undefined : null);
  useEffect(() => {
    if (!hasLifestyle()) return;
    let live = true;
    void Promise.all([import('../lifestyle/use'), import('../lifestyle/daily')])
      .then(async ([u, daily]) => {
        const r = await u.loadPlaybook();
        if (live) setPb(r.status === 'ready' ? { daily, book: r.book } : null);
      })
      .catch(() => live && setPb(null));
    return () => { live = false; };
  }, [dataVersion.value]);
  const qt = st && !st.kept ? planOf(st).test : null;
  useEffect(() => {
    let live = true;
    const from = new Date(`${today}T12:00:00`);
    from.setDate(from.getDate() - 28);
    const since = from.toISOString().slice(0, 10);
    void Promise.all([
      getSetting<ActionDay | null>(ACTIONS_KEY, null),
      getSetting<GuardLog>(GUARD_LOG_KEY, {}),
      getSetting<GuardDay | null>(GUARD_DAY_KEY, null),
      personalDb().doseLog.where('date').between(since, today, true, true).toArray(),
      qt ? testDays(qt) : Promise.resolve({ days: [] as string[], best: null }),
      readActionLog()
    ]).then(([a, l, g, doses, t, al]) => {
      if (!live) return;
      setState(a?.day === today ? a : { day: today, swaps: [], done: [], not: [] });
      setLog(l);
      setGday(g);
      const days = new Map<string, Set<string>>();
      for (const d of liveRows(doses)) if (d.taken) (days.get(d.ingredientId) ?? days.set(d.ingredientId, new Set()).get(d.ingredientId)!).add(d.date);
      setTaken(new Map([...days].map(([k, v]) => [k, v.size])));
      setTests(t);
      setAlog(al);
    });
    return () => { live = false; };
  }, [dataVersion.value, today, qt?.id]);

  const bed = settings.anchors.bed;
  const picks = useMemo<StackPick[]>(() => {
    if (!plan || !taken) return [];
    return plan.windows.flatMap((w) => w.activity || w.at === null ? [] : w.entries.filter((e) => e.kind === 'stack' && !CAFFEINE(e.id, e.name)).map((e) => ({ id: e.id, name: e.name, dose: e.dose, time: w.time, window: w.label, note: e.why, taken28: taken.get(e.id) ?? 0 })));
  }, [plan, taken]);
  const caffeine = useMemo(() => (plan && !youth ? plan.windows.flatMap((w) => (w.at === null ? [] : w.entries.filter((e) => e.kind === 'stack' && CAFFEINE(e.id, e.name)).map((e) => ({ name: e.name, dose: e.dose, time: w.time })))) : []), [plan, youth]);

  // The morning's guardrail: one, by the budget; caffeine timing joins the ones the briefing found.
  const cg = caffeineGuard(caffeine, bed);
  const active: Guard[] = b.status ? [...b.guards, ...(cg ? [cg] : [])] : [];
  const guard = log ? pickGuard(active, log, today, gday) : null;
  useEffect(() => {
    // Remembered once a morning, so the card does not change under you.
    if (!log || !ready || gday?.day === today || !b.status) return;
    if (guard) {
      const next = noteShown(log, guard, today);
      setLog(next);
      void setSetting(GUARD_LOG_KEY, next);
    }
    const g = { day: today, id: guard?.id ?? null };
    setGday(g);
    void setSetting(GUARD_DAY_KEY, g);
  }, [guard?.id, gday?.day, !!log, ready, b.status]);
  useEffect(() => {
    if (log && ready && b.status && (guardShown.value?.day !== today || guardShown.value.id !== (guard?.id ?? null))) guardShown.value = { day: today, id: guard?.id ?? null };
  }, [guard?.id, !!log, ready, b.status, today]);

  if (!ready || !state || !log || !taken || !tests || !alog || pb === undefined) return null;
  const staff = rows ? staffItems(rows, youth, b.pulse.v7) : [];

  if (b.pause) return { kind: 'pause' as const };
  if (!b.status) return { kind: 'wait' as const };

  const f = rows ? latestByMetric(rows).get('ferritin') : undefined;
  const ferritin = f && f.value >= 35 && f.value <= 50 ? { v: Math.round(f.value), date: formatDay(f.date.slice(0, 10)) } : undefined;
  const multi = !!qt && qt.fields.length > 1;
  const wd = new Date(`${today}T12:00:00`).getDay();
  const testDue = !!qt && !tests.days.includes(today) && (!multi || setupDay(st, today) !== null || TEST_DAYS.includes(wd));
  const mg = caffeine.length ? Math.max(...caffeine.map((c) => Number(/(\d+)\s*mg/.exec(c.dose)?.[1] ?? 100))) : 0;
  const session = type === 'training' ? sessionFor(settings, weekdayOf(today)) : undefined;
  const held = b.status === 'recover' || guard?.id === 'unwell' || guard?.id === 'hard2' || guard?.id === 'norest';
  const play = pb && !youth ? pb.daily.dailyPicks(pb.book, { type, recover: held }, { bed, wake: settings.anchors.wake, ...(session ? { session } : {}) }) : null;
  const slots = actionSlots({
    b,
    sport: sportGoal(),
    youth,
    dayIndex: Math.floor(Date.parse(`${today}T12:00:00Z`) / 86_400_000),
    dayType: type,
    ...(session ? { session } : {}),
    firstServe,
    sportName: st ? planOf(st).sport : null,
    bed,
    weightKg: rows ? latestByMetric(rows).get('weight')?.value ?? null : null,
    stack: picks,
    ...(testDue && qt ? { test: { title: qt.title, multi, days: tests.days.length, ...(tests.days.length ? { last: formatDay(tests.days[tests.days.length - 1]!) } : {}) } } : {}),
    ...(ferritin && !staff.some((s) => s.startsWith('Ferritin')) ? { ferritin } : {}),
    guard,
    caffeineCut: caffeine.length ? caffeineCut(bed, mg) : null,
    play
  });
  const acts = todaysActions(slots, state.swaps);
  const done = acts.filter((a) => state.done.includes(a.id)).length;
  const save = (next: ActionDay) => {
    setState(next);
    void setSetting(ACTIONS_KEY, next);
  };
  const toggle = (list: 'done' | 'not', a: Action) => {
    const other = list === 'done' ? 'not' : 'done';
    const has = state[list].includes(a.id);
    const next: ActionDay = { ...state, [list]: has ? state[list].filter((x) => x !== a.id) : [...state[list], a.id], [other]: state[other].filter((x) => x !== a.id) };
    // Undoing (or overruling) an automatic tick keeps it from coming back today.
    if (state.auto?.id === a.id && (list === 'not' || has)) {
      delete next.auto;
      next.undone = [...(state.undone ?? []), a.id];
    }
    save(next);
  };
  const swap = (i: number) => {
    const swaps = [...state.swaps];
    while (swaps.length <= i) swaps.push(0);
    swaps[i] = (swaps[i] ?? 0) + 1;
    save({ ...state, swaps });
  };
  const stepped = guard ? steppedBack(log, guard.id) : false;
  // Board 112: rest, easy or not today. The choice sets the first action; "Done" still marks it done.
  const choiceAt = (k: 'rest' | 'easy'): number | null => {
    const i = (slots[0] ?? []).findIndex((a) => (k === 'rest' ? a.id === 'train-rest' || a.id === 'train-restday' : a.id === 'train-easy'));
    return i >= 0 ? i : null;
  };
  const pick = (i: number) => {
    const swaps = [...state.swaps];
    swaps[0] = i;
    save({ ...state, swaps });
  };
  const others = active.filter((g) => g.id !== guard?.id && g.id !== 'unwell');
  const last = b.status ? lastTimeLine(alog, b.status, today, dayValues(oneSource((rows ?? []).filter((r) => r.metric === 'sleep_duration'), today))) : null;
  const entry: ActionDayLog = {
    day: today,
    status: b.status,
    acts: acts.map((a) => ({ id: a.id, tag: a.tag, title: a.title })),
    done: acts.filter((a) => state.done.includes(a.id)).map((a) => a.id),
    not: acts.filter((a) => state.not.includes(a.id)).map((a) => a.id),
    guard: guard?.id ?? null,
    ...(guard && passedToday(log, guard.id, today) ? { guardPassed: true } : {})
  };
  const tick = tickSession(sessions, today, now);
  return { kind: 'ready' as const, b, today, youth, state, log, setLog, guard, active, slots, acts, done, save, toggle, swap, stepped, choiceAt, pick, held: others, last, entry, tick };
}

/** Today's Three for Today, with the guardrail of the morning in brief (its screen holds the choice, board 112). */
export function ThreeForToday({ data }: { data: TodayData }) {
  const x = useActions(data);
  if (!x) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  if (x.kind === 'pause') {
    return (
      <section class="card fcard" data-testid="actions">
        <span class="fcard__title"><HeadIcon f="safety" />Today’s Actions Are Paused</span>
        <span class="small">The briefing shows nothing else today. Your check-in is saved with today’s date. <a href="#/today/talk">Talk to someone ›</a></span>
      </section>
    );
  }
  if (x.kind === 'wait') {
    return (
      <section class="card fcard" data-testid="actions">
        <span class="fcard__title"><HeadIcon f="actions" />Three for Today</span>
        <span class="small" data-testid="actions-wait">Your three actions come with this morning’s check-in.</span>
      </section>
    );
  }
  const { today, youth, state, log, guard, slots, acts, done, save, toggle, swap, stepped, last, entry, tick } = x;
  return (
    <>
      <LogDay entry={entry} />
      <AutoTick act={acts[0]} state={state} tick={tick} save={save} />
      <section class="card fcard" data-testid="actions" aria-labelledby="acts-h">
        <span class="fcard__head">
          <span class="fcard__title" id="acts-h"><HeadIcon f="actions" />Three for Today</span>
          <span class="pill pill--grey" data-testid="actions-count">{done} of {acts.length} done</span>
        </span>
        <ol class="acts">
          {acts.map((a, i) => {
            const isDone = state.done.includes(a.id);
            const isNot = state.not.includes(a.id);
            return (
              <li key={a.id} class={`act${isDone ? ' act--done' : ''}${isNot ? ' act--not' : ''}`} data-testid={`act-${i}`}>
                <span class="act__n" aria-hidden="true">{isDone ? '✓' : i + 1}</span>
                <span class="act__tag">{a.tag}</span>
                <b class="act__title">{a.title}</b>
                <span class="small">{a.sub}</span>
                <span class="act__why" data-testid={`act-why-${i}`}>{a.why}</span>
                {a.from && <a class="act__from" href={`#/plan/action/${a.fromId ?? ''}`} data-testid={`act-from-${i}`}>{a.from}</a>}
                {isNot && <span class="small">Not today: a choice, not a failure.</span>}
                {isDone && state.auto?.id === a.id && <span class="small" data-testid={`act-auto-${i}`}>Ticked from your logged workout: {titleCase(sportName(state.auto.kind))}, {hm(Date.parse(state.auto.start))}–{hm(state.auto.end)}. Not right? Tap Done to undo.</span>}
                <span class="act__ctl">
                  <button type="button" aria-pressed={isDone} onClick={() => toggle('done', a)} data-testid={`act-done-${i}`}>Done</button>
                  {(slots[i]?.length ?? 0) > 1 && <button type="button" onClick={() => swap(i)} data-testid={`act-swap-${i}`}>Swap</button>}
                  <button type="button" aria-pressed={isNot} onClick={() => toggle('not', a)} data-testid={`act-not-${i}`}>Not today</button>
                </span>
              </li>
            );
          })}
        </ol>
        {acts.some((a) => a.from) && <p class="small act__ai" data-testid="acts-ai">{GRADES_NOTICE_SHORT}</p>}
        {guard ? (
          <div class="guard" role="note" data-testid="guardrail">
            <span class="guard__k">Guardrail · {guard.label}</span>
            <b data-testid="guardrail-text">{guard.text}</b>
            <span class="small" data-testid="guardrail-detail">{guard.detail}</span>
            {guard.id !== 'unwell' && (stepped ? (
              <span class="small" data-testid="guardrail-stepped">Passed over twice: it steps back until it gets worse.</span>
            ) : passedToday(log, guard.id, today) ? (
              <span class="small" data-testid="guardrail-passed">Not today, noted. It comes back in 72 hours, or sooner if it gets worse.</span>
            ) : null)}
            {guard.id !== 'unwell' && <a class="btn btn--small btn--soft" href="#/today/guardrail" data-testid="guardrail-open">Your Choice ›</a>}
          </div>
        ) : (
          <span class="small" data-testid="guardrail-none">No guardrail today. At most one shows each morning.</span>
        )}
        {last && <p class="proof small" data-testid="last-time">{last}</p>}
      </section>
      {youth && <YouthCard />}
    </>
  );
}

/** The guardrail screen's heading (board 112: "Seven Days Without a Break"), one short line per guardrail. */
const HEADLINE: Record<string, string> = {
  norest: 'Seven Days Without a Break',
  hard2: 'Two Hard Days in a Row',
  load: 'This Week’s Load Is Well Up',
  long: 'Longer Than Any Session This Month',
  sleep: 'Your Week’s Sleep Is Short',
  hr2: 'Night Heart Rate Up Two Nights',
  travel: 'Across Time Zones',
  caffeine: 'Caffeine Close to Bedtime',
  unwell: 'Feeling Unwell: An Easy Day'
};
const headline = (g: { id: string; label: string }) => HEADLINE[g.id] ?? titleCase(`Guardrail: ${g.label}`);

/**
 * Today › Briefing › Guardrail (board 112), a screen of its own since navigation build 2 (1.10.0-alpha.42): the
 * guardrail of the morning, your choice of rest, an easy session or not today, and how guardrails work, with what was
 * held back. The choice sets Three for Today's first action, as it did on the card.
 */
export function GuardrailScreen({ data }: { data: TodayData }) {
  const x = useActions(data);
  if (!x) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  if (x.kind !== 'ready' || !x.guard) {
    return (
      <section data-testid="guardrail-screen">
        <h1 class="picktitle" data-testid="guardrail-h1">No Guardrail Today</h1>
        <p class="small">At most one shows each morning. Anything that sends you to a person always shows.</p>
        <a class="btn btn--small btn--soft" href="#/today">Back to Home ›</a>
      </section>
    );
  }
  const { guard, state, slots, choiceAt, pick, log, setLog, today, stepped, held } = x;
  const on = (k: 'rest' | 'easy') => (state.swaps[0] ?? 0) % (slots[0]?.length || 1) === choiceAt(k);
  const passed = passedToday(log, guard.id, today);
  const rows: [string, string][] = [
    ['One a morning', 'At most one shows each morning. Anything that sends you to a person always shows.'],
    ['Held back today', held.length ? `${held.map((g) => g.label).join(', ')}. ${held.length === 1 ? 'It shows' : 'They show'} on a later morning if ${held.length === 1 ? 'it stays' : 'they stay'}.` : 'Nothing else today.'],
    ['No repeats unchanged', stepped ? 'Passed over twice: this one steps back until it gets worse.' : 'A repeat waits 72 hours unless it gets worse; passed over twice, a guardrail steps back.'],
    ['Context, not a forecast', 'Thresholds come from consensus papers and your own range; some are design defaults your staff confirm. None of them predicts an injury.']
  ];
  return (
    <section data-testid="guardrail-screen">
      <h1 class="picktitle" data-testid="guardrail-h1">{headline(guard)}</h1>
      <div class="guard" role="note" data-testid="guardrail" style={{ margin: '12px 0' }}>
        <span class="guard__k">Guardrail · {guard.label}</span>
        <b data-testid="guardrail-text">{guard.text}</b>
        <span class="small" data-testid="guardrail-detail">{guard.detail}</span>
      </div>
      {guard.id !== 'unwell' && (
        <section class="card fcard" data-testid="guardrail-choice-card">
          <span class="fcard__title"><HeadIcon f="safety" />Your Choice</span>
          <span class="btnrow" data-testid="guardrail-choice">
            {GUARD_CHOICE.has(guard.id) && choiceAt('rest') !== null && <button type="button" class="btn btn--small btn--primary" aria-pressed={on('rest')} onClick={() => pick(choiceAt('rest')!)} data-testid="guardrail-rest">Rest Day</button>}
            {GUARD_CHOICE.has(guard.id) && choiceAt('easy') !== null && <button type="button" class="btn btn--small btn--soft" aria-pressed={on('easy')} onClick={() => pick(choiceAt('easy')!)} data-testid="guardrail-easy">Easy Session</button>}
            {!stepped && !passed && <button type="button" class="btn btn--small btn--outline" onClick={() => { const next = notePassed(log, guard, today); setLog(next); void setSetting(GUARD_LOG_KEY, next); }} data-testid="guardrail-not">Not Today</button>}
          </span>
          {passed ? (
            <span class="small" data-testid="guardrail-passed">Not today, noted. It comes back in 72 hours, or sooner if it gets worse.</span>
          ) : (
            <span class="small">“Not today” is a choice, not a failure. It shows in a summary only if you share one.</span>
          )}
          <span class="small">Your choice sets the first of Three for Today. <a href="#/today" data-testid="guardrail-back">Back to Home ›</a></span>
        </section>
      )}
      <section class="card fcard" data-testid="guardrail-how">
        <span class="fcard__title"><HeadIcon f="safety" />How Guardrails Work</span>
        <ul class="plain small">{rows.map(([b, t]) => <li key={b} data-testid={b === 'Held back today' ? 'guardrail-held' : undefined}><b>{b}.</b> {t}</li>)}</ul>
      </section>
    </section>
  );
}

const hm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/**
 * A workout logged today ticks the training action (1.10.0-alpha.41): as planned, the key session or the match, once
 * a workout of 20 minutes or more has ended. Not an easy session or rest, not after "Not today", and not again once
 * undone.
 */
function AutoTick({ act, state, tick, save }: { act: Action | undefined; state: ActionDay; tick: (DaySession & { kind: string }) | null; save: (d: ActionDay) => void }) {
  const go = !!act && !!tick && AUTO_TICK.has(act.id) && !state.auto && !state.done.includes(act.id) && !state.not.includes(act.id) && !(state.undone ?? []).includes(act.id);
  useEffect(() => {
    if (!go || !act || !tick) return;
    save({ ...state, done: [...state.done, act.id], auto: { id: act.id, kind: tick.kind, start: tick.start, end: endOf(tick) } });
  }, [go]);
  return null;
}

/** Keeps the morning in the action log (Week, Month, the payoff card and a shared summary read it). */
function LogDay({ entry }: { entry: ActionDayLog }) {
  const key = JSON.stringify(entry);
  useEffect(() => {
    void writeActionDay(entry, entry.day);
  }, [key]);
  return null;
}

/** Youth mode (board 115): what changes under 18. */
function YouthCard() {
  const rows: [string, string][] = [
    ['Food only', 'No supplement, caffeine or energy-drink actions. Staff can add a medical reminder.'],
    ['No weight or calories', 'Weight, body composition and calories stay off your screens; height is checked each quarter.'],
    ['Growth check', 'Grown fast lately? Talk to your staff: training may need to change during a growth spurt.'],
    ['Sleep 8 to 10 hours', 'The sleep guardrail starts under 8 hours, not 7.'],
    ['Head knock', 'Tell a parent or guardian and your coach, and get checked within 24 hours.'],
    ['Set up together', 'A parent or guardian agrees to this with you. The age for your own consent differs by country, from 13 to 16.'],
    ['No food streaks', 'Week on plan counts training and sleep only.']
  ];
  return (
    <section class="card fcard" data-testid="youth-mode">
      <span class="fcard__head"><span class="fcard__title"><HeadIcon f="safety" />Youth Mode</span><span class="pill pill--ok">Under 18</span></span>
      <ul class="plain small">{rows.map(([b, s]) => <li key={b}><b>{b}.</b> {s}</li>)}</ul>
    </section>
  );
}
