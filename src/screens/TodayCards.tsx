import { useTrainSettings } from './Train';
import { addDays, dayType, matchPlan, nextStep, type DayType } from '../train/plan';
import { formatDay } from '../markers/dates';
import { useDietNutrients, useMarkerRows, useSessions } from '../markers/data';
import { profile } from '../markers/profile';
import { weekSummary } from '../today/week';
import { useEffect, useState } from 'preact/hooks';
import type { DoseTaken, MarkerLog } from '../data/db';
import { backupDue, BACKUP_KEY } from '../data/backup';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, stackChoice, touch } from '../data/settings';
import { formatMorning, loadMorning, type MorningValues } from '../import/morning-store';
import { liveRows } from '../import/pipeline';
import { activeStack, doseWindows, formatDose, limitFlags } from '../stack/active';
import { WINDOWS, type WindowId } from '../stack/windows';
import { readiness, STATUS_TEXT, type DayStatus, type Readiness } from '../today/readiness';
import { dailyLine, dayName, displayName, greeting, scaleWord, welcomeLine } from '../today/greeting';
import { localDay } from './CheckIn';
import { useStackRows } from './Stack';

function yesterday(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) - 1));
}

async function rowsFor(metric: string): Promise<MarkerLog[]> {
  return liveRows(await personalDb().markerLogs.where('metric').equals(metric).toArray());
}

function why(r: Readiness): string {
  if (!r.status) return r.missing.length ? `Needs ${r.missing.join(' and ')}.` : 'Check in to see today’s plan.';
  if (r.hrvOk && r.hrOk) return 'HRV and night heart rate are both in your own range.';
  if (!r.hrvOk && !r.hrOk) return 'HRV is under your band and night heart rate is over your baseline + 5.';
  return r.hrvOk ? 'HRV is in your band; night heart rate is over your baseline + 5.' : 'Night heart rate is in range; HRV is under your band.';
}

const HEAD: Record<DayStatus, string> = { green: 'Ready', amber: 'Go lighter', red: 'Easy day' };

/** Small line icons (stroke paths, 24 px grid); drawn, not emoji, so they follow the palette. */
const ICON = {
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
  r: Readiness;
  m: MorningValues;
  /** Nights logged toward the rule: HRV in the 7 nights before today (5 needed), heart rate in the 28 before (14 needed). */
  nights?: { hrv: number; hr: number };
}

/** What the hero shows before anything is read: no readings for today (exactly what a first visit has). */
function noData(day: string): TodayData {
  return { r: { date: day, missing: ['this morning’s HRV', 'this morning’s heart rate'], deload: false }, m: { values: {}, exists: false }, nights: { hrv: 0, hr: 0 } };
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
    if (s?.day === day && s.data) return s.data;
  } catch {
    /* storage unavailable: start from no data */
  }
  return noData(day);
}

/** True when the app was already opened earlier today (for "Welcome back"). Read once per app start. */
const returningToday = (() => {
  try {
    const day = localDay();
    const seen = localStorage.getItem(OPEN_KEY) === day;
    localStorage.setItem(OPEN_KEY, day);
    return seen;
  } catch {
    return false;
  }
})();

function nightsBefore(rows: MarkerLog[], day: string, n: number): number {
  const from = addDays(day, -n);
  return new Set(rows.map((r) => r.date.slice(0, 10)).filter((d) => d >= from && d < day)).size;
}

