import { setup } from '../setup/setup';
import { PLANNED_SPORTS, RACE_SPORTS, sportName, sportOn } from '../setup/rules';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { DoseTaken, MarkerLog, StackItem } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, shared, stackChoice, touch } from '../data/settings';
import { liveRows } from '../import/pipeline';
import { dashPlans, type DashPlans } from '../legacy/dayplan';
import { latestSnapshot, type LegacySnapshot } from '../legacy/snapshot';
import { activeStack, type StackChoice } from '../stack/active';
import type { DataPack } from '../data/pack-types';
import { buildDayPlan, nextWindow, type DayPlan, type PlanEntry, type PlanWindow, type SlotId } from '../today/dayplan';
import { loadPlanSettings, PLAN_DEFAULTS, savePlan, sessionFor, type PlanSettings } from '../today/plan-store';
import { dayType as dayTypeOf, DEFAULT_SERVE, firstServeOn, matchOn, weekdayOf, WEEKDAYS, type DayType } from '../train/plan';
import { loadTrain, setDayType, upsertMatch, type TrainSettings } from '../train/store';
import { localDay } from '../ui/day';
import { usableDate } from '../markers/dates';
import { hasLifestyle } from '../lifestyle/has';
import { dayValues, oneSource } from '../today/baseline';
import { effectiveAnchors, measuredTimes, type EffectiveAnchors } from '../today/anchors';
import { Icon, ICON } from './TodayCards';
import { titleCase } from '../ui/title';

export const TYPE_NAME: Record<DayType, string> = { training: 'Training', match: 'Match', rest: 'Rest' };

/** Keeps a number with its unit on one line: "2\u00a0h", "25\u00a0g". */
export const nb = (t: string) => t.replace(/(\d) (g|h|L|min|mg|kg|µg)\b/g, '$1\u00a0$2');

/** Built on first use, not at load: TodayCards and this module import each other. */
let slotIcons: Record<SlotId, string> | null = null;
function slotIcon(id: SlotId): string {
  slotIcons ??= {
    wake: ICON.sun,
    breakfast: ICON.sun,
    lunch: ICON.bowl,
    preload: ICON.bolt,
    pre: ICON.bolt,
    session: ICON.pulse,
    post: ICON.shaker,
    afternoon: ICON.bowl,
    dinner: ICON.plate,
    winddown: ICON.moon,
    prematch: ICON.bowl,
    final: ICON.bolt,
    warmup: ICON.pulse,
    play: ICON.ball,
    recovery: ICON.wave
  };
  return slotIcons[id];
}
const MEAL_SLOTS = new Set<SlotId>(['breakfast', 'lunch', 'dinner', 'post', 'prematch']);

/** Your imported Metabolic Intelligence dashboard's day plans, read once per data change. */
export function useDashPlans(): DashPlans {
  const p = pack.value;
  const [snap, setSnap] = useState<LegacySnapshot | null>(null);
  useEffect(() => {
    void shared('snap.metabolic', () => latestSnapshot(personalDb(), 'metabolic')).then(setSnap);
  }, [dataVersion.value]);
  return useMemo(() => (p ? dashPlans(snap, p) : {}), [snap, p]);
}

/** Latest body weight in kg, for the food targets (null when none is logged). */
export function latestWeight(rows: MarkerLog[] | null): number | null {
  const w = liveRows(rows ?? []).filter((r) => r.metric === 'weight' && Number.isFinite(r.value));
  if (!w.length) return null;
  w.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return w[w.length - 1]!.value;
}

export interface PlanFor {
  plan: DayPlan | null;
  /** The day type shown (rest when none is set). */
  type: DayType;
  /** Where it comes from: Today's change for the date, a saved match, the usual week; "none" when unset. */
  from: 'date' | 'match' | 'week' | 'none';
  /** The first serve the plan uses on a match day. */
  firstServe: string;
  ready: boolean;
  /** Plan's settings, with the day's anchors as they apply (staging: measured, else Plan's; board 152). */
  settings: PlanSettings;
  /** The anchors with where each came from. */
  anchors: EffectiveAnchors;
  train: TrainSettings | null;
}

