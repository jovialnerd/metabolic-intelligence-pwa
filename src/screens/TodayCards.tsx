import { calm } from '../app/prefs';
import { useTrainSettings } from './Train';
import { nextTimed } from '../today/dayplan';
import { usePlanFor } from './DayPlan';
import { addDays, dayType, matchDaysFrom, type DayType } from '../train/plan';
import { formatDay, usableDate } from '../markers/dates';
import { ageOn, profile } from '../markers/profile';
import { useEffect, useState } from 'preact/hooks';
import type { MarkerLog } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, shared } from '../data/settings';
import { TRAVEL_KEY, type TravelLog } from '../today/travel';
import { adviceFor, levelOf, noted, TALK_DONE_KEY, TALK_LEVELS, withJoints } from '../today/symptoms';
import { loadMorning, type MorningValues } from '../import/morning-store';
import { liveRows } from '../import/pipeline';
import { briefing, footOf, leadOf, noteOf, STATUS_WORD, tilesOf, type Briefing, type DayStatus } from '../today/status';
import { dayValues } from '../today/baseline';
import { MINUTES_METRIC, perceivedLoad, ratingOf, RPE_METRIC, weekLoads } from '../train/effort';
import { dailyLine, dayName, displayName, scaleWord } from '../today/greeting';
import { localDay } from '../ui/day';
import { setup } from '../setup/setup';
import { useEvening } from './evening-hook';
import { lazyPart } from '../app/lazy';
import { dayLine, loadMorningPrefs, morningEyebrow, morningPrefs } from '../today/morning';
import { sessionFor } from '../today/plan-store';
import { weekdayOf } from '../train/plan';

// Days on plan this week and the next thing on the day's clock (board 157), loaded with the first card.
const morningChunk = () => import('./MorningNext');
const WeekLine = lazyPart(() => morningChunk().then((m) => m.WeekLine), { quiet: true, snap: 'morning-week' });
const NextStep = lazyPart<{ after: boolean }>(() => morningChunk().then((m) => m.NextStep), { quiet: true, snap: 'morning-next' });



async function rowsFor(metric: string): Promise<MarkerLog[]> {
  return liveRows(await personalDb().markerLogs.where('metric').equals(metric).toArray()).filter((r) => usableDate(r.date));
}

export const ICON = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2',
  pulse: 'M3 12h4l3 8 4-16 3 8h4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  bed: 'M4 18h16M4 18V8M4 13h16v5M8 13v-2a2 2 0 0 1 2-2h6a4 4 0 0 1 4 4',
  sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  wave: 'M2 12c2.5-3.5 5-3.5 7.5 0s5 3.5 7.5 0 3.5-2.5 5-2.5',
  bandage: 'M8.5 20.5l-5-5a2.1 2.1 0 0 1 0-3l9-9a2.1 2.1 0 0 1 3 0l5 5a2.1 2.1 0 0 1 0 3l-9 9a2.1 2.1 0 0 1-3 0zM10 12h.01M12 10h.01M12 14h.01M14 12h.01',
  ball: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 3c-2 3-2 6 0 9s2 6 0 9M3.5 9c3-1 6 0 8.5 3s5.5 4 8.5 3',
  spark: 'M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4',
  bowl: 'M3 11h18a9 9 0 0 1-18 0zM8 7c0-1 1-2 1-3M12 7c0-1 1-2 1-3M16 7c0-1 1-2 1-3',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  shaker: 'M8 3h8M9 3v3l-2 3v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9l-2-3V3M7 13h10',
  plate: 'M3 12h18M5 12a7 7 0 0 0 14 0M12 5v2',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 21a8 8 0 0 1 16 0',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  compass: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  chart: 'M4 20h16M7 16v-4M12 16V8M17 16v-7',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  quote: 'M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6'
} as const;

export function Icon({ d, size = 18, class: cls }: { d: string; size?: number; class?: string }) {
  return (
    <svg class={cls} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path d={d} />
    </svg>
  );
}

export interface TodayData {
  /** This morning's briefing: the status, its signals and the words (src/today/status.ts, 1.10.0-alpha.37). */
  b: Briefing;
  m: MorningValues;
  /** Perceived Load this week and last week, from rated workouts (for the Load tile). */
  load?: { thisWeek: number; lastWeek: number };
  /** Last 7 days of energy, soreness and the day's hardest effort, oldest first (Your Numbers without a watch). */
  lines?: { energy: number[]; soreness: number[]; effort: number[] };
}

