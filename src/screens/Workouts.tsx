import { useEffect, useMemo, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import { useEffortLogs } from '../train/effort-logs';
import type { MarkerLog, WorkoutHrRow } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, setSetting, shared, touch } from '../data/settings';
import { formatDay } from '../markers/dates';
import { useSessionsHr } from '../markers/data';
import { clockText, curveStats, durationText, HRMAX_KEY, joinWorkouts, minutesOf, sportName, zoneSeconds, ZONES, type Workout } from '../train/workouts';
import { average90, complete, HR_SETTINGS_HREF, HRCURVE_KEY, HRREST_KEY, stepOf, type HrCurve, type HrSettings } from '../train/cardio';
import { editable, EFFORT_WORDS, isMatch, MATCH_METRIC, MINUTES_METRIC, perceivedLoad, ratingOf, RPE_METRIC, weekLoads, type Rating } from '../train/effort';
import { commitImport, planImport } from '../import/pipeline';
import type { Observation } from '../import/types';
import { localDay } from '../ui/day';
import { FocusHead } from './FocusCards';
import { Icon } from './TodayCards';
import { titleCase } from '../ui/title';
import './inputs.css';
import { HeadIcon } from '../ui/head-icons';

/**
 * Train › Workouts (a list by day), one workout's detail (its numbers, heart-rate curve and time in Polar's five
 * zones), and My Focus' Latest workout card, which carries data only.
 */

const BALL = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 3c-2 3-2 6 0 9s2 6 0 9M3.5 9c3-1 6 0 8.5 3s5.5 4 8.5 3';
const time = (iso: string) => iso.slice(11, 16);
const day = (iso: string) => formatDay(iso.slice(0, 10));

interface Data { workouts: Workout[]; hrMax: number | null; hrMaxSet: boolean; hr: HrSettings; typed: { max: number | null; rest: number | null; curve: HrCurve | null } }

/** Workouts with their curves and Cardio Load, and the heart-rate settings: typed, else Polar's, else the highest on record. */
function useWorkouts(): Data | null {
  const sh = useSessionsHr();
  const [curves, setCurves] = useState<WorkoutHrRow[] | null>(null);
  const [typed, setTyped] = useState<Data['typed'] | null>(null);
  useEffect(() => {
    void shared('workoutHr', () => personalDb().workoutHr.toArray()).then(setCurves);
    void Promise.all([getSetting<number | null>(HRMAX_KEY, null), getSetting<number | null>(HRREST_KEY, null), getSetting<HrCurve | null>(HRCURVE_KEY, null)]).then(([max, rest, curve]) => setTyped({ max, rest, curve }));
  }, [dataVersion.value]);
  return useMemo(() => {
    if (!curves || !typed || !sh) return null;
    return { workouts: joinWorkouts(sh.sessions, curves), hrMax: sh.hr.max ?? null, hrMaxSet: sh.hr.from.max === 'typed' || sh.hr.from.max === 'polar', hr: sh.hr, typed };
  }, [sh, curves, typed]);
}

/** "Cardio load 84", for a list row. */
const loadText = (w: Workout) => (w.s.load !== undefined ? ` · cardio load ${Math.round(w.s.load)}` : '');

const kcalText = (w: Workout) => (w.s.kcal !== undefined ? `${w.s.kcal.toLocaleString()} kcal${w.s.kcalKind === 'active' ? ' active' : ''}` : '');