/** This morning's readiness and check-in, for the greeting and the hero card. */
export function useTodayData(): TodayData {
  const day = localDay();
  const [d, setD] = useState<TodayData>(() => readSnapshot(day));
  useEffect(() => {
    void Promise.all([rowsFor('hrv_rmssd_night'), rowsFor('hr_night'), loadMorning(personalDb(), day)]).then(([hrv, hr, morning]) => {
      const data: TodayData = { r: readiness(hrv, hr, day, yesterday(day)), m: morning, nights: { hrv: nightsBefore(hrv, day, 7), hr: nightsBefore(hr, day, 28) } };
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
function useDayType(): DayType | null {
  const { week, match, ready } = useTrainSettings();
  return ready ? dayType(localDay(), week, match) : null;
}

/** Your photo or initial, with a gold ring. */
function Avatar() {
  const { photo, name } = profile.value;
  const n = displayName(name);
  return (
    <span class="avatar" aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : n ? n.charAt(0).toUpperCase() : <Icon d={ICON.person} size={26} />}
    </span>
  );
}

/** Greeting: your photo or initial, "Welcome back, Vali!" and one honest, welcoming line. */
export function Greeting({ status }: { status: DayStatus | undefined }) {
  const day = useDayType();
  return (
    <div class="greet" data-testid="greeting">
      <Avatar />
      <div>
        <h1>{greeting(new Date().getHours(), profile.value.name, returningToday)}</h1>
        <p>{welcomeLine(status, day)}</p>
      </div>
    </div>
  );
}

let labelFor: [string, string] | null = null;
/** "Wed, Dec 9" in the phone's language, formatted once a day (Intl formatting is slow on a phone). */
function dayLabel(day: string): string {
  if (labelFor?.[0] !== day) labelFor = [day, new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })];
  return labelFor[1];
}

/** "Wed, Dec 9 · Match day" in a gold pill, with a trophy on match days. */
export function DayPill() {
  const t = useDayType();
  const name = dayName(t);
  return (
    <span class="datepill">
      <Icon d={t === 'match' ? ICON.trophy : t === 'rest' ? ICON.moon : ICON.sun} size={16} />
      {dayLabel(localDay())}{name ? ` · ${name}` : ''}
    </span>
  );
}

/** A 270° gauge: the readiness rule (2 of 2 in range) once there is a verdict, the baseline being built before that. */
function Gauge({ fraction, children, label }: { fraction: number; children: preact.ComponentChildren; label: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const arcLen = 0.75 * c;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <div class="gauge">
      <svg role="img" aria-label={label} width="136" height="136" viewBox="0 0 136 136">
        <defs>
          <linearGradient id="gauge-grad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stop-color="#ffc56b" />
            <stop offset="1" stop-color="#ff7a52" />
          </linearGradient>
        </defs>
        <circle cx="68" cy="68" r={r} fill="none" style={{ stroke: 'var(--track)' }} stroke-width="12" stroke-linecap="round" stroke-dasharray={`${arcLen} ${c}`} transform="rotate(135 68 68)" />
        {f > 0 && <circle cx="68" cy="68" r={r} fill="none" stroke="url(#gauge-grad)" stroke-width="12" stroke-linecap="round" stroke-dasharray={`${arcLen * f} ${c}`} transform="rotate(135 68 68)" />}
      </svg>
      <div class="gauge__label" aria-hidden="true">{children}</div>
    </div>
  );
}

/** Readiness hero (v0.8): gauge, verdict or what unlocks it, a check-in button until today is logged, and today's plan. */
export function ReadinessCard({ data }: { data: TodayData }) {
  const [open, setOpen] = useState(false);
  const day = useDayType();
  const { r, m } = data;
  const nights = data.nights ?? { hrv: 0, hr: 0 };
  const st = r.status ? STATUS_TEXT[r.status] : null;
  const inRange = Number(!!r.hrvOk) + Number(!!r.hrOk);
  const building = Math.min(nights.hrv, 5) / 5 / 2 + Math.min(nights.hr, 14) / 14 / 2;
  const band = r.hrvBand ? `${Math.round(r.hrvBand[0])}–${Math.round(r.hrvBand[1])} ms` : 'once 5 nights are logged';
  const base = r.hrBase !== undefined ? `${Math.round(r.hrBase)} bpm` : 'once 14 nights are logged';
  const needsBaseline = !st && m.exists;
  const dayChip = dayName(day);
  return (
    <section class="card hero" data-testid="readiness" aria-label="Today’s readiness">
      <p class="eyebrow">Today’s readiness{day === 'match' ? ' · Game prep' : dayChip ? ` · ${dayChip}` : ''}</p>
      <div class="hero__top">
        <Gauge fraction={st ? inRange / 2 : building} label={st ? `${inRange} of 2 readiness signals in your range` : 'No readiness verdict yet'}>
          {st ? (
            <>
              <b>{inRange}/2</b>
              <span>in range</span>
            </>
          ) : (
            <>
              <Icon d={ICON.compass} size={30} class="icon--sun" />
              <span>{m.exists ? 'Building' : 'Ready to log'}</span>
            </>
          )}
          {dayChip && <em class="gauge__chip">{dayChip}</em>}
        </Gauge>
        <div class="hero__verdict">
          {st ? <span class={`pill pill--${r.status === 'green' ? 'ink-accent' : r.status === 'amber' ? 'warn' : 'alert'}`}>{st.tag}</span> : <span class="pill pill--grey">NO VERDICT</span>}
          <h2 class={r.status ? '' : 'hero__title--long'}>{r.status ? HEAD[r.status] : day === 'match' ? 'Unlock your match day plan' : 'Unlock today’s plan'}</h2>
          <p class="hero__plan">{st ? st.plan : needsBaseline ? 'Your verdict starts once your baseline is built.' : 'Log this morning’s numbers to get today’s readiness verdict.'}</p>
        </div>
      </div>
      {st && <p class="hero__why">{why(r)}</p>}
      {!m.exists && (
        <a class="cta" href="#/today/checkin" data-testid="checkin-cta">
          Log this morning’s numbers
          <Icon d={ICON.arrow} size={18} />
        </a>
      )}
      {!st && (
        <p class="baseline" data-testid="baseline">
          <Icon d={ICON.chart} size={18} />
          <span>
            Building your baseline: HRV {Math.min(nights.hrv, 5)} of 5 nights · heart rate {Math.min(nights.hr, 14)} of 14 nights.
            {nights.hrv >= 5 && nights.hr >= 14 ? ' Ready for a verdict once today is logged.' : ' Keep logging each morning.'}
          </span>
        </p>
      )}
      {r.deload && <p class="card card--amber">Two red mornings in a row: consider a deload week.</p>}
      <PlanLine />
      <div class="hero__foot">
        <button type="button" class="linkbtn hero__why" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="readiness-why">
          <Icon d={ICON.spark} size={16} class="icon--sun" />
          How this is worked out
          <Icon d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} size={16} />
        </button>
        {m.exists && (
          <a href="#/today/checkin" data-testid="start-checkin">
            Edit check-in
          </a>
        )}
      </div>
      {open && (
        <p class="small" data-testid="readiness-rule">
          Ready when this morning’s HRV is at or above the low edge of your 7-night band ({band}) and night heart rate is no more than 5 bpm over your 28-night median ({base}). One of the two: Caution. Neither: Easy day. Sleep is shown, not scored. A training guide from the app’s own rule, not medical advice.
        </p>
      )}
    </section>
  );
}

/** The three numbers under the hero, each with a coloured icon and a plain-word tag. */
export function ReadinessTiles({ data }: { data: TodayData }) {
  const { r, m } = data;
  const nights = data.nights ?? { hrv: 0, hr: 0 };
  const sleep = m.values.sleep_score;
  const hours = m.values.sleep_duration;
  const tag = (ok: boolean | undefined) => (ok === undefined ? 'tag' : ok ? 'tag tag--ok' : 'tag tag--warn');
  return (
    <div class="tiles" data-testid="tiles">
      <div class="tile">
        <span class="tile__label"><Icon d={ICON.pulse} size={18} class="tone-pulse" />HRV</span>
        <span class="tile__value">{r.hrv !== undefined ? `${Math.round(r.hrv)}` : '–'} <small>ms</small></span>
        <span class={tag(r.hrvOk)}>{r.hrvOk === undefined ? `Building your band · ${Math.min(nights.hrv, 5)} of 5 nights` : r.hrvOk ? 'In your band' : 'Under your band'}</span>
      </div>
      <div class="tile">
        <span class="tile__label"><Icon d={ICON.moon} size={18} class="tone-moon" />Night HR</span>
        <span class="tile__value">{r.hr !== undefined ? `${Math.round(r.hr)}` : '–'} <small>bpm</small></span>
        <span class={tag(r.hrOk)}>{r.hrOk === undefined ? `Building your baseline · ${Math.min(nights.hr, 14)} of 14 nights` : r.hrOk ? `Under ${Math.round(r.hrBase! + 5)}` : `Over ${Math.round(r.hrBase! + 5)}`}</span>
      </div>
      <div class="tile">
        <span class="tile__label"><Icon d={ICON.bed} size={18} class="tone-sleep" />Sleep</span>
        <span class="tile__value">{hours !== undefined ? formatMorning('sleep_duration', hours) : '–'}</span>
        <span class="tag">{sleep !== undefined ? `Watch score ${Math.round(sleep)}` : hours !== undefined ? 'Logged · not scored' : 'Not logged'}</span>
      </div>
    </div>
  );
}

/** "How’s your body feeling?": the check-in’s soreness, joints and energy in words, with a way to update them. */
export function BodyCard({ data }: { data: TodayData }) {
  const day = useDayType();
  const v = data.m.values;
  const any = (['soreness', 'joints', 'energy'] as const).some((k) => v[k] !== undefined);
  return (
    <section class="card" aria-labelledby="body-h" data-testid="body">
      <h2 id="body-h">How’s your body feeling{day === 'match' ? ' for match day' : ''}?</h2>
      {any ? (
        <div class="body-scores">
          {(['soreness', 'joints', 'energy'] as const).map((k) => (
            <div key={k} class="score">
              <b>{k === 'soreness' ? 'Soreness' : k === 'joints' ? 'Joints' : 'Energy'}: {v[k] !== undefined ? `${v[k]}/5` : '–'}</b>
              <span>{scaleWord(k, v[k])}</span>
            </div>
          ))}
        </div>
      ) : (
        <p class="small">Soreness, joints and energy are part of the morning check-in.</p>
      )}
      {data.m.note && <p class="body-note">“{data.m.note}”</p>}
      <a class="btn btn--small btn--soft" href="#/today/checkin" data-testid="update-feeling">
        {any ? 'Update feeling' : 'Log how you feel'}
        <Icon d={ICON.arrow} size={16} />
      </a>
    </section>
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

function Progress({ label, done, of }: { label: string; done: number; of: number }) {
  const n = Math.max(of, 1);
  const dots = n <= 10 ? Array.from({ length: n }, (_, i) => i) : [];
  const pct = (i: number) => (n === 1 ? 100 : (i / (n - 1)) * 100);
  return (
    <div class="momentum">
      <div class="momentum__head"><span>{label}</span><b>{done} of {of}</b></div>
      <div class="track" role="img" aria-label={`${label}: ${done} of ${of}`}>
        <span class="track__fill" style={{ width: `${dots.length ? pct(Math.max(Math.min(done, n) - 1, 0)) : (100 * Math.min(done, n)) / n}%` }} />
        {dots.map((i) => <span key={i} class={`track__dot${i < done - 1 || (done >= n && i < n) ? ' is-done' : i === done - 1 ? ' is-last' : ''}`} style={{ left: `${pct(i)}%` }} />)}
      </div>
    </div>
  );
}

/** "This week’s momentum": counts against your own targets, and one win only when the data shows one. */
export function WeekCard() {
  const { recovery, ready } = useTrainSettings();
  const rows = useMarkerRows();
  const sessions = useSessions();
  if (!ready || !rows) return null;
  const w = weekSummary(localDay(), liveRows(rows), liveRows(sessions), recovery);
  return (
    <section class="card" aria-labelledby="week-h" data-testid="this-week">
      <div class="card__head">
        <h2 id="week-h">This week’s momentum</h2>
        <a href="#/insights" class="headlink" data-testid="review-link">Weekly review ›</a>
      </div>
      {w.recovery.target ? (
        <Progress label="Recovery sessions" done={w.recovery.done} of={w.recovery.target} />
      ) : (
        <div class="momentum__head"><span>Recovery sessions</span><a href="#/train/recovery">Set a target</a></div>
      )}
      <Progress label="Mornings logged" done={w.mornings.done} of={7} />
      {w.win && (
        <div class="win" data-testid="win">
          <Icon d={ICON.trophy} size={26} />
          <div>
            <b>{w.win.title}</b>
            <span>{w.win.detail}{w.win.cheer ? ` ${w.win.cheer}` : ''}</span>
          </div>
        </div>
      )}
    </section>
  );
}

const WINDOW_ICON: Record<WindowId, [string, string]> = {
  breakfast: [ICON.sun, 'sun'],
  lunch: [ICON.bowl, 'accent'],
  pre: [ICON.bolt, 'sun'],
  post: [ICON.shaker, 'accent'],
  dinner: [ICON.plate, 'accent'],
  winddown: [ICON.moon, 'muted']
};

/** Dose windows with a checklist for today (mockup 1). */
export function DoseWindows() {
  const p = pack.value;
  const rows = useStackRows();
  const day = localDay();
  const [taken, setTaken] = useState<DoseTaken[]>([]);
  useEffect(() => {
    let live = true;
    void personalDb().doseLog.where('date').equals(day).toArray().then((r) => { if (live) setTaken(r); });
    return () => { live = false; };
  }, [dataVersion.value, day]);
  if (!p) return null;
  const choice = stackChoice.value;
  const plan = doseWindows(activeStack(p, choice, rows, day));
  const isTaken = (id: string, w: WindowId) => taken.some((t) => t.ingredientId === id && t.window === w && t.taken);
  const now = new Date().toTimeString().slice(0, 5);
  const next = WINDOWS.find((w) => (plan.get(w.id) ?? []).some((x) => !isTaken(x.item.ingredient.id, w.id)) && w.time >= now) ?? WINDOWS.find((w) => (plan.get(w.id) ?? []).some((x) => !isTaken(x.item.ingredient.id, w.id)));

  async function toggle(ingredientId: string, window: WindowId) {
    // Show the tick at once; the stored row follows (a re-render before the write lands must not undo the tick).
    const want = !isTaken(ingredientId, window);
    setTaken((t) => [...t.filter((x) => !(x.ingredientId === ingredientId && x.window === window)), { date: day, ingredientId, window, taken: want }]);
    const db = personalDb();
    const existing = await db.doseLog.where('[date+ingredientId+window]').equals([day, ingredientId, window]).first();
    if (existing?.id !== undefined) await db.doseLog.update(existing.id, { taken: want });
    else await db.doseLog.add({ date: day, ingredientId, window, taken: want });
    touch();
  }

  return (
    <section class="doses" data-testid="dose-windows" aria-labelledby="doses-h">
      <div class="card__head">
        <h2 id="doses-h">Dose windows</h2>
        <a href="#/stack" class="headlink">{choice.mode === 'full' ? 'Full stack' : 'Core stack'} · NSF gate {choice.gate ? 'on' : 'off'}</a>
      </div>
      {WINDOWS.map((w) => {
        const list = plan.get(w.id) ?? [];
        if (!list.length) return null;
        const done = list.filter((x) => isTaken(x.item.ingredient.id, w.id)).length;
        const [icon, tone] = WINDOW_ICON[w.id];
        return (
          <details key={w.id} class={`window${next?.id === w.id ? ' window--next' : ''}`} open={next?.id === w.id}>
            <summary>
              <span class="window__time">{w.time}</span>
              <Icon d={icon} class={`icon--${tone}`} />
              <span class="window__name">
                <b>{w.label}</b> · {next?.id === w.id ? 'next up' : `${list.length} item${list.length > 1 ? 's' : ''}`}
              </span>
              {done === list.length ? (
                <span class="window__done">Completed<Icon d="M5 12l4 4 10-10" size={16} /></span>
              ) : (
                <span class="window__count">{done} of {list.length}</span>
              )}
            </summary>
            <ul class="checklist">
              {list.map((x) => {
                const on = isTaken(x.item.ingredient.id, w.id);
                return (
                  <li key={x.item.ingredient.id}>
                    <label>
                      <input type="checkbox" checked={on} onChange={() => void toggle(x.item.ingredient.id, w.id)} />
                      <span>
                        <b>{x.item.ingredient.name.replace(/\s*\(.*\)$/, '')}</b> {formatDose(x.doseG)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </section>
  );
}

/** "1 limit flag" chip in the Today header, linking to the Stack builder. */
export function LimitChip() {
  const p = pack.value;
  const rows = useStackRows();
  const diet = useDietNutrients();
  if (!p) return null;
  const n = limitFlags(p, activeStack(p, stackChoice.value, rows, localDay()), diet).filter((f) => f.ratio > 1).length;
  if (!n) return null;
  return (
    <a class="chip chip--alert" href="#/stack" data-testid="limit-chip">
      {n} limit flag{n > 1 ? 's' : ''}
    </a>
  );
}

export function BackupReminder() {
  const [due, setDue] = useState(false);
  useEffect(() => {
    void Promise.all([getSetting<string | null>(BACKUP_KEY, null), personalDb().markerLogs.count(), personalDb().checkIns.count()]).then(([last, a, b]) => setDue(backupDue(last, a + b)));
  }, [dataVersion.value]);
  if (!due) return null;
  return (
    <a class="card notice" href="#/today/data" data-testid="backup-due">
      <Icon d={ICON.bulb} size={20} class="icon--sun" />
      <span><b>Backup reminder:</b> export your data file in Data & backup ›</span>
    </a>
  );
}

/** Today's plan line: the day type from Train, and on a match day the next timed step. */
export function PlanLine() {
  const { week, match, ready } = useTrainSettings();
  const stackRows = useStackRows();
  const p = pack.value;
  // Keep the box's place while Train's settings load, so the cards below do not jump.
  if (!ready) return <div class="suggest suggest--wait" aria-hidden="true" />;
  const today = localDay();
  const t = dayType(today, week, match);
  const upcoming = match && match.date > today && match.date <= addDays(today, 7) ? match : null;
  let line: string;
  let sub = '';
  if (!t) line = 'Set your usual week in Train to see today’s plan';
  else if (t === 'match' && match && p) {
    const steps = matchPlan(p, activeStack(p, stackChoice.value, stackRows, today), match.firstServe);
    const now = new Date();
    const next = nextStep(steps, now.getHours() * 60 + now.getMinutes());
    line = `Match day · first serve ${match.firstServe}`;
    sub = next ? `Next: ${next.time} ${next.title}` : 'Between matches: fluids, salt, carbs; protein after the last one';
  } else line = t === 'match' ? 'Match day' : t === 'training' ? 'Training day' : 'Rest day';
  if (upcoming) sub = `${sub ? `${sub} · ` : ''}Next match ${formatDay(upcoming.date)}, first serve ${upcoming.firstServe}`;
  return (
    <a class="suggest" href={t === 'match' ? '#/train/match' : '#/train'} data-testid="plan-line">
      <Icon d={ICON.ball} size={22} />
      <span class="suggest__text">
        <b>{line}</b>
        {sub && <span class="small">{sub.replace(/ (g|mg|µg|min)\b/g, '\u00a0$1')}</span>}
      </span>
      <span class="suggest__go" aria-hidden="true">›</span>
    </a>
  );
}