/** What the card shows before anything is read: no readings for today (exactly what a first visit has). */
function noData(day: string): TodayData {
  return { b: briefing({ day, hrv: [], pulse: [], sleep: [], checkin: [], efforts: [] }), m: { values: {}, exists: false } };
}

/**
 * Today's result is remembered on this device (localStorage, this app only) so the card can paint with the
 * first frame; the stored rows are read right after and always win.
 */
const SNAP_KEY = `mi-${import.meta.env.MODE}-today`;
const OPEN_KEY = `mi-${import.meta.env.MODE}-opened`;

function readSnapshot(day: string): TodayData {
  try {
    const s = JSON.parse(localStorage.getItem(SNAP_KEY) ?? 'null') as { day?: string; data?: TodayData } | null;
    // A snapshot from before 1.10.0-alpha.37 has no briefing: start from no data.
    if (s?.day === day && s.data?.b) return s.data;
  } catch {
    /* storage unavailable: start from no data */
  }
  return noData(day);
}

/**
 * Read once per app start: whether the app was already opened earlier today (for "Welcome back"), and whether it
 * was ever opened on this device before (the splash's first-visit words).
 */
const opened = (() => {
  try {
    const day = localDay();
    const prev = localStorage.getItem(OPEN_KEY);
    localStorage.setItem(OPEN_KEY, day);
    return { today: prev === day, ever: prev !== null };
  } catch {
    return { today: false, ever: true };
  }
})();
export const firstOpen = !opened.ever;

/** This morning's status as remembered on this device, for the opening splash (undefined before a check-in). */
export function snapshotStatus(): DayStatus | undefined {
  return readSnapshot(localDay()).b.status ?? undefined;
}


/** The last 7 days' values of a day map, oldest first (missing days left out). */
function last7(m: Map<string, number>, day: string): number[] {
  return [6, 5, 4, 3, 2, 1, 0].flatMap((k) => {
    const v = m.get(addDays(day, -k));
    return v === undefined ? [] : [v];
  });
}

/** This morning's briefing and check-in, for the greeting, the briefing card and Your Numbers. */
export function useTodayData(): TodayData {
  const day = localDay();
  const [d, setD] = useState<TodayData>(() => readSnapshot(day));
  useEffect(() => {
    const db = personalDb();
    const metrics = ['hrv_rmssd_night', 'hr_night', 'sleep_duration', 'energy', 'soreness', 'joints', 'stress', RPE_METRIC, MINUTES_METRIC];
    void Promise.all([Promise.all(metrics.map(rowsFor)), loadMorning(db, day), shared('sessions-live', () => db.sessions.toArray()), getSetting<TravelLog>(TRAVEL_KEY, {})]).then(([[hrv, hr, slept, energy, soreness, joints, stress, rpe, mins], morning, sessions, travel]) => {
      const logs = [...rpe!, ...mins!].filter((r) => r.source === 'self');
      const rated = liveRows(sessions).filter((x) => !x.removed).flatMap((x) => {
        const r = ratingOf(x, logs);
        return r ? [{ day: x.start.slice(0, 10), start: x.start, rpe: r.rpe, load: perceivedLoad(r) }] : [];
      });
      const workouts = liveRows(sessions).filter((x) => !x.removed && x.source !== 'self');
      const age = ageOn(profile.value, day);
      const b = briefing({ day, hrv: hrv!, pulse: hr!, sleep: slept!, checkin: [...energy!, ...soreness!, ...joints!, ...stress!], efforts: rated, sessions: workouts, travel: Object.values(travel), under18: age !== null && age >= 0 && age < 18, ...(morning.unwell !== undefined ? { unwell: morning.unwell } : {}), ...(morning.symptoms ? { symptoms: morning.symptoms } : {}) });
      const wk = weekLoads(rated, day);
      const mine = (rows: MarkerLog[]) => dayValues(rows.filter((r) => r.source === 'self'));
      const effortDays = new Map<string, number>();
      for (const r of rated) effortDays.set(r.day, Math.max(effortDays.get(r.day) ?? 0, r.rpe));
      const data: TodayData = { b, m: morning, load: { thisWeek: wk.thisWeek, lastWeek: wk.lastWeek }, lines: { energy: last7(mine(energy!), day), soreness: last7(mine(soreness!), day), effort: last7(effortDays, day) } };
      setD(data);
      try {
        localStorage.setItem(SNAP_KEY, JSON.stringify({ day, data }));
      } catch {
        /* not kept: the card still shows the stored rows */
      }
    });
  }, [dataVersion.value, day]);
  return d;
}