/** Bedtime and wake time by morning, one source (staging builds: lifestyle phase 4). */
export interface SleepTimes {
  bed: Map<string, number>;
  wake: Map<string, number>;
}

export interface Sources {
  train: TrainSettings;
  settings: PlanSettings;
  rows: StackItem[];
  weight: number | null;
  snap: LegacySnapshot | null;
  /** Null in production builds, where Plan's own times always apply. */
  sleep: SleepTimes | null;
}

async function loadSleepTimes(): Promise<SleepTimes> {
  const rows = liveRows(await personalDb().markerLogs.where('metric').anyOf(['sleep_start', 'sleep_end']).toArray()).filter((r) => usableDate(r.date));
  const one = (metric: string) => dayValues(oneSource(rows.filter((r) => r.metric === metric)));
  return { bed: one('sleep_start'), wake: one('sleep_end') };
}

/** The day's anchors for a date: measured times as of that morning where the build has them, else Plan's. */
export function anchorsOn(src: Pick<Sources, 'settings' | 'sleep'>, date: string): EffectiveAnchors {
  return effectiveAnchors(src.settings.anchors, src.sleep ? measuredTimes(src.sleep.bed, src.sleep.wake, date) : null);
}

/**
 * Everything a plan needs, read in one go (one render instead of one per source). The keys are
 * the ones other screens share, so Today's cards read each table once.
 */
export function usePlanSources(): Sources | null {
  const [s, setS] = useState<Sources | null>(null);
  useEffect(() => {
    let live = true;
    const db = personalDb();
    void Promise.all([
      shared('train', loadTrain),
      shared('plan', loadPlanSettings),
      shared('stackConfig', () => db.stackConfig.toArray()),
      shared('markers.weight', async () => (await db.markerLogs.where('metric').equals('weight').toArray()).filter((r) => usableDate(r.date))),
      shared('snap.metabolic', () => latestSnapshot(db, 'metabolic')),
      hasLifestyle() ? shared('markers.sleepTimes', loadSleepTimes) : Promise.resolve(null)
    ]).then(([train, settings, rows, weight, snap, sleep]) => {
      if (live) setS({ train, settings, rows, weight: latestWeight(weight), snap, sleep });
    });
    return () => { live = false; };
  }, [dataVersion.value]);
  return s;
}

/** Builds the plan for a date from every setting; `force` shows another day type (Train › Match day). */
export function usePlanFor(date: string, force?: { type: DayType; firstServe?: string }): PlanFor {
  const p = pack.value;
  const src = usePlanSources();
  const anchors = useMemo(() => anchorsOn(src ?? { settings: PLAN_DEFAULTS, sleep: null }, date), [src, date]);
  const settings = useMemo(() => ({ ...(src?.settings ?? PLAN_DEFAULTS), anchors: { wake: anchors.wake, bed: anchors.bed } }), [src, anchors]);
  const ready = !!src && !!p;
  const t = src?.train;
  const known = t ? dayTypeOf(date, t) : null;
  const type: DayType = force?.type ?? known ?? 'rest';
  const from: PlanFor['from'] = force ? 'date' : !t || !known ? 'none' : t.dayFor?.date === date ? 'date' : matchOn(date, t.matches) ? 'match' : 'week';
  // One first serve per date, wherever it was set (Train › Match day or Today's card).
  const firstServe = force?.firstServe ?? (t ? firstServeOn(date, t.matches) : DEFAULT_SERVE);
  const choice = stackChoice.value;
  const dash = useMemo<DashPlans>(() => (p && src?.snap ? dashPlans(src.snap, p) : {}), [p, src?.snap]);
  const plan = useMemo(() => (src && p ? planOn(src, p, date, choice, dash, type, firstServe) : null), [src, p, type, firstServe, dash, date, choice]);
  return { plan, type, from, firstServe, ready, settings, anchors, train: t ?? null };
}

