import { useEffect, useRef, useState } from 'preact/hooks';
import './Onboarding.css';
import { shell } from '../app/shell';
import { getSetting, setSetting } from '../data/settings';
import { profile, saveProfile, type Profile } from '../markers/profile';
import { loadPlanSettings, savePlan } from '../today/plan-store';
import { cleanFocus, focusCards, saveFocus, type FocusCard } from '../today/focus';
import { loadWeek, saveWeek } from '../train/store';
import { WEEKDAYS, type WeekPattern } from '../train/plan';
import { MOST, type HcSources } from '../import/sources/hc-choice';
import { useScience, valueAt, YOUNG_AGE, type Science } from '../content/science';
import { setup, saveSetup, setScience } from '../setup/setup';
import { hasMatches, sportName, type DayKind, type Goal, type Setup, type Sport } from '../setup/rules';
import { planOf, polarOf, polarSport, POLAR, sportsOf, type DataHave, type Plan } from '../setup/polar';
import { FIRST_BARS, GOAL_SHORT, pairMeasure } from '../setup/blueprint';
import { keepPrevious } from '../setup/previous';
import { personalDb } from '../data/personal';
import { focusFor, GOAL_IDS, GOALS, MAX_PICKS, MAX_TAGS, questionsFor, scienceDefault } from '../setup/goals';
import { localDay } from '../ui/day';
import { HcExportSteps } from './HcExport';
import { ageOn } from '../markers/profile';
import { Welcome } from './Welcome';
import { CAP_ICON, FD_ICON, FdIcon } from './FirstDays';
import { setupCapacity } from '../setup/capacity';

/**
 * Onboarding (design boards 54–60, 1.10.0-alpha.21; boards 68–78, 1.10.0-alpha.31): on a new phone, four welcome
 * screens first; then which best describes you, your sports and you, and what your data already knows; then the
 * blueprint built from those answers. It runs on a fresh install, and again from "Change" in My Focus and You
 * (without the welcome). Each question says why it is asked; nothing leaves the phone.
 */

type Step = 'welcome' | 'pick' | 'about' | 'data' | 'sources' | 'blueprint';
type Platform = 'androidApp' | 'androidBrowser' | 'iphone' | 'other';

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const KIND_WORD: Record<DayKind, string> = { training: 'Train', match: 'Match', rest: 'Rest' };
/** Board 55's example week, as a starting point for a new phone: every day is yours to change. */
const START_WEEK: Record<'full' | 'training', DayKind[]> = {
  full: ['training', 'rest', 'training', 'training', 'rest', 'match', 'match'],
  training: ['training', 'rest', 'training', 'rest', 'training', 'rest', 'rest']
};

export function platform(ua: string, inApp: boolean, touchMac = false): Platform {
  if (inApp) return 'androidApp';
  if (/Android/i.test(ua)) return 'androidBrowser';
  if (/iPhone|iPad|iPod/i.test(ua) || touchMac) return 'iphone';
  return 'other';
}

function detect(): Platform {
  const touchMac = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  return platform(navigator.userAgent, shell.value !== null, touchMac);
}

/**
 * The week the question starts from: your saved week when there is one. Match days stay match days whatever the goal
 * (1.10.0-alpha.25): a goal that asks only about training days used to turn them into training days, and a later
 * switch back to athlete could not bring them back.
 */
function weekFrom(p: WeekPattern, mode: 'full' | 'training'): DayKind[] {
  const start = START_WEEK[mode];
  const has = WEEKDAYS.some((d) => p[d]);
  return WEEKDAYS.map((d, i) => (has ? (p[d] ?? 'rest') : start[i]!));
}