/** My Focus: the latest workout, data only. */
export function FocusWorkout() {
  const d = useWorkouts();
  const logs = useEffortLogs();
  if (!d) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const w = d.workouts[0];
  if (!w) {
    return (
      <a class="card fcard" href="#/train/workouts" data-testid="focus-workout">
        <FocusHead icon={BALL} tone="tone-teal" title="Latest Workout" more="Workouts" />
        <span class="small">No workouts yet</span>
      </a>
    );
  }
  const st = w.hr ? curveStats(w.hr.bpm) : null;
  const min = minutesOf(w.s);
  // "Rate it" while the workout can still be rated and has no rating yet (board 106, 1.10.0-alpha.36).
  const rate = logs && editable(w.s) && !ratingOf(w.s, logs);
  return (
    <a class="card fcard fcard--split" href={`#/train/workout/${w.s.id}`} data-testid="focus-workout">
      <span class="fcard__top">
        <FocusHead icon={BALL} tone="tone-teal" title="Latest Workout" more={`${day(w.s.start)}, ${time(w.s.start)}`} />
        <span class="fcard__mid">{sportName(w.s.kind)}</span>
        {min !== undefined && <span class="fcard__big">{durationText(min)}</span>}
      </span>
      <span class="fcard__cells">
        <span class="fcard__cell">
          <span class="eyebrow">Heart rate</span>
          <b>{w.s.hrAvg ?? st?.avg ?? '–'}<small> bpm avg</small></b>
          <span class="small">{w.s.hrMax ?? st?.max ?? '–'} max{st ? ` · ${st.min} min` : ''}</span>
        </span>
        <span class="fcard__cell">
          <span class="eyebrow">Calories</span>
          <b>{w.s.kcal !== undefined ? w.s.kcal.toLocaleString() : '–'}<small> kcal</small></b>
          <span class="small">{w.s.kcalKind === 'active' ? 'active' : w.s.kcalKind === 'total' ? 'total' : ''}</span>
        </span>
      </span>
      {rate && <span class="small" data-testid="focus-workout-rate">How hard was it? <b>Rate it ›</b></span>}
    </a>
  );
}

const FROM: Record<string, string> = { typed: 'typed here', polar: 'from your workouts', highest: 'your highest on record' };

/**
 * The three settings Cardio Load needs, and the maximum the zones use. Typed values win; until then Polar's physical
 * settings from its export are used (1.10.0-alpha.35), and the maximum falls back to the highest on record.
 */
function HrSettingsCard({ d }: { d: Data }) {
  const [max, setMax] = useState(d.typed.max ? String(d.typed.max) : '');
  const [rest, setRest] = useState(d.typed.rest ? String(d.typed.rest) : '');
  const [curve, setCurve] = useState<HrCurve | null>(d.typed.curve);
  const [msg, setMsg] = useState('');
  const hr = d.hr;
  const save = async () => {
    const m = max.trim() ? Number(max) : null, r = rest.trim() ? Number(rest) : null;
    if (m !== null && (!Number.isInteger(m) || m < 120 || m > 230)) { setMsg('Maximum: enter a whole number from 120 to 230.'); return; }
    if (r !== null && (!Number.isInteger(r) || r < 30 || r > 110)) { setMsg('Resting: enter a whole number from 30 to 110.'); return; }
    const mm = m ?? hr.max ?? null;
    if (r !== null && mm !== null && r >= mm - 20) { setMsg('Resting heart rate must sit well below the maximum.'); return; }
    await setSetting(HRMAX_KEY, m);
    await setSetting(HRREST_KEY, r);
    await setSetting(HRCURVE_KEY, curve);
    touch();
    const zones = m ?? hr.max;
    setMsg(zones ? `Saved: zones use ${zones} bpm.` : 'Saved.');
  };
  const now = (v: number | string | undefined, from: string | undefined) => (v !== undefined && from ? `Now ${v}, ${FROM[from]}` : 'Not set');
  return (
    <section class="card fcard" id="hr-settings" tabIndex={-1} data-testid="hrmax">
      <span class="fcard__title"><HeadIcon f="setup" />Heart-Rate Settings</span>
      <span class="small">
        The zones use your maximum. Cardio Load also needs your resting heart rate and a weighting curve.
        {hr.polarDay ? ` Until you type them, the app uses the settings that came with your workouts (workout of ${formatDay(hr.polarDay)}).` : ''}
      </span>
      <label class="field">
        <span>Maximum heart rate, bpm</span>
        <input type="number" inputMode="numeric" min={120} max={230} value={max} placeholder={hr.max ? String(hr.max) : ''} onInput={(e) => setMax((e.currentTarget as HTMLInputElement).value)} data-testid="hrmax-input" />
        <span class="small" data-testid="hrmax-now">{now(hr.max, hr.from.max)}</span>
      </label>
      <label class="field">
        <span>Resting heart rate, bpm</span>
        <input type="number" inputMode="numeric" min={30} max={110} value={rest} placeholder={hr.rest ? String(hr.rest) : ''} onInput={(e) => setRest((e.currentTarget as HTMLInputElement).value)} data-testid="hrrest-input" />
        <span class="small" data-testid="hrrest-now">{now(hr.rest, hr.from.rest)}</span>
      </label>
      <div class="field">
        <span id="hrcurve-l">Weighting curve</span>
        <div class="choice choice--2" role="group" aria-labelledby="hrcurve-l">
          {(['a', 'b'] as const).map((c) => (
            <button key={c} type="button" aria-pressed={curve === c} onClick={() => setCurve(curve === c ? null : c)} data-testid={`hrcurve-${c}`}>Curve {c.toUpperCase()}</button>
          ))}
        </div>
        <span class="small">Banister’s formula has two curves: A was fitted on men, B on women. {now(hr.curve?.toUpperCase(), hr.from.curve)}.</span>
      </div>
      <button class="btn btn--primary btn--block" type="button" onClick={() => void save()} data-testid="hrmax-save">Save</button>
      {msg && <p class="small" role="status" data-testid="hrmax-msg">{msg}</p>}
    </section>
  );
}

