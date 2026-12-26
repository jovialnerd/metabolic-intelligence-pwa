import './Playbook.css';
import { useEffect, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { getSetting, setSetting, stackChoice, touch } from '../data/settings';
import { formatDay } from '../markers/dates';
import { HABIT_KEYS } from '../lifestyle/inputs';
import {
  GOALS, GOALS_KEY, GRADES_NOTICE, pairingsFor, RATINGS_KEY, SAFETY_ORDER, SAFETY_QUESTION, type PlayRow, type Rating
} from '../lifestyle/playbook';
import { usePlaybook } from '../lifestyle/use';
import type { LifestyleAnswer, YesNo } from '../lifestyle/types';
import { activeStack } from '../stack/active';
import { localDay } from '../ui/day';
import { PlanHead } from './PlanHead';
import { useStackRows } from './Stack';
import { HeadIcon } from '../ui/head-icons';

/**
 * The Playbook (lifestyle phase 2, boards 139–145; 1.10.0-alpha.61). Staging builds only: production carries no
 * lifestyle pack. Ranked on this phone from your own data and your safety check; nothing here leaves the phone.
 */

const short = (iso: string) => formatDay(iso);
const Grade = ({ g }: { g: string | null }) => (g ? <span class={`pbgrade pbgrade--${g}`} aria-label={`Grade ${g}`}>{g}</span> : <span class="pbgrade pbgrade--C">–</span>);

function SafetyFirst() {
  return (
    <section class="card fcard" data-testid="pb-safety-first">
      <h2 class="fcard__title"><HeadIcon f="safety" />Before Your First Playbook</h2>
      <p class="small">Six yes-or-no questions, so the Playbook leaves out or adapts what could be unsafe for you. Kept on this phone only.</p>
      <a class="btn btn--primary" href="#/you/safety" data-testid="pb-safety-go" style="margin-top:10px">Answer the safety check</a>
    </section>
  );
}

function Row({ r }: { r: PlayRow }) {
  return (
    <a class="pbrow" href={`#/plan/action/${r.id}`} data-testid={`pb-row-${r.id}`}>
      <span class="pbrow__n">{r.rank}</span>
      <span>
        <b>{r.name}</b>
        <span class="small">{[r.status, r.you, r.clinician ? 'ask a clinician first' : r.adapted ? 'adapted for you' : null].filter(Boolean).join(' · ')}</span>
      </span>
      <Grade g={r.grade} />
    </a>
  );
}

/** Plan › Playbook (board 139). */
export function Playbook() {
  const s = usePlaybook();
  const [all, setAll] = useState(false);
  const [aim, setAim] = useState<string | null>(null);
  return (
    <main class="screen" data-testid="playbook">
      <PlanHead current="playbook" />
      {s.status === 'loading' && <p class="small" aria-busy="true">Ranking on this phone…</p>}
      {s.status === 'none' && <p class="small" data-testid="pb-none">The Playbook is not in this build.</p>}
      {s.status === 'error' && <p class="small" role="alert">{s.message}</p>}
      {s.status === 'safety' && <SafetyFirst />}
      {s.status === 'ready' && (() => {
        const b = s.book;
        const aims = Object.keys(b.aims);
        const cur = aim ?? aims[0] ?? '';
        const rest = b.all.slice(b.top.length);
        const goals = b.goals.filter((g) => g !== 'No goal set');
        return (
          <>
            <section class="card fcard" data-testid="pb-head">
              <span class="fcard__head">
                <h2 class="fcard__title"><HeadIcon f="actions" />Your Playbook</h2>
                <span class="small">Week of {short(b.week)}</span>
              </span>
              <p class="small" data-testid="pb-goals">
                {goals.length ? <>In the order that fits {goals.length > 1 ? 'your two goals' : 'your goal'}, <b>{goals[0]}</b>{goals[1] ? <> and <b>{goals[1]}</b></> : null}.</> : <>In the workbook’s general order: no goal set yet.</>} {b.dataCount} The letter is the evidence grade. <a href="#/you/goals">{goals.length ? 'Change goals' : 'Set your goals'}</a>
              </p>
              <p class="small pbai" data-testid="pb-ai">{GRADES_NOTICE}</p>
            </section>
            {b.clinicianFirst.length > 0 && (
              <section class="card card--amber" data-testid="pb-clinician">
                <b>Talk to a clinician first</b>
                <p class="small">These readings call for a conversation before you change your routine:</p>
                <ul class="small">{b.clinicianFirst.map((l) => <li key={l}>{l}</li>)}</ul>
              </section>
            )}
            <p class="pbgrp">Top for you</p>
            <section class="card fcard pbcard" data-testid="pb-top">
              {b.top.map((r) => <Row key={r.id} r={r} />)}
              {all && rest.map((r) => <Row key={r.id} r={r} />)}
              {rest.length > 0 && (
                <button type="button" class="pbmore" onClick={() => setAll(!all)} data-testid="pb-all">
                  {all ? 'Show the top six' : `All ${b.all.length} actions ›`}
                </button>
              )}
              {b.top.length === 0 && <p class="small">No action ranks yet: add your birth date in Profile.</p>}
            </section>
            {aims.length > 0 && (
              <>
                <p class="pbgrp">By aim</p>
                <section class="card fcard pbcard" data-testid="pb-aims">
                  <div class="pbchips" role="group" aria-label="Aim">
                    {aims.map((a) => (
                      <button key={a} type="button" aria-pressed={a === cur} onClick={() => setAim(a)}>
                        {a}
                      </button>
                    ))}
                  </div>
                  <ol class="pbaim" data-testid="pb-aim-list">{(b.aims[cur] ?? []).map((t) => <li key={t}>{t}</li>)}</ol>
                </section>
              </>
            )}
            {b.notNow.length > 0 && (
              <>
                <p class="pbgrp">Not now</p>
                <section class="card fcard pbcard" data-testid="pb-notnow">
                  {b.notNow.map((x) => (
                    <div class="pbline" key={x.name}>
                      <b>{x.name}</b>
                      <span class="small">{x.why}</span>
                    </div>
                  ))}
                </section>
              </>
            )}
            <p class="small pbfoot">Ranked on this phone from your own data and your safety check. It lines your data up with the evidence; it promises no result.</p>
          </>
        );
      })()}
    </main>
  );
}

const STAR = 'M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z';

function Rate({ id }: { id: string }) {
  const [r, setR] = useState<Rating | null>(null);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    void getSetting<Record<string, Rating>>(RATINGS_KEY, {}).then((all) => {
      setR(all[id] ?? null);
      setNote(all[id]?.note ?? '');
    });
  }, [id]);
  const save = async (stars: number, n: string) => {
    const all = await getSetting<Record<string, Rating>>(RATINGS_KEY, {});
    const next: Rating = { stars, date: localDay(), ...(n.trim() ? { note: n.trim() } : {}) };
    await setSetting(RATINGS_KEY, { ...all, [id]: next });
    setR(next);
    setSaved(true);
  };
  return (
    <section class="card fcard pbcard" data-testid="pb-rate">
      <h2 class="fcard__title"><HeadIcon f="evidence" />How Good Is This Suggestion?</h2>
      <p class="small">For you, today. 1 is poor, 5 is excellent.</p>
      <div class="pbstars" role="group" aria-label="Rate this suggestion, 1 to 5">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" class={`pbstar${r && i <= r.stars ? ' is-on' : ''}`} aria-label={`${i} of 5`} aria-pressed={!!r && r.stars === i} onClick={() => void save(i, note)} data-testid={`pb-star-${i}`}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24"><path d={STAR} /></svg>
          </button>
        ))}
      </div>
      <label class="pbnote">
        <span class="small">What would make it better? (optional)</span>
        <textarea rows={2} value={note} onInput={(e) => setNote((e.currentTarget as HTMLTextAreaElement).value)} onBlur={() => r && void save(r.stars, note)} data-testid="pb-note" />
      </label>
      <p class="small" data-testid="pb-rate-saved">{saved || r ? `Saved ${r ? short(r.date) : ''}. Kept on this phone only.` : 'Kept on this phone only.'}</p>
    </section>
  );
}