const hasMatchDay = (p: WeekPattern | null): boolean => !!p && WEEKDAYS.some((d) => p[d] === 'match');
const sameList = <T,>(a: readonly T[], b: readonly T[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const plural = (n: number, w: string) => `${n.toLocaleString('en-CA')} ${w}${n === 1 ? '' : 's'}`;

interface DataCounts {
  values: number;
  workouts: number;
  checkIns: number;
  doses: number;
}

async function dataCounts(): Promise<DataCounts> {
  const db = personalDb();
  const [values, workouts, checkIns, doses] = await Promise.all([db.markerLogs.count(), db.sessions.count(), db.checkIns.count(), db.doseLog.count()]);
  return { values, workouts, checkIns, doses };
}

/** What Step 3 offers (board 74): pick all you have; "Nothing yet" is on while nothing else is. */
const SOURCES: { id: DataHave | 'none'; icon: string; title: string; sub: string }[] = [
  { id: 'watch', icon: FD_ICON.watch, title: 'Watch or ring', sub: 'Through Health Connect: sleep, overnight HRV and heart rate, workouts, steps' },
  { id: 'scale', icon: FD_ICON.scale, title: 'Smart scale', sub: 'Weight, body fat and muscle mass, from Health Connect or a Withings export' },
  { id: 'labs', icon: FD_ICON.flask, title: 'Lab results', sub: 'One panel is enough to start: typed in, or as a CSV' },
  { id: 'none', icon: FD_ICON.chair, title: 'Nothing yet', sub: 'Start with a one-minute test picked for your sport. No device needed.' }
];

const POLAR_GROUPS = POLAR.filter((p) => p.set === 'group');
const POLAR_SINGLE = POLAR.filter((p) => p.set === 'single');
const SLOT = ['Main', 'Second', 'Third'] as const;

export function Onboarding() {
  // The setup this run started from: kept as it was once finishing saves the new one (Change my answers runs it again).
  const startedFrom = useRef<{ s: Setup | null } | null>(null);
  const existing = startedFrom.current ? startedFrom.current.s : setup.value;
  const rerun = existing !== null;
  const prev = existing && !existing.kept ? existing : null;
  const [step, setStep] = useState<Step>(rerun ? 'pick' : 'welcome');
  const [welcomeAt, setWelcomeAt] = useState(0);
  const [picks, setPicks] = useState<Goal[]>(prev ? prev.picks : []);
  const [notSure, setNotSure] = useState(false);
  const [tags, setTags] = useState<Partial<Record<Goal, string[]>>>(prev ? prev.tags : {});
  const [birth, setBirth] = useState<string>(profile.value.birthDate ?? '');
  const [sex, setSex] = useState<Profile['sex'] | 'none' | null>(profile.value.sex ?? null);
  // Polar Flow's sport profiles (board 73): three slots, the first is main. A setup from before reads its sports as profiles.
  const [polar, setPolar] = useState<string[]>(() => [...polarOf(prev), '', '', ''].slice(0, 3));
  const [polarTouched, setPolarTouched] = useState(false);
  const [has, setHas] = useState<DataHave[]>(prev?.has ?? []);
  const [savedWeek, setSavedWeek] = useState<WeekPattern | null>(null);
  const [week, setWeek] = useState<DayKind[] | null>(null);
  const [matchSport, setMatchSport] = useState<Partial<Record<number, Sport>>>(prev ? prev.matchSport : {});
  const [times, setTimes] = useState<{ wake: string; bed: string } | null>(null);
  const [science, setSci] = useState<boolean | null>(prev ? prev.science : null);
  const [access, setAccess] = useState<'idle' | 'asking' | 'done' | string>('idle');
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  // Running it again (1.10.0-alpha.25): My Focus you arranged yourself is kept unless you choose to start it again.
  const [handMade] = useState<boolean>(() => rerun && !sameList(focusCards.peek(), cleanFocus(focusFor(existing!))));
  const [keepFocus, setKeepFocus] = useState(true);
  const [counts, setCounts] = useState<DataCounts | null>(null);
  const sciContent = useScience();

  useEffect(() => {
    void loadWeek().then(setSavedWeek);
    void loadPlanSettings().then((p) => setTimes(p.anchors));
    if (rerun) void dataCounts().then(setCounts);
  }, []);
  useEffect(() => {
    if (step === 'welcome') return;
    top.current?.focus();
    window.scrollTo(0, 0);
  }, [step]);

  const q = questionsFor(picks);
  const days = week ?? (savedWeek && q.week ? weekFrom(savedWeek, q.week) : q.week ? START_WEEK[q.week] : null);
  const sci = science ?? scienceDefault(picks);
  const coachOnly = picks.length > 0 && picks.every((p) => p === 'coach');
  // Match days you already have stay switchable, even under a goal that asks only about training days.
  const matchOn = q.week === 'full' || hasMatchDay(savedWeek);
  const polarIds = polar.filter(Boolean);
  // Your sports follow the Polar picks; untouched, a setup from before keeps the sports it had.
  const sports: Sport[] = !q.person ? (prev?.sports ?? []) : polarTouched || !prev ? sportsOf(polarIds) : prev.sports;
  const matchable = sports.filter(hasMatches);
  const keptSports = prev ? prev.sports : [];
  const total = coachOnly ? 2 : 3;
  const where = detect();
  const plan = planOf({ picks, sports, polar: polarIds, has });
  const ageExact = birth ? ageOn({ ...profile.value, birthDate: birth }, localDay()) : null;
  // Whole years, as the screens say it ("Age 38").
  const age = ageExact !== null && ageExact >= 0 ? Math.floor(ageExact) : null;

  function togglePick(g: Goal) {
    setNotSure(false);
    if (picks.includes(g)) setPicks(picks.filter((x) => x !== g));
    else if (picks.length < MAX_PICKS) setPicks([...picks, g]);
  }
  function toggleTag(g: Goal, t: string) {
    const now = tags[g] ?? [];
    const next = now.includes(t) ? now.filter((x) => x !== t) : now.length >= MAX_TAGS ? now : [...now, t];
    setTags({ ...tags, [g]: next });
  }
  function setSlot(i: number, id: string) {
    const next = polar.slice();
    next[i] = id;
    setPolar(next);
    setPolarTouched(true);
  }
  function toggleHas(id: DataHave | 'none') {
    if (id === 'none') return setHas([]);
    setHas(has.includes(id) ? has.filter((x) => x !== id) : [...has, id]);
  }
  function cycle(i: number) {
    if (!days || !q.week) return;
    const order: DayKind[] = matchOn ? ['training', 'match', 'rest'] : ['training', 'rest'];
    const next = days.slice();
    next[i] = order[(order.indexOf(next[i]!) + 1) % order.length]!;
    setWeek(next);
  }

  /** Saves everything this onboarding set; the blueprint follows. */
  async function finish(): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      const keptTags: Partial<Record<Goal, string[]>> = {};
      for (const g of picks) if (tags[g]?.length) keptTags[g] = tags[g];
      const ms: Partial<Record<number, Sport>> = {};
      if (days) days.forEach((k, i) => { if (k === 'match') { const sp = matchSport[i]; if (sp && matchable.includes(sp)) ms[i] = sp; } });
      const keepPolar = q.person ? (polarTouched || !prev ? polarIds : prev.polar) : prev?.polar;
      const s: Setup = {
        v: 1,
        picks,
        tags: keptTags,
        sports,
        // A goal that does not ask about match days keeps the ones you had (1.10.0-alpha.25), so switching back finds them.
        matchSport: q.sports ? ms : (prev?.matchSport ?? {}),
        science: sci,
        at: localDay(),
        ...(keepPolar?.length ? { polar: keepPolar } : {}),
        ...(q.person ? { has } : prev?.has ? { has: prev.has } : {}),
        ...(prev?.lineHidden ? { lineHidden: true } : {})
      };
      // The setup you leave is kept, so You › Your setup can go back to it; only once, however often this run saves.
      if (rerun && !startedFrom.current) await keepPrevious();
      if (!startedFrom.current) startedFrom.current = { s: existing };
      if (q.person) {
        const p: Profile = { ...profile.value };
        if (birth) p.birthDate = birth;
        if (sex === 'male' || sex === 'female') p.sex = sex;
        else if (sex === 'none') delete p.sex;
        await saveProfile(p);
      }
      if (q.week && days) {
        const w: WeekPattern = {};
        WEEKDAYS.forEach((d, i) => { w[d] = days[i]!; });
        await saveWeek(w);
      }
      if (q.times && times) await savePlan('anchors', times);
      if (!(handMade && keepFocus)) await saveFocus(focusFor(s));
      await setScience(sci);
      await saveSetup(s);
      // A new phone takes each kind of data from the app with the most of it; a phone that synced before keeps its rule.
      if (!existing?.kept && !(await getSetting<HcSources | null>('hc.sources', null))) await setSetting('hc.sources', { choice: MOST, from: 'new' } satisfies HcSources);
    } finally {
      setBusy(false);
    }
  }

  async function finishTo(href: string) {
    await finish();
    location.hash = href;
  }

  async function allow() {
    setAccess('asking');
    try {
      // A new phone takes each kind from the app with the most data, from this first sync on.
      if (!existing?.kept && !(await getSetting<HcSources | null>('hc.sources', null))) await setSetting('hc.sources', { choice: MOST, from: 'new' } satisfies HcSources);
      const hc = await import('../app/hcsync');
      await hc.allowAccessAndSync();
      const err = hc.syncState.value.error;
      setAccess(err && hc.syncState.value.errorCode === 'noAccess' ? err : 'done');
      if (!err || hc.syncState.value.errorCode !== 'noAccess') setStep('sources');
    } catch (e) {
      setAccess(e instanceof Error ? e.message : 'The permission screen did not open.');
    }
  }

  if (step === 'welcome') {
    return <Welcome start={welcomeAt} onDone={() => setStep('pick')} />;
  }

  const sts = sciContent?.references.find((r) => r.id === 'sts30');
  const band = sts && age !== null ? valueAt(sts, age) : null;
  const main = polarIds[0] ? polarSport(polarIds[0]) : undefined;

  return (
    <main class="screen ob" data-testid="onboarding" data-step={step}>
      {step === 'pick' && (
        <section aria-labelledby="ob-h">
          <p class="eyebrow eyebrow--accent">Step 1 of {total}</p>
          <h1 id="ob-h" tabIndex={-1} ref={top}>Which best describes you?</h1>
          <p class="ob__lead">Pick up to three that fit. The first is your main: it sets your headline and leads My Focus.</p>
          <p class="small ob__status" aria-live="polite" data-testid="ob-status">
            {picks.length === 0
              ? 'Nothing picked yet.'
              : picks.length === 1
                ? '1 picked: it leads My Focus. You can add two more.'
                : `${picks.length} picked. Main: ${GOALS[picks[0]!].title}.${picks.length < MAX_PICKS ? ' You can add one more.' : ''}`}
          </p>
          <div class="ob__cards" role="group" aria-label="Which best describes you, one to three">
            {GOAL_IDS.map((g) => {
              const rule = GOALS[g];
              const on = picks.includes(g);
              const off = !on && picks.length >= MAX_PICKS;
              const chosen = tags[g] ?? [];
              return (
                <div key={g} class={`ob-card${on ? ' ob-card--on' : ''}${off ? ' ob-card--off' : ''}`} data-testid={`ob-goal-${g}`}>
                  <button type="button" class="ob-card__pick" aria-pressed={on} disabled={off} onClick={() => togglePick(g)} data-testid={`ob-pick-${g}`}>
                    <span class="ob-card__box" aria-hidden="true">{on ? '✓' : ''}</span>
                    <span class="ob-card__text">
                      <b>{rule.title}</b>
                      <span class="small">{rule.sub}</span>
                      <span class="uxtag" data-testid={`ob-tagline-${g}`}>{rule.tagline}</span>
                    </span>
                  </button>
                  {on && (
                    <div class="ob-card__more">
                      {picks[0] === g ? (
                        <span class="pill pill--ink-accent" data-testid={`ob-main-${g}`}>Main · leads My Focus</span>
                      ) : (
                        <button type="button" class="btn btn--small btn--soft" onClick={() => setPicks([g, ...picks.filter((x) => x !== g)])} data-testid={`ob-make-main-${g}`}>Make main</button>
                      )}
                      <p class="small ob-card__depends" data-testid={`ob-depends-${g}`}>{rule.dependsOn}</p>
                      <div class="filters" role="group" aria-label={`${rule.title}: focus, up to three`}>
                        {Object.entries(rule.tags).map(([id, t]) => (
                          <button key={id} type="button" aria-pressed={chosen.includes(id)} aria-disabled={!chosen.includes(id) && chosen.length >= MAX_TAGS} onClick={() => toggleTag(g, id)} data-testid={`ob-tag-${g}-${id}`}>{t.label}</button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" class="linkbtn ob__simple" onClick={() => { setPicks([]); setTags({}); setNotSure(true); setStep('about'); }} data-testid="ob-simple">Not sure yet? Keep it simple</button>
          <p class="small ob__note">You can change this anytime. Everything you enter stays on this phone.</p>
          {rerun && <p class="small ob__note" data-testid="ob-rerun">Your data stays as it is. Step 2 shows what changes, and You › Your setup can go back to the setup you have now.</p>}
          <div class="btnrow ob__nav">
            <button type="button" class="btn btn--outline" onClick={() => { if (rerun) history.back(); else { setWelcomeAt(3); setStep('welcome'); } }} data-testid="ob-back">Back</button>
            <button type="button" class="btn btn--primary btn--block" disabled={!picks.length} onClick={() => { setNotSure(false); setStep('about'); }} data-testid="ob-continue">Next ›</button>
          </div>
        </section>
      )}

      {step === 'about' && (
        <section aria-labelledby="ob-h">
          <p class="eyebrow eyebrow--accent">Step 2 of {total}</p>
          <h1 id="ob-h" tabIndex={-1} ref={top}>{q.person ? 'Your Sports and You' : 'A little about you'}</h1>
          <p class="ob__lead">{q.person ? 'Two answers shape the rest: your age picks the published values you stand beside, and your main sport picks your quick test and the capacity on your map.' : 'The framework view needs nothing personal.'}</p>
          {notSure && <p class="small" data-testid="ob-simple-note">Kept simple: the everyday set. After a week, the app asks whether you want to tailor it.</p>}

          {q.person && (
            <>
              <div class="field ob__field">
                <label for="ob-birth">Birth date</label>
                <input id="ob-birth" type="date" value={birth} max={localDay()} onInput={(e) => setBirth((e.currentTarget as HTMLInputElement).value)} data-testid="ob-birth" />
                <span class="small" data-testid="ob-age">
                  {age !== null
                    ? `Age ${age}${band && !band.nearest ? `: your values come from the ${band.label} age band` : ''}. They move on with your birthday.`
                    : 'Picks the published values for people your age. They move on with your birthday. You can add it later in Profile.'}
                </span>
              </div>
              <fieldset class="ob__group">
                <legend>Your main three sports</legend>
                <span class="small">The first is your main. Each list holds Polar Flow’s 18 sport groups and its 81 single sports.</span>
                <div class="uxslotsels">
                  {SLOT.map((label, i) => (
                    <label class="uxslotsel" key={label}>
                      <span class="uxslotsel__n">{label}</span>
                      <select value={polar[i] ?? ''} onChange={(e) => setSlot(i, (e.currentTarget as HTMLSelectElement).value)} aria-label={`${label} sport`} data-testid={`ob-polar-${i}`}>
                        <option value="">{i ? 'None' : 'Choose a sport'}</option>
                        {([['Sport groups', POLAR_GROUPS], ['Single sports', POLAR_SINGLE]] as const).map(([g, list]) => (
                          <optgroup key={g} label={g}>
                            {list.map((o) => <option key={o.id} value={o.id} disabled={polar[i] !== o.id && polar.includes(o.id)}>{o.label}</option>)}
                          </optgroup>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <p class="small uxlive" aria-live="polite" data-testid="ob-polar-live">
                  {main
                    ? `Main: ${main.label}${main.set === 'group' ? ' (group)' : ''}. Your quick test: ${plan.test.title.toLowerCase()}; your map starts at ${setupCapacity(plan.rule.cap).name}.`
                    : 'No sport yet: your main goal picks the test and the map.'}
                </p>
                {q.sports && <span class="small">Match-day plans so far: beach and indoor volleyball. Any other sport gets a general plan, labelled as such; for running and cycling it is said for a race.</span>}
              </fieldset>
            </>
          )}

          {q.week && days && (
            <fieldset class="ob__group">
              <legend>{matchOn ? 'Your usual week' : 'Your training days'}</legend>
              <span class="small">{matchOn ? 'Tap a day to switch between training, match and rest.' : 'Tap a day to switch between training and rest.'} Each day’s plan follows it.</span>
              <div class="ob-week">
                {days.map((k, i) => (
                  <button key={i} type="button" class={`ob-week__day ob-week__day--${k}`} onClick={() => cycle(i)} data-testid={`ob-day-${i}`}>
                    <span>{DAY_SHORT[i]}</span>
                    <b>{KIND_WORD[k]}</b>
                    <span class="visually-hidden">: {DAY_LONG[i]}, {k} day. Tap to change.</span>
                  </button>
                ))}
              </div>
              <span class="small" data-testid="ob-week-sum">{weekSummary(days)}</span>
            </fieldset>
          )}

          {q.sports && days && days.includes('match') && matchable.length > 1 && (
            <fieldset class="ob__group" data-testid="ob-match-sports">
              <legend>Sport on each match day</legend>
              {days.map((k, i) => k !== 'match' ? null : (
                <div key={i} class="ob-match">
                  <span>{DAY_LONG[i]}</span>
                  <div class="filters" role="group" aria-label={`Sport on ${DAY_LONG[i]}`}>
                    {matchable.map((sp) => {
                      const cur = matchSport[i] && matchable.includes(matchSport[i]!) ? matchSport[i] : matchable[0];
                      return <button key={sp} type="button" aria-pressed={cur === sp} onClick={() => setMatchSport({ ...matchSport, [i]: sp })} data-testid={`ob-match-${i}-${sp}`}>{sportName(sp)}</button>;
                    })}
                  </div>
                </div>
              ))}
            </fieldset>
          )}

          {q.person && (
            <fieldset class="ob__group">
              <legend>Sex</legend>
              <div class="choice choice--3">
                {([['male', 'Male'], ['female', 'Female'], ['none', 'Prefer not to say']] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={sex === id} onClick={() => setSex(id)} data-testid={`ob-sex-${id}`}>{label}</button>
                ))}
              </div>
              <span class="small">Used only by the KDM age model and the muscle card’s cut-offs. Reference values are the same for everyone.{sex === 'none' ? ' Those two stay off until it is set in Profile.' : ''}</span>
            </fieldset>
          )}

          {q.times && times && (
            <fieldset class="ob__group">
              <legend>Usual wake and sleep times</legend>
              <div class="grid2">
                <label class="field">Wake<input type="time" value={times.wake} onInput={(e) => setTimes({ ...times, wake: (e.currentTarget as HTMLInputElement).value || times.wake })} data-testid="ob-wake" /></label>
                <label class="field">Sleep<input type="time" value={times.bed} onInput={(e) => setTimes({ ...times, bed: (e.currentTarget as HTMLInputElement).value || times.bed })} data-testid="ob-bed" /></label>
              </div>
              <span class="small">Your day plan is timed from them.</span>
            </fieldset>
          )}

          <div class="ob__group ob-science">
            <div class="ob-science__row">
              <b id="ob-sci-l">Show the science</b>
              <button type="button" class="switch" role="switch" aria-checked={sci} aria-labelledby="ob-sci-l" onClick={() => setSci(!sci)} data-testid="ob-science"><span /></button>
            </div>
            <span class="small">Terms like RFD, mTOR or PhenoAge beside the plain words. Free, and you can switch it anytime in You.</span>
          </div>

          {rerun && (
            <WhatChanges
              handMade={handMade}
              keepFocus={keepFocus}
              setKeepFocus={setKeepFocus}
              newCards={cleanFocus(focusFor({ picks, tags }))}
              weekNow={savedWeek && WEEKDAYS.some((d) => savedWeek[d]) ? WEEKDAYS.map((d) => savedWeek[d] ?? 'rest') : null}
              weekNext={q.week ? days : null}
              sportsNow={keptSports}
              sportsNext={sports}
              counts={counts}
            />
          )}

          <div class="btnrow ob__nav">
            <button type="button" class="btn btn--outline" onClick={() => setStep('pick')} data-testid="ob-back">Back</button>
            {coachOnly ? (
              <button type="button" class="btn btn--primary btn--block" disabled={busy} onClick={() => void finish().then(() => setStep('blueprint'))} data-testid="ob-continue">Build My Blueprint ›</button>
            ) : (
              <button type="button" class="btn btn--primary btn--block" onClick={() => setStep('data')} data-testid="ob-continue">Next ›</button>
            )}
          </div>
        </section>
      )}

      {step === 'data' && (
        <section aria-labelledby="ob-h">
          <p class="eyebrow eyebrow--accent">Step 3 of {total}</p>
          <h1 id="ob-h" tabIndex={-1} ref={top}>What Does Your Data Already Know?</h1>
          <p class="ob__lead">Optional. Your plans work from day one; your own data swaps generic averages for your baseline. Pick all that you have.</p>
          <div class="ob__cards" role="group" aria-label="What you have">
            {SOURCES.map((src) => {
              const on = src.id === 'none' ? has.length === 0 : has.includes(src.id);
              return (
                <div key={src.id} class={`ob-card${on ? ' ob-card--on' : ''}`}>
                  <button type="button" class="ob-card__pick uxsrcpick" aria-pressed={on} onClick={() => toggleHas(src.id)} data-testid={`ob-has-${src.id}`}>
                    <span class={`uxsrc__ic${src.id === 'none' ? ' uxsrc__ic--gold' : ''}`}><FdIcon d={src.icon} /></span>
                    <span class="ob-card__text"><b>{src.title}</b><span class="small">{src.sub}</span></span>
                    <span class="ob-card__box" aria-hidden="true">{on ? '✓' : ''}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {has.includes('watch') && where === 'androidApp' && (
            <section class="card ob-src" data-testid="ob-hc">
              <p class="eyebrow eyebrow--gold">Found on this phone</p>
              <h2>Sync Through Health Connect</h2>
              <p>Your watch, ring and scale apps can share workouts, sleep, heart rate and body readings with this app. Android asks what you allow; then you pick one source for each kind of data.</p>
              <button type="button" class="btn btn--primary" disabled={access === 'asking'} onClick={() => void allow()} data-testid="ob-allow">{access === 'asking' ? 'Waiting for Android…' : 'Allow access'}</button>
              {access !== 'idle' && access !== 'asking' && access !== 'done' && <p class="small" role="status" data-testid="ob-allow-note">{access}</p>}
            </section>
          )}
          {has.includes('watch') && where === 'androidBrowser' && (
            <section class="card ob-src" data-testid="ob-android-browser">
              <p class="eyebrow eyebrow--gold">On this Android phone</p>
              <h2>Health Connect</h2>
              <p>A web app can’t read Health Connect directly, but it can read Health Connect’s own export: the workouts, sleep, body scans and blood pressure your watch and scale write there, unpacked and read on this phone.</p>
              <HcExportSteps />
              <button type="button" class="btn btn--outline" onClick={() => void finishTo('#/markers/import')} data-testid="ob-hc-export">
                Import the export
              </button>
            </section>
          )}
          {has.includes('watch') && where === 'iphone' && (
            <section class="card ob-src" data-testid="ob-iphone">
              <p class="eyebrow eyebrow--gold">On this iPhone</p>
              <h2>Apple Health</h2>
              <p>A web app can’t read Apple Health. Importing the Apple Health export file is coming; for now, bring in Polar, Withings and lab files, or use a CSV template.</p>
              <p class="small">Reading Apple Health directly would need an iPhone app.</p>
            </section>
          )}
          {(has.includes('labs') || has.includes('scale') || (has.includes('watch') && where === 'other')) && (
            <section class="card ob-src" data-testid="ob-files">
              <h2>Import a File</h2>
              <p>Health Connect’s export, a Polar or Withings export, your lab results, or a CSV template for any other device.</p>
              <span class="btnrow">
                <button type="button" class="btn btn--outline" onClick={() => void finishTo('#/markers/import')} data-testid="ob-import">Choose a file or template</button>
                {has.includes('labs') && <button type="button" class="btn btn--soft" onClick={() => void finishTo('#/markers/lab')} data-testid="ob-lab">Type in a panel</button>}
              </span>
            </section>
          )}

          <FirstBars plan={plan} age={age} s={sciContent} />
          <p class="small ob__note">Everything stays on this phone. You can add any of these later with Add, or from You › Your data.</p>
          <button type="button" class="btn btn--primary btn--block uxcta" disabled={busy} onClick={() => void finish().then(() => setStep('blueprint'))} data-testid="ob-continue">Build My Blueprint ›</button>
          <div class="ob__after">
            <button type="button" class="linkbtn" onClick={() => setStep('about')} data-testid="ob-back">Back</button>
            <button type="button" class="linkbtn" disabled={busy} onClick={() => void finish().then(() => setStep('blueprint'))} data-testid="ob-skip">Skip for now</button>
          </div>
          <p class="small ob__note">Moving from another phone? <button type="button" class="linkbtn" onClick={() => void finishTo('#/today/data')} data-testid="ob-restore">Restore a backup</button> and everything comes back as it was, your setup included.</p>
        </section>
      )}

      {step === 'sources' && <SourcesStep onDone={() => void finish().then(() => setStep('blueprint'))} busy={busy} top={top} />}

      {step === 'blueprint' && <Blueprint offer={!rerun} picks={picks} polarIds={polarIds} plan={plan} has={has} age={age} answers={total} s={sciContent} top={top} onChange={() => setStep('about')} />}
    </main>
  );
}

/** Step 3's preview (board 74): the first three bars your answers give, and how they are measured. */
function FirstBars({ plan, age, s }: { plan: Plan; age: number | null; s: Science | null }) {
  const bars = FIRST_BARS[plan.bars];
  const ref = s?.references.find((r) => r.id === plan.bars);
  const mine = ref && age !== null ? valueAt(ref, age) : null;
  if (!bars) return null;
  return (
    <section class="card fcard uxpreview" data-testid="ob-first-bars">
      <span class="eyebrow eyebrow--gold">Your first three bars</span>
      <b>{bars.metric}</b>
      <span class="small">The value at {YOUNG_AGE}, yours, and the value for {mine ? mine.label : 'your age'}. {bars.why}</span>
    </section>
  );
}

/** The blueprint (board 75): what you measure first, what it connects to, and what it is compared with. */
function Blueprint(p: { offer: boolean; picks: Goal[]; polarIds: string[]; plan: Plan; has: DataHave[]; age: number | null; answers: number; s: Science | null; top: { current: HTMLHeadingElement | null }; onChange: () => void }) {
  const { plan } = p;
  const cap = setupCapacity(plan.rule.cap);
  const bars = FIRST_BARS[plan.bars];
  const ref = p.s?.references.find((r) => r.id === plan.bars);
  const mine = ref && p.age !== null ? valueAt(ref, p.age) : null;
  const [main = 'everyday', ...also] = p.picks;
  const rows: [string, string, string, string, string][] = [
    ['main', FD_ICON.sun, 'icon--sun', 'Leads My Focus', [GOAL_SHORT[main], ...also.map((g, i) => `${i ? '' : 'also '}${GOAL_SHORT[g].toLowerCase()}`)].join(' · ')],
    ['sports', FD_ICON.pulse, 'tone-pulse', 'Your sports', p.polarIds.length ? p.polarIds.map((id, i) => `${i ? '' : 'Main: '}${polarSport(id)?.label ?? id}`).join(' · ') : 'None picked: the plan follows your goal'],
    ['capacity', CAP_ICON[cap.id] ?? FD_ICON.bolt, 'icon--sun', 'The capacity you watch', `${cap.name} · fed by ${cap.cats} categories`],
    ['test', FD_ICON.clock, 'icon--accent', 'Your quick test', `${plan.test.title} · ${plan.test.when}`],
    ['bars', FD_ICON.bars, 'tone-teal', 'Your first three bars', `${bars?.metric ?? ''} · age ${YOUNG_AGE}, you, ${mine ? mine.label : 'your age'}`],
    ['pairs', FD_ICON.calendar, 'tone-pink', 'Your day pairs', `${pairMeasure(plan, p.has)} beside yesterday’s ${p.age !== null && p.age < 18 ? 'training and sleep' : 'food, doses and sleep'}`]
  ];
  return (
    <section class="uxbp" aria-labelledby="ob-h" data-testid="ob-blueprint">
      <p class="eyebrow eyebrow--accent">Built from your {p.answers} answers</p>
      <h1 id="ob-h" class="uxbp__h" tabIndex={-1} ref={p.top}>Your Blueprint Is Ready</h1>
      <p class="uxbp__lead">What you measure first, what it connects to, and the published values it is compared with, built from your answers.</p>
      <section class="card fcard" aria-label="Your blueprint">
        {rows.map(([id, d, tone, k, v]) => (
          <div class="uxbp__row" key={id} data-testid={`ob-bp-${id}`}>
            <span class="uxbp__ic"><FdIcon d={d} class={tone} /></span>
            <span><span class="small">{k}</span><b>{v}</b></span>
          </div>
        ))}
      </section>
      {p.offer && (
        // The day-one test (board 184; Nova, 26 December: "optional though"): an offer, not a step. Open My Day stays
        // the main button; skipped, the test waits in Your First Week on Home.
        <section class="card fcard uxbp__test" data-testid="ob-first-reading">
          <span class="eyebrow eyebrow--gold">Optional · about a minute</span>
          <h2 class="fcard__title">Your First Reading, Now</h2>
          <p class="small">{plan.test.title} now: your first reading fills your first category.</p>
          <a class="btn btn--soft btn--block" href="#/today/checkin" data-testid="ob-first-take">Take My First Reading ›</a>
          <p class="small">Or later: it waits in Your First Week on Home.</p>
        </section>
      )}
      <p class="uxbridge">How hard you push today, and how well you age tomorrow.</p>
      <a class="btn btn--primary btn--block uxcta" href="#/today" data-testid="ob-start">Open My Day ›</a>
      <button type="button" class="linkbtn" onClick={p.onChange} data-testid="ob-change">Change my answers</button>
    </section>
  );
}

/**
 * Running onboarding again (1.10.0-alpha.25): what finishing changes, and that your data does not. Shown at the end
 * of Step 2, where the last choices are made.
 */
function WhatChanges(p: {
  handMade: boolean;
  keepFocus: boolean;
  setKeepFocus: (v: boolean) => void;
  newCards: FocusCard[];
  weekNow: DayKind[] | null;
  weekNext: DayKind[] | null;
  sportsNow: Sport[];
  sportsNext: Sport[];
  counts: DataCounts | null;
}) {
  const names = (l: Sport[]) => l.map(sportName).join(', ');
  const weekChanges = !!p.weekNext && (!p.weekNow || !sameList(p.weekNow, p.weekNext));
  return (
    <section class="card ob-changes" aria-labelledby="ob-changes-h" data-testid="ob-changes">
      <h2 id="ob-changes-h">What Changes When You Finish</h2>
      <dl class="ob-changes__list">
        <dt>My Focus</dt>
        <dd data-testid="ob-change-focus">
          {p.handMade ? (
            <>
              <div class="choice choice--2" role="group" aria-label="My Focus">
                <button type="button" aria-pressed={p.keepFocus} onClick={() => p.setKeepFocus(true)} data-testid="ob-focus-keep">Keep my cards</button>
                <button type="button" aria-pressed={!p.keepFocus} onClick={() => p.setKeepFocus(false)} data-testid="ob-focus-new">Start from these picks</button>
              </div>
              <span class="small">{p.keepFocus ? 'Stays as you arranged it. Edit still changes it.' : `Starts again from your picks: ${plural(p.newCards.length, 'card')}.`}</span>
            </>
          ) : (
            <span>Starts again from your picks: {plural(p.newCards.length, 'card')}.</span>
          )}
        </dd>
        <dt>Your week</dt>
        <dd data-testid="ob-change-week">{weekChanges ? `Changes to ${weekSummary(p.weekNext!)}.` : 'Stays as it is.'}</dd>
        {(p.sportsNow.length > 0 || p.sportsNext.length > 0) && (
          <>
            <dt>Your sports</dt>
            <dd data-testid="ob-change-sports">
              {sameList(p.sportsNow, p.sportsNext) ? `Stay as they are: ${names(p.sportsNow)}.` : p.sportsNext.length ? `Change to ${names(p.sportsNext)}.` : 'None picked.'}
            </dd>
          </>
        )}
        <dt>Your data</dt>
        <dd data-testid="ob-change-data">
          {p.counts
            ? `Stays as it is: ${plural(p.counts.values, 'value')}, ${plural(p.counts.workouts, 'workout')}, ${plural(p.counts.checkIns, 'check-in')}, ${plural(p.counts.doses, 'supplement dose')}. Nothing you entered or imported changes.`
            : 'Stays as it is. Nothing you entered or imported changes.'}
        </dd>
      </dl>
      <p class="small" data-testid="ob-change-back">You › Your setup can go back to the setup you have now.</p>
    </section>
  );
}

export function weekSummary(days: DayKind[]): string {
  const n = (k: DayKind) => days.filter((x) => x === k).length;
  const p = (c: number, w: string) => `${c} ${w}${c === 1 ? '' : 's'}`;
  return [p(n('training'), 'training day'), n('match') ? p(n('match'), 'match day') : '', p(n('rest'), 'rest day')].filter(Boolean).join(' · ');
}

function SourcesStep({ onDone, busy, top }: { onDone: () => void; busy: boolean; top: { current: HTMLHeadingElement | null } }) {
  const [mod, setMod] = useState<typeof import('./SourcesChooser') | null>(null);
  useEffect(() => {
    void import('./SourcesChooser').then(setMod);
  }, []);
  return (
    <section aria-labelledby="ob-h" data-testid="ob-sources">
      <p class="eyebrow eyebrow--accent">Step 3 of 3</p>
      <h1 id="ob-h" tabIndex={-1} ref={top}>One source for each</h1>
      <p class="ob__lead">Health Connect can hold the same kind of data from several apps. The app takes each kind from one of them, so nothing is counted twice. You can change it in Map › Your Values › Inputs.</p>
      {mod ? <mod.SourcesEditor onSaved={onDone} saveLabel="Build My Blueprint ›" busy={busy} /> : <div class="card" aria-busy="true" />}
    </section>
  );
}