/**
 * The plan for a date from the sources, without a hook: Plan › Day uses it for one date, Day pairs (1.10.0-alpha.47)
 * for each of the last mornings, so "every dose taken" counts the doses Plan showed that day. The stack is the one
 * active on that date; day type and first serve are that date's unless given.
 */
export function planOn(src: Sources, p: DataPack, date: string, choice: StackChoice, dash: DashPlans, type?: DayType, firstServe?: string): DayPlan {
  const settings = src.settings;
  const t = type ?? dayTypeOf(date, src.train) ?? 'rest';
  const a = anchorsOn(src, date);
  return buildDayPlan({
    type: t,
    anchors: { wake: a.wake, bed: a.bed },
    session: sessionFor(settings, weekdayOf(date)),
    firstServe: firstServe ?? firstServeOn(date, src.train.matches),
    fast: settings.fast,
    active: activeStack(p, choice, src.rows, date),
    pack: p,
    overrides: settings.overrides[t] ?? {},
    dash: settings.dashboard ? (dash[t] ?? null) : null,
    meals: settings.meals[t] ?? {},
    weightKg: src.weight,
    recoveryCount: src.train.recovery.length
  });
}

export function useTaken(date: string): [DoseTaken[], (id: string, window: string) => void] {
  const [taken, setTaken] = useState<DoseTaken[]>([]);
  useEffect(() => {
    let live = true;
    void personalDb().doseLog.where('date').equals(date).toArray().then((r) => { if (live) setTaken(r); });
    return () => { live = false; };
  }, [dataVersion.value, date]);
  async function toggle(ingredientId: string, window: string) {
    const want = !taken.some((t) => t.ingredientId === ingredientId && t.window === window && t.taken);
    // Show the tick at once; the stored row follows (a re-render before the write lands must not undo the tick).
    setTaken((t) => [...t.filter((x) => !(x.ingredientId === ingredientId && x.window === window)), { date, ingredientId, window, taken: want }]);
    const db = personalDb();
    const existing = await db.doseLog.where('[date+ingredientId+window]').equals([date, ingredientId, window]).first();
    if (existing?.id !== undefined) await db.doseLog.update(existing.id, { taken: want });
    else await db.doseLog.add({ date, ingredientId, window, taken: want });
    touch();
  }
  return [taken, (id, w) => void toggle(id, w)];
}

/** What counts toward a window's "done": its stack items, or its dashboard items when it has only those. */
export function counted(w: PlanWindow): PlanEntry[] {
  const stack = w.entries.filter((e) => e.kind === 'stack');
  return stack.length ? stack : w.entries;
}

function MealNote({ w, type, settings }: { w: PlanWindow; type: DayType; settings: PlanSettings }) {
  const [edit, setEdit] = useState<string | null>(null);
  if (!w.meal && !MEAL_SLOTS.has(w.id)) return null;
  const save = async (text: string | null) => {
    const mine = { ...(settings.meals[type] ?? {}) };
    if (text && text.trim()) mine[w.id] = text.trim();
    else delete mine[w.id];
    await savePlan('meals', { ...settings.meals, [type]: mine });
    setEdit(null);
  };
  if (edit !== null)
    return (
      <div class="meal meal--edit">
        <label class="meal__field">
          <span class="small">Your usual {w.label.toLowerCase()} on {TYPE_NAME[type].toLowerCase()} days</span>
          <input type="text" value={edit} maxLength={140} onInput={(e) => setEdit((e.currentTarget as HTMLInputElement).value)} data-testid={`meal-input-${w.id}`} />
        </label>
        <div class="meal__actions">
          <button type="button" class="btn btn--small" onClick={() => void save(edit)} data-testid={`meal-save-${w.id}`}>Save</button>
          {w.mealFrom === 'you' && <button type="button" class="btn btn--small btn--soft" onClick={() => void save(null)}>Clear</button>}
          <button type="button" class="btn btn--small btn--soft" onClick={() => setEdit(null)}>Cancel</button>
        </div>
      </div>
    );
  return (
    <div class="meal">
      {w.meal ? (
        <span class="small"><b>Your usual meal{w.mealFrom === 'dashboard' ? ' (dashboard)' : ''}:</b> {w.meal}</span>
      ) : (
        <span class="small">No usual meal noted.</span>
      )}
      <button type="button" class="linkbtn" onClick={() => setEdit(w.meal)} data-testid={`meal-edit-${w.id}`}>{w.meal ? 'Edit' : 'Add'}</button>
    </div>
  );
}

