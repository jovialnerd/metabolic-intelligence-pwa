import { useMemo, useState } from 'preact/hooks';
import { pack } from '../data/pack-state';
import { stackChoice } from '../data/settings';
import { activeStack, formatDose } from '../stack/active';
import { CYCLING, SPACING, type Rule } from '../stack/rules';
import { buildDayPlan, DAY_SLOTS, DEFAULT_SESSION, SLOT_LABEL, toMin, type DayOverrides, type SlotId } from '../today/dayplan';
import { FOOD_SOURCES } from '../today/food';
import { savePlan, sessionFor, usePlanSettings } from '../today/plan-store';
import { DEFAULT_SERVE, fromMin, matchDaysFrom, WEEKDAYS, type DayType } from '../train/plan';
import { formatDay } from '../markers/dates';
import { localDay } from '../ui/day';
import { TYPE_NAME, useDashPlans, usePlanFor } from './DayPlan';
import { hasLifestyle } from '../lifestyle/has';
import { useStackRows } from './Stack';
import { useTrainSettings } from './Train';

const STATUS_CLASS: Record<Rule['status'], string> = { v08: 'pill--ok', 'v08 adds': 'pill--info', dashboard: 'pill--grey', unsupported: 'pill--alert' };
const STATUS_LABEL: Record<Rule['status'], string> = { v08: 'data pack', 'v08 adds': 'data pack adds', dashboard: 'dashboard', unsupported: 'unsupported' };
const DAY_SHORT = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' } as const;
const TYPES: DayType[] = ['training', 'match', 'rest'];
/** Shorter names where a select is a third of a phone wide. */
const SHORT: Partial<Record<SlotId, string>> = { post: 'Recovery', prematch: 'Pre-match', warmup: 'Warm-up', play: 'Play' };
const slotName = (s: SlotId) => SHORT[s] ?? SLOT_LABEL[s];

function Switch({ on, label, onChange, testid }: { on: boolean; label: string; onChange: (v: boolean) => void; testid: string }) {
  return (
    <button type="button" class="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} data-testid={testid}>
      <span />
    </button>
  );
}