/** Playbook › one action (board 140), with the food and supplement rules for it (phase 3). */
export function PlayAction() {
  const s = usePlaybook();
  const id = subparam.value;
  const stackRows = useStackRows();
  const p = pack.value;
  if (s.status !== 'ready') return <main class="screen" aria-busy={s.status === 'loading'}><a class="backlink" href="#/plan/playbook">‹ Playbook</a>{s.status === 'safety' && <SafetyFirst />}</main>;
  const r = s.book.ranked.find((x) => x.id === id);
  if (!r) return <main class="screen"><a class="backlink" href="#/plan/playbook">‹ Playbook</a><p>This action is not ranked for you now.</p></main>;
  const yours = new Set(p ? activeStack(p, stackChoice.value, stackRows, localDay()).map((a) => a.ingredient.id) : []);
  const pairs = p ? pairingsFor(p, r.id, yours) : [];
  const catId = (name: string) => p?.categories.find((c) => c.name === name)?.id;
  return (
    <main class="screen" data-testid="pb-action" data-action={r.id}>
      <a class="backlink" href="#/plan/playbook">‹ Playbook</a>
      <header class="screen-head">
        <h1 data-testid="pb-action-name">{r.name}</h1>
      </header>
      <div class="pbtags">
        <span class="pbtag">{r.rank} of {s.book.ranked.length}</span>
        <span class="pbtag">Grade {r.grade ?? '–'}{r.sources ? ` · ${r.sources} sources` : ''}</span>
        <span class="pbtag">{r.role}</span>
      </div>
      <p class="small pbai" data-testid="pb-action-ai">{GRADES_NOTICE}</p>
      <section class="card fcard pbcard" data-testid="pb-for-you">
        <h2 class="fcard__title"><HeadIcon f="actions" />For You</h2>
        <div class="pbline"><b>Your number</b><span class="small" data-testid="pb-you">{r.status} · {r.you}</span></div>
        {r.target && <div class="pbline"><b>Target for your age</b><span class="small" data-testid="pb-target">{r.target}</span></div>}
        {r.clinician && <div class="pbline"><b>Ask a clinician first</b><span class="small">Your safety check or your readings call for it before you start or step up.</span></div>}
        {!r.clinician && r.adapted && <div class="pbline"><b>Adapted for you</b><span class="small" data-testid="pb-adapt">{r.adaptText ?? 'Adapted to your safety check.'}</span></div>}
      </section>
      {r.helps.length > 0 && (
        <section class="card fcard pbcard" data-testid="pb-helps">
          <h2 class="fcard__title"><HeadIcon f="insight" />Where It Helps Most</h2>
          {r.helps.map((h) => {
            const cid = catId(h.category);
            return (
              <div class="pbline" key={h.category}>
                <b>{cid ? <a href={`#/markers/cat/${cid}`}>{h.category}</a> : h.category}</b>
                <span class="small">Your category: {h.status}</span>
              </div>
            );
          })}
        </section>
      )}
      {pairs.length > 0 && (
        <section class="card fcard pbcard" data-testid="pb-pairs">
          <h2 class="fcard__title"><HeadIcon f="food" />With Food and Supplements</h2>
          {pairs.map((x) => (
            <div class="pbline" key={x.id} data-testid={`pb-pair-${x.id}`}>
              <b><a href={`#/library/ingredient/${x.ingredientId}`}>{x.item}</a> <Grade g={x.grade} /></b>
              <span class="small">{x.type} · {x.verdict}</span>
              <span class="small">{x.todo}</span>
              {x.who && <span class="small">{x.who}</span>}
            </div>
          ))}
          <p class="small">The workbook’s rules for items it recommends or puts in a stack, and those in your stack.</p>
        </section>
      )}
      <section class="card fcard pbcard">
        {r.track && <><h2 class="fcard__title"><HeadIcon f="blood" />Track It With</h2><p class="small">{r.track}</p></>}
        {r.care && <><h2 class="fcard__title" style="margin-top:14px"><HeadIcon f="safety" />Take Care</h2><p class="small" data-testid="pb-care">{r.care}</p></>}
      </section>
      <Rate id={r.id} />
    </main>
  );
}