/** Today's day type from Train (null until a usual week is set). */
export function useDayType(): DayType | null {
  const train = useTrainSettings();
  return train.ready ? dayType(localDay(), train) : null;
}

/** Your photo or initial, with a gold ring. */
export function Avatar() {
  const { photo, name } = profile.value;
  const n = displayName(name);
  return (
    <span class="avatar" aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : n ? n.charAt(0).toUpperCase() : <Icon d={ICON.person} size={26} />}
    </span>
  );
}

/** Sport words the Primed day for the key session; everyday and longevity goals for "your harder session". */
export const sportGoal = () => {
  const p = setup.value?.picks[0];
  return !p || p === 'athlete' || p === 'coach';
};

const SHORT_DAY = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** The three statuses as a scale, the day's lit. */
function Scale({ b }: { b: Briefing }) {
  const i = b.status === 'recover' ? 0 : b.status === 'steady' ? 1 : b.status === 'primed' ? 2 : -1;
  return (
    <span class="brief__scale" aria-hidden="true">
      {[0, 1, 2].map((k) => <i key={k} class={k === i ? 'on' : undefined} />)}
      <span>3 statuses</span>
    </span>
  );
}

/**
 * The morning briefing (design board 103, 1.10.0-alpha.37): Primed, Steady or Recover from your 7-day trends and this
 * morning's check-in, its line in your own numbers, the four signals behind it, and why. It sits on top of My Focus
 * and opens the Briefing tab. Replaces the Ready / Caution / Easy day readiness card.
 */