/** Train › Workouts: newest first, by day, each opening its detail. */
export function WorkoutsTab() {
  const d = useWorkouts();
  const [all, setAll] = useState(false);
  // #/train/workouts/settings opens at the Heart-Rate Settings card (1.10.0-alpha.41).
  const toSettings = subparam.value === 'settings';
  useEffect(() => {
    if (!d || !toSettings) return;
    const el = document.getElementById('hr-settings');
    el?.scrollIntoView({ block: 'start' });
    el?.focus({ preventScroll: true });
  }, [!!d, toSettings]);
  if (!d) return <div class="card fcard fcard--wait" aria-busy="true" />;
  const from = new Date(Date.parse(`${localDay()}T00:00:00Z`) - 60 * 86_400_000).toISOString().slice(0, 10);
  const shown = all ? d.workouts : d.workouts.filter((w) => w.s.start.slice(0, 10) >= from);
  const days = [...new Set(shown.map((w) => w.s.start.slice(0, 10)))];
  return (
    <>
      <section class="card fcard" data-testid="workouts">
        <span class="fcard__head"><span class="fcard__title"><HeadIcon f="move" />Workouts</span><span class="fcard__more">{d.workouts.length} in all</span></span>
        {d.workouts.some((w) => w.s.load !== undefined) && <a class="small" href="#/today/cardio" data-testid="workouts-buildup">Cardio Load Buildup: your load day by day ›</a>}
        {d.workouts.length === 0 && <span class="small">No workouts yet.</span>}
        {days.map((dt) => (
          <div key={dt}>
            <h2 class="eyebrow" style={{ margin: '12px 0 4px' }}>{formatDay(dt)}</h2>
            <ul class="skin-list">
              {shown.filter((w) => w.s.start.slice(0, 10) === dt).map((w) => {
                const min = minutesOf(w.s);
                return (
                  <li key={w.s.id}>
                    <a class="ifeed__row ifeed__row--plain" href={`#/train/workout/${w.s.id}`} style={{ flex: 1 }} data-testid="workout-row">
                      <span class="ifeed__text">
                        <b>{sportName(w.s.kind)}</b>
                        <span class="small">
                          {time(w.s.start)}{w.s.end ? `–${time(w.s.end)}` : ''}{min !== undefined ? ` · ${durationText(min)}` : ''}
                          {w.s.hrAvg !== undefined ? ` · ${w.s.hrAvg} bpm avg` : ''}{kcalText(w) ? ` · ${kcalText(w)}` : ''}{loadText(w)}
                        </span>
                      </span>
                      <span class="ifeed__chev" aria-hidden="true">›</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {!all && shown.length < d.workouts.length && (
          <button class="btn btn--block" type="button" onClick={() => setAll(true)} data-testid="workouts-older">Show {d.workouts.length - shown.length} older</button>
        )}
      </section>
      <HrSettingsCard d={d} />
    </>
  );
}

/** The heart-rate curve over Polar's zone bands, minutes along the bottom. */
function Curve({ hr, hrMax }: { hr: WorkoutHrRow; hrMax: number | null }) {
  const W = 320, H = 160, L = 30, B = 18;
  const st = curveStats(hr.bpm)!;
  const lo = Math.max(40, Math.min(st.min, hrMax ? hrMax * 0.5 : st.min) - 5), hi = Math.max(st.max, hrMax ?? st.max) + 3;
  const y = (v: number) => 4 + ((hi - v) / (hi - lo)) * (H - B - 8);
  const n = hr.bpm.length, x = (i: number) => L + (i * (W - L - 4)) / Math.max(1, n - 1);
  const mins = (n * hr.step) / 60;
  const tick = mins > 90 ? 30 : mins > 40 ? 15 : 10;
  // One polyline per stretch without gaps.
  const parts: string[] = [];
  let cur: string[] = [];
  hr.bpm.forEach((b, i) => {
    if (b > 0) cur.push(`${x(i).toFixed(1)},${y(b).toFixed(1)}`);
    else if (cur.length) { parts.push(cur.join(' ')); cur = []; }
  });
  if (cur.length) parts.push(cur.join(' '));
  return (
    <svg role="img" aria-label={`Heart rate over ${Math.round(mins)} minutes: lowest ${st.min}, average ${st.avg}, highest ${st.max} bpm`} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} data-testid="workout-curve">
      {hrMax && ZONES.map((z, i) => {
        const top = i === 4 ? hi : ZONES[i + 1]!.lo * hrMax, bot = z.lo * hrMax;
        if (top <= lo || bot >= hi) return null;
        const y1 = y(Math.min(top, hi)), y2 = y(Math.max(bot, lo));
        return <rect key={z.n} x={L} y={y1.toFixed(1)} width={W - L - 4} height={Math.max(0, y2 - y1).toFixed(1)} fill={z.color} fill-opacity="0.14" />;
      })}
      {[st.min, st.max].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 4} y1={y(v).toFixed(1)} y2={y(v).toFixed(1)} stroke="currentColor" stroke-opacity="0.2" stroke-dasharray="3 3" />
          <text x={L - 4} y={(y(v) + 4).toFixed(1)} text-anchor="end" font-size="10" fill="currentColor">{v}</text>
        </g>
      ))}
      {parts.map((p, i) => <polyline key={i} points={p} fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linejoin="round" />)}
      {Array.from({ length: Math.floor(mins / tick) + 1 }, (_, k) => k * tick).map((m) => (
        <text key={m} x={x((m * 60) / hr.step).toFixed(1)} y={H - 4} text-anchor={m === 0 ? 'start' : 'middle'} font-size="10" fill="currentColor">{m === 0 ? '0 min' : m}</text>
      ))}
    </svg>
  );
}

function Zones({ secs }: { secs: number[] }) {
  const total = secs.reduce((a, b) => a + b, 0) || 1;
  const most = Math.max(...secs, 1);
  return (
    <ul class="skin-list" data-testid="workout-zones">
      {[...ZONES].reverse().map((z) => {
        const s = secs[z.n - 1]!;
        return (
          <li key={z.n} style={{ display: 'block' }} data-testid={`zone-${z.n}`}>
            <span class="fcard__head"><b>Zone {z.n} · {z.name}</b><span class="small">{clockText(s)} · {Math.round((100 * s) / total)}%</span></span>
            <span aria-hidden="true" style={{ display: 'block', height: '10px', borderRadius: '5px', background: z.color, width: s ? `${Math.max(1, (100 * s) / most)}%` : '0' }} />
          </li>
        );
      })}
    </ul>
  );
}

/** Where a workout's Cardio Load came from, and Polar's step against the average session of the 90 days before it. */
function cardioNote(s: Workout['s'], d: Data): string {
  // no source words (1.10.0-alpha.67): only how it was worked out when the app did it
  const from = s.loadFrom === 'hr' ? 'from heart rate' : '';
  const avg = average90(d.workouts.map((w) => w.s), s.start);
  return avg ? [`${stepOf(s.load!, avg).toLowerCase()} for you`, from].filter(Boolean).join(' · ') : from;
}

/** The scale's ends and middle, under the eleven buttons. */
const EFFORT_ENDS: [number, string][] = [[0, 'Rest'], [3, 'Moderate'], [5, 'Hard'], [7, 'Very hard'], [10, 'Maximal']];

/**
 * How hard was it? (design board 106, 1.10.0-alpha.36): one tap on the 0–10 scale and the minutes give Perceived Load;
 * it can be changed for 24 hours after the workout. Below it, this week's Perceived Load against last week and the
 * 4-week average, from rated workouts only: context, never a forecast.
 */
function EffortCard({ s, rating, logs, sessions }: { s: Workout['s']; rating: Rating | null; logs: MarkerLog[]; sessions: Workout['s'][] }) {
  const open = editable(s);
  const [rpe, setRpe] = useState<number | null>(rating?.rpe ?? null);
  const dur = minutesOf(s);
  const [mins, setMins] = useState<string>(String(rating?.minutes ?? (dur !== undefined ? Math.round(dur) : '')));
  const [msg, setMsg] = useState('');
  const [match, setMatch] = useState<boolean>(() => isMatch(s, logs));
  const m = Number(mins.replace(',', '.'));
  const minutesOk = Number.isFinite(m) && m >= 1 && m <= 600;
  async function save() {
    if (rpe === null) return setMsg('Tap a number from 0 to 10.');
    if (!minutesOk) return setMsg('Type the minutes, 1 to 600.');
    const db = personalDb();
    const obs = (metric: string, value: number, unit: string): Observation => ({ metric, date: s.start, value, unit, originalValue: String(value), originalUnit: unit, source: 'self', tier: 'F' });
    const plan = await planImport(db, { source: 'effort', sourceLabel: 'Workout effort', fileName: `Effort for the workout of ${s.start.slice(0, 16)} (typed)`, rowsRead: 1, observations: [obs(RPE_METRIC, rpe, 'CR-10'), obs(MINUTES_METRIC, Math.round(m), 'min'), obs(MATCH_METRIC, match ? 1 : 0, 'yes/no')], sessions: [], checkIns: [], skipped: [], warnings: [] });
    if (plan.add.length + plan.held.length === 0) return setMsg('Already saved.');
    await commitImport(db, plan, new Set(plan.held.map((h) => h.key)), 'form');
    touch();
    setMsg(`Saved: perceived load ${rpe} × ${Math.round(m)} = ${rpe * Math.round(m)}.`);
  }
  const rated = sessions.flatMap((x) => { const r = ratingOf(x, logs); return r ? [{ start: x.start, load: perceivedLoad(r), match: isMatch(x, logs) }] : []; });
  const wk = rated.length ? weekLoads(rated, localDay()) : null;
  const top = wk ? Math.max(wk.thisWeek, wk.lastWeek, wk.avg4 ?? 0, 1) : 1;
  const change = wk && wk.lastWeek > 0 ? Math.round(((wk.thisWeek - wk.lastWeek) / wk.lastWeek) * 100) : null;
  return (
    <>
      <section class="card fcard" data-testid="effort">
        <span class="fcard__head">
          <span class="fcard__title"><HeadIcon f="move" />How Hard Was It?</span>
          <span class="fcard__more">{open ? '10 seconds' : 'Rated within 24 hours'}</span>
        </span>
        {rating?.from === 'polar' && <span class="small" data-testid="effort-polar">Rated with the workout: {rating.rpe}{EFFORT_WORDS[rating.rpe] ? `, ${EFFORT_WORDS[rating.rpe]!.toLowerCase()}` : ''}.{open ? ' A rating here replaces it.' : ''}</span>}
        {open ? (
          <>
            <div class="choice choice--11" role="group" aria-label="Effort, 0 to 10">
              {EFFORT_WORDS.map((word, k) => (
                <button key={k} type="button" aria-pressed={rpe === k} aria-label={`${k}${word ? `, ${word}` : ''}`} onClick={() => setRpe(k)} data-testid={`rpe-${k}`}>{k}</button>
              ))}
            </div>
            <div class="ends">{EFFORT_ENDS.map(([k, w]) => <span key={k}>{k} {w}</span>)}</div>
            <label class="field" style={{ marginTop: '10px' }}>
              <span>Minutes<em> from the workout · change if different</em></span>
              <input type="text" inputMode="numeric" value={mins} onInput={(e) => setMins((e.currentTarget as HTMLInputElement).value)} data-testid="effort-minutes" />
            </label>
            <label class="tick" style={{ marginTop: '6px' }}>
              <b>Match or competition</b>
              <span class="small">Kept apart in your week</span>
              <input type="checkbox" checked={match} onChange={(e) => setMatch((e.currentTarget as HTMLInputElement).checked)} data-testid="effort-match" />
            </label>
            <span class="small" data-testid="effort-load">{rpe !== null && minutesOk ? <>Perceived load <b>{rpe} × {Math.round(m)} = {rpe * Math.round(m)}</b>. You can change this for 24 hours.</> : 'Perceived load is your effort times the minutes.'}</span>
            <button type="button" class="btn btn--primary btn--small" style={{ alignSelf: 'flex-start' }} onClick={() => void save()} data-testid="effort-save">Save</button>
            {msg && <span class="small" role="status" data-testid="effort-msg">{msg}</span>}
          </>
        ) : (
          <span class="small" data-testid="effort-closed">{rating ? <>Effort <b>{rating.rpe}</b>{EFFORT_WORDS[rating.rpe] ? ` (${EFFORT_WORDS[rating.rpe]!.toLowerCase()})` : ''} for {rating.minutes} min: perceived load <b>{perceivedLoad(rating)}</b>.</> : 'Not rated. A rating counts only within 24 hours of the workout, while it is fresh.'}</span>
        )}
      </section>
      {wk && (
        <section class="card fcard" data-testid="effort-week">
          <span class="fcard__head"><span class="fcard__title"><HeadIcon f="move" />This Week’s Load</span><span class="fcard__more">effort × minutes</span></span>
          <div class="loadbars">
            {([['This week', wk.thisWeek, false], ['Last week', wk.lastWeek, false], ...(wk.avg4 !== null ? [['4-week average', wk.avg4, true]] : [])] as [string, number, boolean][]).map(([l, v, muted]) => (
              <div class={`loadbar${muted ? ' loadbar--muted' : ''}`} key={l}><span>{l}</span><span><i style={{ width: `${((v / top) * 100).toFixed(1)}%` }} /></span><b>{v.toLocaleString()}</b></div>
            ))}
          </div>
          <span class="small" data-testid="effort-week-text">
            {change === null ? 'From rated workouts only.' : `This week is ${Math.abs(change)}% ${change >= 0 ? 'above' : 'below'} last week, from rated workouts only.`}
            {wk.matches > 0 ? ` Of this week’s, ${wk.matches.toLocaleString()} from matches or competitions.` : ''}
            {wk.monotony !== null ? ` Days alike (monotony) ${wk.monotony}: context, not a forecast.` : ''}
          </span>
        </section>
      )}
    </>
  );
}

/** Train › Workouts › one workout. */
export function WorkoutDetail() {
  const d = useWorkouts();
  const logs = useEffortLogs();
  const id = Number(subparam.value);
  if (!d || !logs) return <div class="card fcard fcard--wait" aria-busy="true" />;
  const w = d.workouts.find((x) => x.s.id === id);
  const back = <header class="subhead"><a class="iconbtn" href="#/train/workouts" aria-label="Back to Workouts"><Icon d="M15 5l-7 7 7 7" size={22} /></a></header>;
  if (!w) return <>{back}<p class="card small">This workout is not stored.</p></>;
  const s = w.s, st = w.hr ? curveStats(w.hr.bpm) : null, min = minutesOf(s);
  const rating = ratingOf(s, logs);
  const cells: [string, string, string][] = [
    ['Duration', min !== undefined ? durationText(min) : '–', s.end ? `${time(s.start)}–${time(s.end)}` : time(s.start)],
    ['Heart rate', `${s.hrAvg ?? st?.avg ?? '–'} bpm`, 'average'],
    ['Lowest', st ? `${st.min} bpm` : '–', st ? 'from the curve' : 'no curve'],
    ['Highest', `${s.hrMax ?? st?.max ?? '–'} bpm`, 'maximum'],
    ['Calories', s.kcal !== undefined ? `${s.kcal.toLocaleString()} kcal` : '–', s.kcalKind === 'active' ? 'active' : s.kcalKind === 'total' ? 'total' : ''],
    ...(s.load !== undefined ? [['Cardio load', String(Math.round(s.load)), cardioNote(s, d)] as [string, string, string]] : w.hr && !complete(d.hr) ? [['Cardio load', '–', 'needs the settings on Workouts'] as [string, string, string]] : []),
    ...(s.muscleLoad !== undefined ? [['Muscle load', `${s.muscleLoad.toLocaleString()} kJ`, 'from power'] as [string, string, string]] : []),
    ...(s.distanceM !== undefined ? [['Distance', `${(s.distanceM / 1000).toFixed(2)} km`, ''] as [string, string, string]] : []),
    ...(rating ? [['Perceived load', String(perceivedLoad(rating)), `effort ${rating.rpe} × ${rating.minutes} min`] as [string, string, string]] : [])
  ];
  return (
    <>
      {back}
      <section data-testid="workout-detail">
        <h2 class="picktitle" style={{ marginTop: 0 }}>{titleCase(sportName(s.kind))}</h2>
        <p class="small">{day(s.start)}{s.device ? ` · ${s.device}` : ''}</p>
        <section class="card fcard">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {cells.map(([k, v, note], i) => (
              // a divider only between the two cells of a row
              <span class="fcard__cell" key={k} data-testid={`wcell-${k.toLowerCase().replace(/ /g, '-')}`} style={i % 2 ? undefined : { borderLeft: 'none' }}>
                <span class="eyebrow">{k}</span>
                <b>{v}</b>
                {note && <span class="small">{note}</span>}
              </span>
            ))}
          </div>
          {s.load === undefined && w.hr && !complete(d.hr) && (
            <a class="btn btn--small btn--soft" href={HR_SETTINGS_HREF} data-testid="workout-hr-settings">Set Heart-Rate Settings ›</a>
          )}
        </section>
        <EffortCard s={s} rating={rating} logs={logs} sessions={d.workouts.map((x) => x.s)} />
        <section class="card fcard">
          <span class="fcard__title"><HeadIcon f="heart" />Heart Rate</span>
          {w.hr && st ? <Curve hr={w.hr} hrMax={d.hrMax} /> : (
            <span class="small" data-testid="workout-no-curve">{w.s.externalId?.startsWith('hc:') ? 'No heart-rate curve for this workout yet. The next full Health Connect sync fills it in while Health Connect still holds the workout.' : 'No heart-rate curve came with this workout.'}</span>
          )}
        </section>
        {w.hr && d.hrMax && (
          <section class="card fcard">
            <span class="fcard__head"><span class="fcard__title"><HeadIcon f="heart" />Heart-Rate Zones</span><span class="fcard__more">of {d.hrMax} bpm{d.hr.from.max === 'highest' ? ', your highest' : d.hr.from.max === 'polar' ? ', from your workouts' : ''}</span></span>
            <Zones secs={zoneSeconds(w.hr.bpm, w.hr.step, d.hrMax)} />
            <span class="small">Polar’s zones: 50–59% of your maximum is zone 1, up to 90–100% in zone 5. <a href={HR_SETTINGS_HREF}>Set your maximum ›</a></span>
          </section>
        )}
      </section>
    </>
  );
}