function YourDay() {
  const s = usePlanSettings();
  const train = useTrainSettings();
  const dash = useDashPlans();
  const { anchors } = usePlanFor(localDay());
  if (!s.ready || !train.ready) return null;
  const m = anchors.measured;
  const trainingDays = WEEKDAYS.filter((w) => train.week[w] === 'training');
  const nextMatch = matchDaysFrom(localDay(), train)[0];
  const fastH = ((toMin(s.fast.breakFast) - toMin(s.fast.lastMeal) + 1440) % 1440) / 60;
  const dashItems = Object.values(dash).flatMap((slots) => (slots ?? []).flatMap((x) => x.items));
  const dashKeys = new Set(dashItems.map((i) => i.key));
  const notV08 = new Set(dashItems.filter((i) => !i.ingredientId).map((i) => i.key));
  return (
    <>
      <section class="card" aria-labelledby="yourday-h" data-testid="your-day">
        <h2 id="yourday-h">Your Day</h2>
        <p class="small">The plan’s windows are timed from these.</p>
        <div class="rows">
          <label class="row row--plain">
            <span class="label">Wake</span>
            <input type="time" value={s.anchors.wake} onChange={(e) => void savePlan('anchors', { ...s.anchors, wake: (e.currentTarget as HTMLInputElement).value || s.anchors.wake })} data-testid="anchor-wake" />
          </label>
          <label class="row row--plain">
            <span class="label">Bedtime</span>
            <input type="time" value={s.anchors.bed} onChange={(e) => void savePlan('anchors', { ...s.anchors, bed: (e.currentTarget as HTMLInputElement).value || s.anchors.bed })} data-testid="anchor-bed" />
          </label>
          {hasLifestyle() && (m.bed || m.wake) && (
            <p class="small" data-testid="anchor-measured">
              Measured, the last 14 nights: {[m.bed ? `bedtime ${m.bed} (${m.bedNights} nights)` : null, m.wake ? `wake ${m.wake} (${m.wakeNights} nights)` : null].filter(Boolean).join(', ')}. The day’s times use these; the times here apply with fewer than 7 nights.
            </p>
          )}
          <a class="row link" href="#/train/week">
            <span class="label label--stack">
              <b class="ink">Training sessions</b>
              <span class="small">{trainingDays.length ? trainingDays.map((w) => `${DAY_SHORT[w]} ${sessionFor(s, w).time}`).join(' · ') : 'No training days in your usual week'}</span>
            </span>
            <span aria-hidden="true">›</span>
          </a>
          <a class="row link" href="#/train/match">
            <span class="label label--stack">
              <b class="ink">Match day</b>
              <span class="small">{nextMatch ? `${nextMatch.date === localDay() ? 'Today' : formatDay(nextMatch.date)}, first serve ${nextMatch.firstServe}` : 'No match day in the next two weeks'}</span>
            </span>
            <span aria-hidden="true">›</span>
          </a>
        </div>
      </section>

      <section class="card" aria-labelledby="fast-h">
        <div class="card__head">
          <h2 id="fast-h">Rest-Day Eating Window</h2>
          <Switch on={s.fast.on} label="Rest-day eating window" onChange={(on) => void savePlan('fast', { ...s.fast, on })} testid="fast-switch" />
        </div>
        <p class="small">Optional. On rest days, meals fall between these times (your dashboard’s 16–18 h fast). Off: the usual breakfast, lunch and dinner.</p>
        {s.fast.on && (
          <div class="rows">
            <label class="row row--plain">
              <span class="label">First meal</span>
              <input type="time" value={s.fast.breakFast} onChange={(e) => void savePlan('fast', { ...s.fast, breakFast: (e.currentTarget as HTMLInputElement).value || s.fast.breakFast })} data-testid="fast-from" />
            </label>
            <label class="row row--plain">
              <span class="label">Last meal</span>
              <input type="time" value={s.fast.lastMeal} onChange={(e) => void savePlan('fast', { ...s.fast, lastMeal: (e.currentTarget as HTMLInputElement).value || s.fast.lastMeal })} data-testid="fast-to" />
            </label>
            <p class="small">Fast between them: {Number(fastH.toFixed(1))} h. Skip it on a day you feel run down, and talk it over with a clinician if you take medicines that need food.</p>
          </div>
        )}
      </section>

      <section class="card" aria-labelledby="dash-h">
        <div class="card__head">
          <h2 id="dash-h">Dashboard Items</h2>
          <Switch on={s.dashboard} label="Show dashboard items in the plan" onChange={(on) => void savePlan('dashboard', on)} testid="dash-switch" />
        </div>
        {dashKeys.size ? (
          <p class="small">
            Your imported Metabolic Intelligence dashboard names {dashKeys.size} supplements across its day plans; {notV08.size} are not in data pack {pack.value?.pack}. The plan shows, in the dashboard’s own windows, the ones your stack does not already cover, each tagged with its grade in {pack.value?.pack} or “not in the pack”. Off hides them all.
          </p>
        ) : (
          <p class="small">
            No Metabolic Intelligence dashboard imported yet. <a href="#/markers/import/dashboard">Import it</a> to see its day-plan items beside your stack.
          </p>
        )}
      </section>

      <section class="card" aria-labelledby="src-h">
        <h2 id="src-h">Food Target Sources</h2>
        <p class="small">Protein 0.3–0.4 g/kg a meal and 1.4–2.0 g/kg a day; in play 30–60 g carbs an hour (up to 90 g past 2.5 h), 1–1.2 g/kg an hour to refuel when under 8 h separate two matches, fluids to thirst, sodium when sweat is heavy or salty or play runs past 2 h. General guidance for athletes, not a prescription.</p>
        <ul class="sources">
          {Object.values(FOOD_SOURCES).map((x) => (
            <li key={x.doi}>{x.cite} doi:{x.doi}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

function ByDayType() {
  const p = pack.value!;
  const s = usePlanSettings();
  const train = useTrainSettings();
  const rows = useStackRows();
  const day = localDay();
  const active = useMemo(() => activeStack(p, stackChoice.value, rows, day), [p, rows, day, stackChoice.value]);
  const firstTraining = WEEKDAYS.find((w) => train.week[w] === 'training');
  const session = firstTraining ? sessionFor(s, firstTraining) : DEFAULT_SESSION;
  const serve = matchDaysFrom(day, train)[0]?.firstServe ?? DEFAULT_SERVE;
  // The day's anchors as they apply (staging: measured, else Plan's; board 152), as on Plan › Day.
  const eff = usePlanFor(day).anchors;
  const anchors = useMemo(() => ({ wake: eff.wake, bed: eff.bed }), [eff.wake, eff.bed]);
  // Where each item goes without your choices, per day type.
  const defaults = useMemo(() => {
    const out = {} as Record<DayType, Record<string, SlotId | 'off'>>;
    for (const type of TYPES) out[type] = buildDayPlan({ type, anchors, session, firstServe: serve, fast: s.fast, active, pack: p, weightKg: null }).placed;
    return out;
  }, [anchors, s.fast, session.time, session.min, serve, active, p]);
  if (!s.ready || !train.ready) return null;
  const setChoice = (type: DayType, id: string, v: SlotId | 'off') => {
    const mine: DayOverrides = { ...(s.overrides[type] ?? {}) };
    if (defaults[type][id] === v) delete mine[id];
    else mine[id] = v;
    void savePlan('overrides', { ...s.overrides, [type]: mine });
  };
  const changed = TYPES.reduce((n, t) => n + Object.keys(s.overrides[t] ?? {}).length, 0);
  return (
    <section class="card" aria-labelledby="bytype-h" data-testid="by-day-type">
      <h2 id="bytype-h">Each Item by Day Type</h2>
      <p class="small">
        From each item’s v08 timing, with training at {session.time} for {session.min} min, a {serve} first serve and bedtime {anchors.bed}. Choose another window for one day type only; a split dose moves as a whole.
      </p>
      {changed > 0 && (
        <button type="button" class="linkbtn" onClick={() => void savePlan('overrides', {})} data-testid="overrides-reset">
          Back to v08 timing ({changed} change{changed > 1 ? 's' : ''})
        </button>
      )}
      <div class="bytype">
        {active.map((a) => {
          const id = a.ingredient.id;
          return (
            <div class="bytype__row" key={id}>
              <div class="bytype__name">
                <b>{a.ingredient.name.replace(/\s*\(.*\)$/, '')}</b> <span class="small">{formatDose(a.doseG)}</span>
                {a.ingredient.grade && <span class={`chip chip--${a.ingredient.grade}`}><b>{a.ingredient.grade}</b></span>}
              </div>
              {a.ingredient.timing && <span class="small">v08: {a.ingredient.timing}</span>}
              <div class="bytype__cells">
                {TYPES.map((t) => {
                  const mine = s.overrides[t]?.[id];
                  const value = mine ?? defaults[t][id] ?? 'off';
                  return (
                    <label key={t} class={`bytype__cell${mine ? ' is-changed' : ''}`}>
                      <span class="small">{TYPE_NAME[t]}</span>
                      <select value={value} onChange={(e) => setChoice(t, id, (e.currentTarget as HTMLSelectElement).value as SlotId | 'off')} data-testid={`when-${t}-${id}`}>
                        {DAY_SLOTS[t].map((slot) => <option key={slot} value={slot}>{slotName(slot)}</option>)}
                        {!DAY_SLOTS[t].includes(value as SlotId) && value !== 'off' && <option value={value}>{slotName(value as SlotId)}</option>}
                        <option value="off">Not today</option>
                      </select>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <p class="small">Your choices apply from now on; ticks already saved keep their day. Caffeine stays off within 8 h of bedtime ({fromMin(toMin(anchors.bed) - 480)}) whatever the window.</p>
    </section>
  );
}

function Rules() {
  const [view, setView] = useState<'spacing' | 'cycling'>('spacing');
  const list = view === 'spacing' ? SPACING : CYCLING;
  return (
    <>
      <div class="segmented" role="group" aria-label="Rule type">
        <button type="button" aria-pressed={view === 'spacing'} onClick={() => setView('spacing')}>
          Spacing · {SPACING.length}
        </button>
        <button type="button" aria-pressed={view === 'cycling'} onClick={() => setView('cycling')}>
          Cycling & claims · {CYCLING.length}
        </button>
      </div>
      <section class="card">
        <div class="rows">
          {list.map((r) => (
            <div class="row row--tall" key={r.title}>
              <span class="label">
                <b class="ink">{r.title}</b>
                <br />
                {r.note}
              </span>
              <span class={`pill ${STATUS_CLASS[r.status]}`}>{STATUS_LABEL[r.status]}</span>
            </div>
          ))}
        </div>
      </section>
      <p class="small">v08 = the workbook’s timing and interaction columns. Dashboard rules show but never block a dose.</p>
    </>
  );
}

/** Stack › Timing: your day's anchors, each item by day type, and the spacing and cycling rules. */
export function Timing() {
  const [view, setView] = useState<'day' | 'types' | 'rules'>('day');
  return (
    <>
      <div class="segmented segmented--3" role="group" aria-label="Timing sections">
        <button type="button" aria-pressed={view === 'day'} onClick={() => setView('day')} data-testid="timing-day">Your day</button>
        <button type="button" aria-pressed={view === 'types'} onClick={() => setView('types')} data-testid="timing-types">By day type</button>
        <button type="button" aria-pressed={view === 'rules'} onClick={() => setView('rules')} data-testid="timing-rules">Rules</button>
      </div>
      {view === 'day' && <YourDay />}
      {view === 'types' && <ByDayType />}
      {view === 'rules' && <Rules />}
    </>
  );
}