export function BriefingCard({ data }: { data: TodayData }) {
  const { b, m } = data;
  const day = useDayType();
  const dayChip = dayName(day);
  const prefs = morningPrefs.value;
  const today = localDay();
  const { settings, firstServe, ready: planReady } = usePlanFor(today);
  useEffect(() => {
    void loadMorningPrefs();
  }, [dataVersion.value]);
  // After the match the morning's record no longer says "Game prep" (1.10.0-alpha.41).
  const after = useEvening()?.reason === 'session';
  const eyebrow = `Morning briefing · ${SHORT_DAY(b.day)}${day === 'match' ? (after ? ' · Match day' : ' · Game prep') : dayChip ? ` · ${dayChip}` : ''}`;
  if (b.pause) {
    return (
      <section class="card fcard card--alert" data-testid="briefing" aria-label="Morning briefing: paused">
        <span class="eyebrow">{eyebrow}</span>
        <h2 class="brief__w" data-testid="briefing-status">Paused</h2>
        <p class="brief__lead" data-testid="briefing-lead">{leadOf(b, true)}</p>
        <a class="btn btn--small btn--soft" href="#/today/talk" data-testid="briefing-talk">Talk to Someone ›</a>
      </section>
    );
  }
  const note = noteOf(b);
  // Before the check-in the card is the morning card (board 157): the check-in tile gives way to the button.
  const before = !b.checkedIn && !b.status;
  const tiles = tilesOf(b, data.load).filter((t) => !(before && t.key === 'checkin'));
  const session = day === 'training' && planReady ? sessionFor(settings, weekdayOf(today)) : undefined;
  const line = before && prefs.session ? dayLine(day, session, firstServe) : null;
  const cta = !b.checkedIn && (
    <a class="cta" href="#/today/checkin" data-testid="checkin-cta">
      {m.exists ? 'Finish this morning’s check-in' : 'Check in: about 45 seconds'}
      <Icon d={ICON.arrow} size={18} />
    </a>
  );
  const numbers = !prefs.numbers ? null : calm.value ? (
    <p class="small" data-testid="briefing-calm">Calm mode: the numbers behind this are on Why this status.</p>
  ) : (
    <>
      {before && <span class="eyebrow morning__k">{b.watch ? 'Last night' : 'Your recent numbers'}</span>}
      <div class={`brief__sig${before && tiles.length === 3 ? ' brief__sig--3' : ''}`} data-testid="briefing-signals">
        {tiles.map((t) => (
          <div key={t.key} class={t.on ? 'on' : undefined}>
            <span class="brief__k">{t.label}</span>
            <b>{t.value}{t.arrow && <i aria-hidden="true">{t.arrow}</i>}</b>
            <span class="small">{t.usual}</span>
          </div>
        ))}
      </div>
    </>
  );
  return (
    <section class={`card fcard brief brief--${b.status ?? 'none'}${before ? ' brief--morning' : ''}`} data-testid="briefing" aria-label={`Morning briefing: ${b.status ? STATUS_WORD[b.status] : 'no status yet'}`}>
      <span class="eyebrow" data-testid="briefing-eyebrow">{before ? `${morningEyebrow(new Date(), profile.value.name, prefs.name)}${day === 'match' ? ' · Game prep' : ''}` : eyebrow}</span>
      <div class="brief__st">
        <h2 class={`brief__w${line ? ' brief__w--day' : ''}`} data-testid="briefing-status">{b.status ? STATUS_WORD[b.status] : line ?? 'No Status Yet'}</h2>
        {!line && <Scale b={b} />}
      </div>
      <p class="brief__lead" data-testid="briefing-lead">{before ? 'Your status and today’s three come with the check-in: about 45 seconds.' : leadOf(b, sportGoal())}</p>
      {before && cta}
      {b.guardrail === 'unwell' && <p class="alertbox" data-testid="briefing-guardrail">Guardrail · feeling unwell: an easy day only today.</p>}
      {note && <p class="small" data-testid="briefing-note">{note}</p>}
      {numbers}
      {!before && cta}
      {prefs.week && <WeekLine />}
      {prefs.next && <NextStep after={!before} />}
      <PlanLine />
      <div class="brief__foot">
        <span data-testid="briefing-foot">{footOf(b)}</span>
        <span>
          {b.checkedIn && <a href="#/today/checkin" data-testid="start-checkin">Edit check-in</a>}
          {b.status && <a href="#/today/readiness" data-testid="briefing-why">Why this status ›</a>}
        </span>
      </div>
    </section>
  );
}
/** "How’s your body feeling?": the check-in’s soreness, joints and energy in words, with a way to update them. */
/** `focus` (My Focus): the scores only; the explanation stays on the Readiness and Body tabs. */
export function BodyCard({ data, focus }: { data: TodayData; focus?: boolean }) {
  const day = useDayType();
  const v = data.m.values;
  const keys = (['soreness', 'joints', 'energy', 'stress'] as const).filter((k) => k !== 'stress' || v.stress !== undefined);
  const any = keys.some((k) => v[k] !== undefined);
  return (
    <section class="card" aria-labelledby="body-h" data-testid="body">
      <h2 id="body-h">How’s Your Body Feeling{day === 'match' ? ' for Match Day' : ''}?</h2>
      {any ? (
        <div class={`body-scores${keys.length === 4 ? ' body-scores--4' : ''}`}>
          {keys.map((k) => (
            <div key={k} class="score">
              <b>{k === 'soreness' ? 'Soreness' : k === 'joints' ? 'Joints' : k === 'energy' ? 'Energy' : 'Stress'}: {v[k] !== undefined ? `${v[k]}/5` : '–'}</b>
              <span>{scaleWord(k, v[k])}</span>
            </div>
          ))}
        </div>
      ) : (
        <p class="small">{focus ? 'Not logged today' : 'Soreness, joints, energy and stress are part of the morning check-in.'}</p>
      )}
      {data.m.note && <p class="body-note">“{data.m.note}”</p>}
      <a class="btn btn--small btn--soft" href="#/today/checkin" data-testid="update-feeling">
        {any ? 'Update feeling' : 'Log how you feel'}
        <Icon d={ICON.arrow} size={16} />
      </a>
    </section>
  );
}

/**
 * Feeling unwell, from this morning's check-in (design boards 105 and 113, 1.10.0-alpha.36): what was noted and who
 * to talk to, with nothing about cause. A symptom that needs a person stays until "I’ve spoken to someone".
 */