function EntryRow({ e, on, toggle, readOnly }: { e: PlanEntry; on: boolean; toggle: () => void; readOnly?: boolean }) {
  const text = (
    <span class="pentry__text">
      <span><b>{e.name}</b> {e.dose}{e.optional ? ' · optional' : ''}</span>
      {e.why && <span class={e.flag ? 'small plan__flag' : 'small'} data-testid={e.flag ? `plan-flag-${e.id}` : undefined}>{e.why}</span>}
      {e.tag && <span class="tag">{e.tag}</span>}
    </span>
  );
  if (readOnly) return <li class="pentry pentry--read">{text}</li>;
  return (
    <li class="pentry">
      <label>
        <input type="checkbox" checked={on} onChange={toggle} />
        {text}
      </label>
    </li>
  );
}

/** The day's windows on a rail: times, food targets, your usual meal, and the items to tick. */
export function PlanTimeline({ plan, date, type, settings, readOnly }: { plan: DayPlan; date: string; type: DayType; settings: PlanSettings; readOnly?: boolean }) {
  const [taken, toggle] = useTaken(date);
  const isTaken = (id: string, w: string) => taken.some((t) => t.ingredientId === id && t.window === w && t.taken);
  const done = (w: PlanWindow) => counted(w).every((e) => isTaken(e.id, w.id));
  const now = new Date();
  const isToday = date === localDay();
  const next = isToday && !readOnly ? nextWindow(plan, now.getHours() * 60 + now.getMinutes(), done) : undefined;
  const n = plan.windows.length;
  // Until you open or close one, the next window is open (all of them when read-only). A closed window's items are not drawn.
  const [opened, setOpened] = useState<Set<SlotId> | null>(null);
  const isOpen = (id: SlotId) => (opened ? opened.has(id) : readOnly || next?.id === id);
  const onToggle = (id: SlotId, open: boolean) => {
    if (open === isOpen(id)) return;
    const s = new Set(plan.windows.filter((w) => isOpen(w.id)).map((w) => w.id));
    if (open) s.add(id);
    else s.delete(id);
    setOpened(s);
  };
  return (
    <ol class="timeline">
      {plan.windows.map((w, i) => {
        const cnt = counted(w);
        const got = cnt.filter((e) => isTaken(e.id, w.id)).length;
        const stack = w.entries.filter((e) => e.kind === 'stack');
        const extra = w.entries.filter((e) => e.kind === 'dash');
        const isNext = next?.id === w.id;
        const allDone = cnt.length > 0 && got === cnt.length;
        return (
          <li key={w.id} class={`tl${isNext ? ' tl--next' : ''}${allDone ? ' tl--done' : ''}${w.activity ? ' tl--activity' : ''}`}>
            <div class="tl__time">
              <b>{w.time}</b>
              {w.rel && <span>{w.rel}</span>}
            </div>
            <div class={`tl__rail${i === 0 ? ' tl__rail--first' : ''}${i === n - 1 ? ' tl__rail--last' : ''}`} aria-hidden="true">
              <span class="tl__dot"><Icon d={slotIcon(w.id)} size={16} /></span>
            </div>
            <div class="tl__body">
              {w.activity && !w.entries.length ? (
                <div class="tlcard tlcard--activity">
                  <b>{w.label}</b>
                  {w.food.length > 0 && <ul class="tl__lines">{w.food.map((f) => <li key={f}>{nb(f)}</li>)}</ul>}
                  {w.id === 'recovery' && <a class="linkbtn" href="#/train/recovery">Train › Recovery</a>}
                </div>
              ) : (
                <details class="window tlcard" open={isOpen(w.id)} onToggle={(e) => onToggle(w.id, (e.currentTarget as HTMLDetailsElement).open)}>
                  <summary>
                    <span class="tl__head">
                      <b>{w.label}</b>
                      {allDone ? (
                        <span class="window__done">Completed<Icon d="M5 12l4 4 10-10" size={16} /></span>
                      ) : cnt.length > 0 ? (
                        <span class="window__count">{isNext ? 'next · ' : ''}{got} of {cnt.length}</span>
                      ) : null}
                    </span>
                    {w.food.map((f) => <span class="tl__food" key={f}>{nb(f)}</span>)}
                    {w.note && <span class="tl__note">{w.note}</span>}
                  </summary>
                  {isOpen(w.id) && (<>
                  {!readOnly && <MealNote w={w} type={type} settings={settings} />}
                  {readOnly && w.meal && <p class="small"><b>Your usual meal:</b> {w.meal}</p>}
                  {stack.length > 0 && (
                    <ul class="checklist">
                      {stack.map((e) => <EntryRow key={e.id} e={e} on={isTaken(e.id, w.id)} toggle={() => toggle(e.id, w.id)} readOnly={readOnly} />)}
                    </ul>
                  )}
                  {extra.length > 0 && (
                    <details class="dashgroup" open={stack.length === 0}>
                      <summary>From your dashboard · {extra.length}</summary>
                      <ul class="checklist">
                        {extra.map((e) => <EntryRow key={e.id} e={e} on={isTaken(e.id, w.id)} toggle={() => toggle(e.id, w.id)} readOnly={readOnly} />)}
                      </ul>
                    </details>
                  )}
                  </>)}
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function PlanNotes({ plan }: { plan: DayPlan }) {
  return (
    <>
      {plan.skipped.length > 0 && (
        <div class="notbox" data-testid="not-today">
          <b class="eyebrow">Not Today</b>
          {plan.skipped.map((s) => (
            <div key={s.id} class="notbox__row">
              <b>{s.name}</b>
              <span class="small">{nb(s.why)}</span>
            </div>
          ))}
        </div>
      )}
      {plan.moved.length > 0 && (
        <div class="movedbox">
          {plan.moved.map((m) => <p key={m}>{nb(m)}</p>)}
        </div>
      )}
    </>
  );
}

function ChangeDay({ date, type, from, firstServe, train }: { date: string; type: DayType; from: PlanFor['from']; firstServe: string; train: TrainSettings }) {
  const [open, setOpen] = useState(false);
  const changed = train.dayFor?.date === date || !!matchOn(date, train.matches);
  return (
    <div class="changeday">
      <button type="button" class="btn btn--small btn--soft" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="change-day">
        Change day type
      </button>
      {open && (
        <div class="changeday__panel">
          <div class="choice choice--3" role="group" aria-label="Today’s day type">
            {(['training', 'match', 'rest'] as DayType[]).map((t) => (
              <button key={t} type="button" aria-pressed={type === t && from !== 'none'} onClick={() => void setDayType(date, t)} data-testid={`day-${t}`}>{TYPE_NAME[t]}</button>
            ))}
          </div>
          {type === 'match' && from !== 'none' && (
            <label class="changeday__serve">
              First serve
              <input type="time" value={firstServe} onChange={(e) => { const v = (e.currentTarget as HTMLInputElement).value; if (v) void upsertMatch({ ...(matchOn(date, train.matches) ?? { date }), date, firstServe: v }); }} data-testid="today-serve" />
            </label>
          )}
          {changed && <button type="button" class="linkbtn" onClick={() => void setDayType(date, null)} data-testid="day-usual">Use the usual week again</button>}
          <span class="small">For today only. Your usual week is in Train › Week; match days and first serves in Train › Match day, which shows this same match.</span>
        </div>
      )}
    </div>
  );
}

/**
 * On a match day, the sport the plan is for (1.10.0-alpha.21): from the usual week's sport for that day, else the
 * first of your sports with matches or races. Plans exist for beach and indoor volleyball; any other sport gets this
 * general plan, labelled.
 */
function SportLine({ date, type }: { date: string; type: DayType }) {
  if (type !== 'match') return null;
  const sport = sportOn(setup.value, WEEKDAYS.indexOf(weekdayOf(date)));
  if (!sport) return null;
  if (PLANNED_SPORTS.includes(sport)) return <p class="small notice-line" data-testid="plan-sport">{sportName(sport)}</p>;
  // Running and cycling are raced (1.10.0-alpha.25): the same general plan, said for a race.
  if (RACE_SPORTS.includes(sport))
    return <p class="small notice-line" data-testid="plan-sport">General plan · {sportName(sport)} race. Its timing was written for volleyball matches; a race-day plan of its own is not written yet.</p>;
  return (
    <p class="small notice-line" data-testid="plan-sport">General court-and-field plan · {sportName(sport)}. Its timing was written for volleyball matches; a {sportName(sport).toLowerCase()} plan of its own is not written yet.</p>
  );
}

/** Today: the plan for today's day type (replaces the fixed dose windows). */
export function DayPlanCard() {
  const date = localDay();
  const { plan, type, from, firstServe, ready, settings, train } = usePlanFor(date);
  if (!ready || !plan || !train) return <section class="card dayplan dayplan--wait" aria-hidden="true" />;
  return (
    <section class="card dayplan" data-testid="day-plan" aria-labelledby="plan-h">
      <div class="card__head">
        <div class="dayplan__title">
          <b class="eyebrow eyebrow--gold">{TYPE_NAME[type]} Day Plan{from === 'date' ? ' · Changed for Today' : ''}</b>
          <h2 id="plan-h">{titleCase(plan.title)}</h2>
        </div>
        <a href="#/stack/timing" class="headlink" data-testid="plan-timing">Timing ›</a>
      </div>
      <div class="chips">{plan.chips.map((c) => <span class="chip" key={c}>{nb(c)}</span>)}</div>
      <SportLine date={date} type={type} />
      {from === 'none' && (
        <p class="small notice-line">No day type for today yet, so this is a rest-day plan. <a href="#/train/week">Set your usual week</a> or change today’s type.</p>
      )}
      <ChangeDay date={date} type={type} from={from} firstServe={firstServe} train={train} />
      <PlanTimeline plan={plan} date={date} type={type} settings={settings} />
      <PlanNotes plan={plan} />
      <p class="small dayplan__foot">
        {stackChoice.value.mode === 'full' ? 'Full stack' : 'Core stack'} · NSF gate {stackChoice.value.gate ? 'on' : 'off'}
        {plan.covered > 0 ? ` · ${plan.covered} dashboard items your stack already covers are not repeated` : ''}. Food targets are general guidance for athletes, from the sources in Stack › Timing: points to discuss with a dietitian or clinician.
      </p>
    </section>
  );
}

/** Train › Match day: the same plan for the match date, read-only. */
export function MatchPlan({ date, firstServe }: { date: string; firstServe: string }) {
  const { plan, settings, ready } = usePlanFor(date, { type: 'match', firstServe });
  if (!ready || !plan) return null;
  return (
    <section class="card dayplan" data-testid="match-plan" aria-labelledby="mplan-h">
      <div class="card__head">
        <div class="dayplan__title">
          <b class="eyebrow eyebrow--gold">Match Day Plan</b>
          <h2 id="mplan-h">{titleCase(plan.title)}</h2>
        </div>
        <a href="#/stack/timing" class="headlink">Timing ›</a>
      </div>
      <div class="chips">{plan.chips.map((c) => <span class="chip" key={c}>{nb(c)}</span>)}</div>
      <SportLine date={date} type="match" />
      <PlanTimeline plan={plan} date={date} type="match" settings={settings} readOnly />
      <PlanNotes plan={plan} />
      <p class="small">Doses, grades and timing from data pack {pack.value?.pack ?? ''}, for items in your active stack. On the day, Today shows this plan with ticks.</p>
    </section>
  );
}