const latest = (answers: readonly LifestyleAnswer[], key: string) => answers.filter((a) => a.key === key).sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0)).pop();

function useAnswers(): LifestyleAnswer[] | null {
  const [a, set] = useState<LifestyleAnswer[] | null>(null);
  useEffect(() => {
    void personalDb().lifestyleAnswers.toArray().then(set);
  }, []);
  return a;
}

async function addAnswers(rows: Omit<LifestyleAnswer, 'id'>[]): Promise<void> {
  await personalDb().lifestyleAnswers.bulkAdd(rows);
  touch();
}

/** You › Safety check (board 141). */
export function SafetyCheck() {
  const answers = useAnswers();
  const [v, setV] = useState<Record<string, YesNo>>({});
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!answers) return;
    const now: Record<string, YesNo> = {};
    for (const k of SAFETY_ORDER) {
      const a = latest(answers, k);
      if (a && (a.value === 'Yes' || a.value === 'No')) now[k] = a.value;
    }
    setV(now);
  }, [answers]);
  const last = answers ? SAFETY_ORDER.map((k) => latest(answers, k)?.date).filter(Boolean).sort().pop() : undefined;
  const complete = SAFETY_ORDER.every((k) => v[k]);
  const save = async () => {
    const date = localDay();
    await addAnswers(SAFETY_ORDER.map((k) => ({ key: k, value: v[k]!, date })));
    setDone(date);
  };
  return (
    <main class="screen" data-testid="pb-safety">
      <a class="backlink" href="#/you">‹ You</a>
      <header class="screen-head">
        <h1>Safety Check</h1>
        <p>Six questions before your first Playbook. A yes hides or adapts the suggestions that could be unsafe for you. Kept on this phone only; change them any time.</p>
      </header>
      <section class="card fcard pbcard">
        {SAFETY_ORDER.map((k) => (
          <fieldset class="pbq" key={k}>
            <legend>{SAFETY_QUESTION[k]}</legend>
            <div class="pbyn">
              {(['Yes', 'No'] as const).map((x) => (
                <label key={x}>
                  <input type="radio" name={k} checked={v[k] === x} onChange={() => setV({ ...v, [k]: x })} data-testid={`pb-safety-${k}-${x}`} />
                  <span>{x}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
      <button type="button" class="btn btn--primary" style="width:100%;margin-top:4px" disabled={!complete} onClick={() => void save()} data-testid="pb-safety-save">
        Save
      </button>
      {done ? (
        <p class="small pbfoot" role="status" data-testid="pb-safety-saved">Saved. <a href="#/plan/playbook">Open your Playbook ›</a></p>
      ) : (
        <p class="small pbfoot">A yes never shows on a screen or in a share.{last ? ` Last saved ${short(last)}.` : ''}</p>
      )}
    </main>
  );
}

/** You › Goals (board 142): ten goals, the first tap is the main one. */
export function Goals() {
  const [g, setG] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const book = usePlaybook();
  useEffect(() => {
    void getSetting<[string, string] | null>(GOALS_KEY, null).then((x) => setG(x ? x.filter((y) => y !== 'No goal set') : null));
  }, []);
  const shown = g ?? (book.status === 'ready' ? book.book.goals.filter((y) => y !== 'No goal set') : []);
  const tap = (name: string) => {
    setSaved(false);
    const cur = [...shown];
    const i = cur.indexOf(name);
    if (i >= 0) cur.splice(i, 1);
    else if (cur.length < 2) cur.push(name);
    else cur.splice(1, 1, name);
    setG(cur);
  };
  const save = async () => {
    await setSetting(GOALS_KEY, [shown[0] ?? 'Healthy long life', shown[1] ?? 'No goal set']);
    touch();
    setSaved(true);
  };
  return (
    <main class="screen" data-testid="pb-goals-screen">
      <a class="backlink" href="#/you">‹ You</a>
      <header class="screen-head">
        <h1>Your Two Goals</h1>
        <p>They set the order of your Playbook. Tap to change; the first is your main goal.</p>
      </header>
      <section class="card fcard pbcard">
        <div class="pbgoals">
          {GOALS.map((name) => {
            const n = shown.indexOf(name);
            return (
              <button key={name} type="button" class="pbgoal" aria-pressed={n >= 0} onClick={() => tap(name)} data-testid={`pb-goal-${n >= 0 ? n + 1 : 'off'}`}>
                <span class={`pbgoal__n${n >= 0 ? '' : ' pbgoal__n--off'}`}>{n >= 0 ? n + 1 : ''}</span>
                <span>{name}</span>
              </button>
            );
          })}
        </div>
      </section>
      <button type="button" class="btn btn--primary" style="width:100%;margin-top:4px" disabled={!shown.length} onClick={() => void save()} data-testid="pb-goals-save">
        Save
      </button>
      {saved && <p class="small pbfoot" role="status">Saved. <a href="#/plan/playbook">Your Playbook ›</a></p>}
    </main>
  );
}

const UPF = [['Very little', 5], ['About a sixth', 15], ['About a third', 33], ['Half or more', 50]] as const;

function Step({ label, hint, value, unit, step, max, set, testid }: { label: string; hint?: string; value: number | null; unit: string; step: number; max: number; set: (v: number) => void; testid: string }) {
  const v = value ?? 0;
  return (
    <div class="pbq pbq--step">
      <span class="pbq__l"><b>{label}</b>{hint && <span class="small">{hint}</span>}</span>
      <div class="pbstep">
        <button type="button" aria-label={`Less ${label.toLowerCase()}`} onClick={() => set(Math.max(0, v - step))} data-testid={`${testid}-less`}>−</button>
        <output data-testid={testid}>{value === null ? '–' : v}<small>{unit}</small></output>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => set(Math.min(max, value === null ? v : v + step))} data-testid={`${testid}-more`}>+</button>
      </div>
    </div>
  );
}

/** Inbox › Habits check (board 143): 7 questions a month; last month's answers filled in. */
export function HabitsCheck() {
  const answers = useAnswers();
  const [v, setV] = useState<Record<string, number | null> | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!answers) return;
    const num = (k: string) => {
      const a = latest(answers, k);
      return a && typeof a.value === 'number' ? a.value : null;
    };
    setV({ smoke: num('smoke') ?? 0, vape: num('vape') ?? 0, daylight: num('daylight') ?? 0, screens: num('screens') ?? 0, upf: num('upf'), veg: num('veg') === null ? null : Math.round(num('veg')! / 80), waist: num('waist') });
  }, [answers]);
  if (!v || !answers) return <main class="screen" aria-busy="true" />;
  const last = Object.keys(HABIT_KEYS).map((k) => latest(answers, k)?.date).filter(Boolean).sort().pop();
  const put = (k: string) => (x: number) => { setSaved(false); setV({ ...v, [k]: x }); };
  const save = async () => {
    const date = localDay();
    const rows: Omit<LifestyleAnswer, 'id'>[] = [];
    for (const k of Object.keys(HABIT_KEYS)) {
      const x = v[k];
      if (x === null || x === undefined) continue;
      // vegetables and fruit are stored in grams (80 g a portion), the workbook's unit
      rows.push({ key: k, value: k === 'veg' ? x * 80 : x, date });
    }
    await addAnswers(rows);
    setSaved(true);
  };
  return (
    <main class="screen" data-testid="pb-habits">
      <a class="backlink" href="#/inbox">‹ Inbox</a>
      <header class="screen-head">
        <h1>Your Habits This Month</h1>
        <p>7 questions, about 2 minutes.{last ? ` Your answers from ${short(last)} are filled in: change what’s different.` : ''}</p>
      </header>
      <section class="card fcard pbcard">
        <Step label="Tobacco" value={v.smoke!} unit="days a week" step={1} max={7} set={put('smoke')} testid="pb-h-smoke" />
        <Step label="Vaping" value={v.vape!} unit="days a week" step={1} max={7} set={put('vape')} testid="pb-h-vape" />
        <Step label="Daylight outdoors" value={v.daylight!} unit="min a day" step={10} max={600} set={put('daylight')} testid="pb-h-daylight" />
        <Step label="Screens or bright light" hint="In the last 3 hours before bed" value={v.screens!} unit="min" step={10} max={180} set={put('screens')} testid="pb-h-screens" />
        <fieldset class="pbq">
          <legend>Ultra-processed food, share of what you eat</legend>
          <div class="pbopts">
            {UPF.map(([t, x]) => (
              <label key={t}>
                <input type="radio" name="upf" checked={v.upf === x} onChange={() => put('upf')(x)} data-testid={`pb-h-upf-${x}`} />
                <span>{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Step label="Vegetables and fruit" hint="A portion is about 80 g: a handful" value={v.veg ?? null} unit="portions a day" step={1} max={20} set={put('veg')} testid="pb-h-veg" />
        <Step label="Waist" hint="Measured at the navel, breathing out" value={v.waist ?? null} unit="cm" step={1} max={200} set={(x) => put('waist')(x === 0 && v.waist === null ? 80 : x)} testid="pb-h-waist" />
      </section>
      <button type="button" class="btn btn--primary" style="width:100%;margin-top:4px" onClick={() => void save()} data-testid="pb-habits-save">
        Save
      </button>
      <p class="small pbfoot" role={saved ? 'status' : undefined}>{saved ? 'Saved. Your Playbook updates with it.' : 'Your Playbook updates when you save.'}</p>
    </main>
  );
}

const OFTEN = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'];
const ITEMS = [
  ['p1', 'Little interest or pleasure in doing things'],
  ['p2', 'Feeling down, depressed or hopeless'],
  ['g1', 'Feeling nervous, anxious or on edge'],
  ['g2', 'Not being able to stop or control worrying']
] as const;
/** The ONS question, stored 0 (never) to 4 (often or always), so a higher number means lonelier, as with PHQ-2 and GAD-2. */
const LONELY = ['Often or always', 'Some of the time', 'Occasionally', 'Hardly ever', 'Never'];

/** Inbox › Monthly check-in (board 144, set C): PHQ-2 and GAD-2 as written, and the ONS loneliness question. */
export function CheckInMonthly() {
  const [v, setV] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState(false);
  const complete = ITEMS.every(([k]) => v[k] !== undefined) && v.l !== undefined;
  const save = async () => {
    const date = localDay();
    await addAnswers([
      { key: 'phq2', value: v.p1! + v.p2!, date },
      { key: 'gad2', value: v.g1! + v.g2!, date },
      { key: 'lonely', value: 4 - v.l!, date }
    ]);
    setSaved(true);
  };
  return (
    <main class="screen" data-testid="pb-checkin">
      <a class="backlink" href="#/inbox">‹ Inbox</a>
      <header class="screen-head">
        <h1>How You’ve Been</h1>
        <p>5 questions, once a month. Over the last 2 weeks, how often have you been bothered by:</p>
      </header>
      <section class="card fcard pbcard">
        {ITEMS.map(([k, q]) => (
          <fieldset class="pbq" key={k}>
            <legend>{q}</legend>
            <div class="pbopts">
              {OFTEN.map((t, i) => (
                <label key={t}>
                  <input type="radio" name={k} checked={v[k] === i} onChange={() => setV({ ...v, [k]: i })} data-testid={`pb-c-${k}-${i}`} />
                  <span>{t}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <fieldset class="pbq">
          <legend>How often do you feel lonely?</legend>
          <div class="pbopts">
            {LONELY.map((t, i) => (
              <label key={t}>
                <input type="radio" name="lonely" checked={v.l === i} onChange={() => setV({ ...v, l: i })} data-testid={`pb-c-l-${i}`} />
                <span>{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <section class="card fcard pbcard">
        <div class="pbline"><b>Counted without asking</b><span class="small">Your stress and your sleep.</span></div>
      </section>
      <button type="button" class="btn btn--primary" style="width:100%;margin-top:4px" disabled={!complete || saved} onClick={() => void save()} data-testid="pb-checkin-save">
        Save
      </button>
      <p class="small pbfoot" role={saved ? 'status' : undefined}>
        {saved ? 'Saved. ' : ''}No score is shown. If things feel hard, talk to someone you trust or to your doctor. Questions: PHQ-2 and GAD-2 (Pfizer, free to use) and the ONS loneliness question.
      </p>
    </main>
  );
}