export function UnwellCard({ m }: { m: MorningValues }) {
  const sy = withJoints(m.symptoms, m.values.joints);
  const level = levelOf(m.unwell, sy);
  const today = localDay();
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    void getSetting<string | null>(TALK_DONE_KEY, null).then(setDone);
  }, [dataVersion.value]);
  if (!level) return null;
  const talk = TALK_LEVELS.includes(level);
  if (talk && done === today) return null;
  const what = noted(sy, level);
  return (
    <section class={`card ${talk && level !== 'check' ? 'card--alert' : 'card--amber'}`} role={talk ? 'alert' : undefined} data-testid="unwell-card">
      <span class="eyebrow">{talk ? 'Talk to someone' : 'Feeling unwell'}</span>
      <h2>{what ? `You noted ${what} this morning.` : 'You noted feeling unwell this morning.'}</h2>
      <p class="small">{adviceFor(level)}</p>
      {talk && <a class="btn btn--small btn--soft" href="#/today/talk" data-testid="unwell-talk">Talk to Someone ›</a>}
    </section>
  );
}

const monday = (day: string): string => {
  const t = new Date(`${day}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
};

/** Whether the weekly health check is due: from Monday until it is answered that week; never for a coach alone. */
export function useWeeklyDue(): boolean {
  const [due, setDue] = useState(false);
  const today = localDay();
  useEffect(() => {
    let live = true;
    void personalDb().checkIns.where('source').equals('weekly').toArray().then((rs) => {
      if (live) setDue(!liveRows(rs).some((c) => c.date >= monday(today)));
    });
    return () => { live = false; };
  }, [dataVersion.value, today]);
  const st = setup.value;
  return due && !(st && st.picks.length > 0 && st.picks.every((g) => g === 'coach'));
}

/** The weekly health check (board 107, 1.10.0-alpha.36): from Monday until it is answered that week. */
export function WeeklyDueCard() {
  if (!useWeeklyDue()) return null;
  return (
    <a class="card fcard" href="#/today/weekly" data-testid="weekly-due">
      <span class="fcard__head">
        <span class="fcard__title"><Icon d={ICON.sun} size={20} class="icon--sun" />Weekly Health Check</span>
        <span class="fcard__more">About 1 minute</span>
      </span>
      <span class="small">Four questions about the past 7 days: any injury, illness or other problem, and how much it got in the way.</span>
    </a>
  );
}

/** A short encouragement that follows the day (and turns to recovery on an Easy day). */
export function DailyLine({ status }: { status: DayStatus | undefined }) {
  const day = useDayType();
  const idx = Math.floor(Date.parse(localDay()) / 86400000);
  return (
    <figure class="quote" data-testid="daily-line">
      <Icon d={ICON.quote} size={22} />
      <blockquote>{dailyLine(idx, day, status, profile.value.name)}</blockquote>
    </figure>
  );
}

/** Today's plan line: the day type, and on a match day the next timed step of the day plan. */
export function PlanLine() {
  const train = useTrainSettings();
  const today = localDay();
  const { plan, type, from, firstServe, ready: planReady } = usePlanFor(today);
  // Keep the box's place while the settings load, so the cards below do not jump.
  if (!train.ready || !planReady) return <div class="suggest suggest--wait" aria-hidden="true" />;
  const upcoming = matchDaysFrom(addDays(today, 1), train, 7)[0] ?? null;
  let line: string;
  let sub = '';
  if (from === 'none') line = 'Set your usual week in Train to see today’s plan';
  else if (type === 'match' && plan) {
    const now = new Date();
    const next = nextTimed(plan, now.getHours() * 60 + now.getMinutes());
    line = `Match day · first serve ${firstServe}`;
    const n = next?.entries.filter((e) => e.kind === 'stack').length ?? 0;
    sub = next ? `Next: ${next.time} ${next.label}${n ? ` · ${n} item${n > 1 ? 's' : ''}` : ''}` : 'Between matches: fluids, salt, carbs; protein after the last one';
  } else line = type === 'match' ? 'Match day' : type === 'training' ? 'Training day' : 'Rest day';
  if (upcoming) sub = `${sub ? `${sub} · ` : ''}Next match ${formatDay(upcoming.date)}, first serve ${upcoming.firstServe}`;
  return (
    <a class="suggest" href={type === 'match' ? '#/train/match' : '#/train/week'} data-testid="plan-line">
      <Icon d={ICON.ball} size={22} />
      <span class="suggest__text">
        <b>{line}</b>
        {sub && <span class="small">{sub.replace(/ (g|mg|µg|min)\b/g, '\u00a0$1')}</span>}
      </span>
      <span class="suggest__go" aria-hidden="true">›</span>
    </a>
  );
}
