import { useEffect, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import { loadGlycation, type GlycationState } from '../glycation/load';
import type { GlycationPack } from '../glycation/types';
import {
  lookHere,
  mapText,
  shortText,
  stageGroups,
  stageWhat,
  stageWord,
  STAGES,
  stepParts,
  supplementLine,
  tally,
  type Stage,
  type Word
} from '../glycation/view';
import { scoreInput } from '../lifestyle/engine';
import { usePlaybook, type PlaybookState } from '../lifestyle/use';
import { HeadIcon } from '../ui/head-icons';
import { useInsights } from './InsightCards';
import { SubHead } from './MainHead';
import { SkinAbout, SkinReading, skinRows, useSignals, yearsOn } from './SkinAge';
import type { MarkerLog } from '../data/db';
import { useMarkerRows, useProfile } from '../markers/data';
import type { Profile } from '../markers/profile';
import { buildUpWord } from '../signals/view';
import type { SignalsPack } from '../signals/types';
import { localDay } from '../ui/day';
import './glycation.css';

/**
 * The Glycation Map (Phase 14, boards 173–174; Nova, 24–25 December; 1.10.0-alpha.73): the workbook's Glycation
 * Pathway in Home › Health. Your two lines (blood sugar, 28a; AGE exposure, 28b) as the Playbook's engine gives them,
 * the five stages with your word for each, and what was checked at each stage. A map, not a score: nothing here
 * changes the Playbook. Staging only (the lifestyle and glycation packs). Everything is worked out on the phone.
 */

const PATH_ICON = 'M6 3.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM18 15.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM6 8.5V12a4 4 0 0 0 4 4h5.5';
function PathIcon() {
  return (
    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path d={PATH_ICON} />
    </svg>
  );
}

const DOT: Record<Word, string> = { Good: 'good', Watch: 'watch', Act: 'act', 'Clinician first': 'clin', 'No data': 'none', 'Track only': 'none' };
function St({ w, testid }: { w: Word; testid?: string }) {
  return <span class="gm-st" data-testid={testid} data-word={w}><i class={`gm-dot gm-dot--${DOT[w]}`} aria-hidden="true" />{w}</span>;
}

/** How each number reads on the map. Inputs the app does not have yet say so instead of "not entered". */
const NUM: Record<string, { label: string; unit: string; dp: number; missing?: string }> = {
  whtr: { label: 'Waist-to-height ratio', unit: '', dp: 2 },
  sleep: { label: 'Sleep per night', unit: 'h', dp: 1 },
  pss: { label: 'Stress (PSS-10)', unit: 'points', dp: 0, missing: 'not in the app yet' },
  a1c: { label: 'HbA1c', unit: '%', dp: 1 },
  fpg: { label: 'Fasting glucose', unit: 'mmol/L', dp: 1 },
  tg: { label: 'Triglycerides', unit: 'mmol/L', dp: 1 },
  smoke: { label: 'Tobacco', unit: 'days a week', dp: 0 },
  vape: { label: 'Vaping', unit: 'days a week', dp: 0 },
  upf: { label: 'Ultra-processed food', unit: '% of energy', dp: 0 },
  egfr: { label: 'eGFR', unit: 'mL/min', dp: 0 },
  uacr: { label: 'Urine albumin', unit: 'mg/g', dp: 0, missing: 'not in the app yet' },
  crp: { label: 'hs-CRP', unit: 'mg/L', dp: 1 },
  sbp: { label: 'Blood pressure, home average', unit: 'mmHg', dp: 0, missing: 'not enough home readings this week' },
  saf: { label: 'Skin AGE reading', unit: 'AU', dp: 1, missing: 'comes in a later build' }
};

const WORDS: Word[] = ['Good', 'Watch', 'Act', 'Clinician first'];

interface MapData {
  pack: GlycationPack;
  pb: Extract<PlaybookState, { status: 'ready' }>;
  scores: Record<string, number | null>;
  values: Record<string, number | undefined>;
  /** The Blood Pressure card's 7-day home average, as it shows it ("114/69"), when it has one. */
  bpText: string | null;
  under18: boolean;
  /** Stage 4: the skin AGE reading's word (1.10.0-alpha.75), and what it needs to be drawn. */
  buildUp: Word;
  signals: SignalsPack | null;
  skin: MarkerLog[];
  profile: Profile | null;
}

type MapState = { status: 'loading' } | { status: 'none' } | { status: 'error'; message: string } | { status: 'safety' } | { status: 'ready'; d: MapData };

/**
 * The Playbook's run on this phone's data, the glycation pack, and the Blood Pressure card's home average for stage 5
 * (Nova, 25 December: use the home average), scored by the workbook's own cut-offs for that input.
 */
function useMap(): MapState {
  const pb = usePlaybook();
  const ins = useInsights();
  const sig = useSignals();
  const skin = skinRows(useMarkerRows());
  const profile = useProfile();
  const [g, setG] = useState<GlycationState | null>(null);
  useEffect(() => {
    let live = true;
    void loadGlycation().then((s) => live && setG(s));
    return () => {
      live = false;
    };
  }, []);
  if (pb.status === 'none' || g?.status === 'none') return { status: 'none' };
  if (pb.status === 'error') return { status: 'error', message: pb.message };
  if (g?.status === 'error') return { status: 'error', message: g.message };
  if (pb.status === 'safety') return { status: 'safety' };
  if (pb.status !== 'ready' || !g || g.status !== 'ready' || !ins.ready || !sig) return { status: 'loading' };
  const bp = ins.byId('bp');
  const m = bp && bp.state !== 'waiting' && bp.value ? /^(\d+)\/(\d+)$/.exec(bp.value) : null;
  const age = pb.inputs.inputs.age;
  const values: Record<string, number | undefined> = { ...pb.inputs.inputs.values };
  const scores: Record<string, number | null> = { ...pb.result.scores };
  if (m) {
    values.sbp = Number(m[1]);
    scores.sbp = scoreInput(pb.pack, 'sbp', values.sbp, age);
  }
  const sp = sig.status === 'ready' ? sig.pack : null;
  const last = skin[skin.length - 1];
  const buildUp = buildUpWord(sp, last?.value ?? null, last ? yearsOn(profile, last.date.slice(0, 10)) : null);
  return { status: 'ready', d: { pack: g.pack, pb, scores, values, bpText: m ? m[0] : null, under18: age !== null && age < 18, buildUp, signals: sp, skin, profile } };
}

const fmt = (v: number, dp: number) => (dp ? v.toFixed(dp) : String(Math.round(v)));

function Num({ id, d }: { id: string; d: MapData }) {
  const n = NUM[id]!;
  const v = d.values[id];
  const s = d.scores[id];
  const shown = id === 'sbp' && d.bpText ? d.bpText : v === undefined ? null : fmt(v, n.dp);
  return (
    <span class="gm-num" data-testid={`gm-num-${id}`}>
      <span>{n.label}</span>
      {shown === null ? <span class="gm-num__none">{n.missing ?? 'not entered'}</span> : <span class="gm-num__v">{shown} <small>{n.unit}</small></span>}
      <span class="gm-num__w">{shown !== null && typeof s === 'number' && <><i class={`gm-dot gm-dot--${DOT[WORDS[Math.min(3, s)]!]}`} aria-hidden="true" />{WORDS[Math.min(3, s)]}</>}</span>
    </span>
  );
}

function Steps({ lines, testid }: { lines: readonly string[]; testid: string }) {
  return (
    <ol class="gm-steps" data-testid={testid}>
      {lines.map((l, k) => {
        const p = stepParts(l);
        return (
          <li key={l}>
            <span class="n" aria-hidden="true">{k + 1}</span>
            <span>{p.name}{p.note && <small>{p.note}</small>}</span>
            {p.grade && <span class={`gm-g gm-g--${p.grade}`} aria-label={`Grade ${p.grade}`}>{p.grade}</span>}
          </li>
        );
      })}
    </ol>
  );
}

const line = (d: MapData, part: '28a' | '28b') => d.pb.result.glycation.find((x) => x.part === part);
const asWord = (s: string | undefined): Word => ((['Good', 'Watch', 'Act', 'Clinician first'] as const).find((w) => w === s) ?? 'No data');
const words = (d: MapData) => STAGES.map((st) => ({ st, word: stageWord(st, d.scores, d.buildUp) }));

/** Home › Health's card (board 173): your two lines and Look here first; it opens the map. */
export function GlycationCard() {
  const s = useMap();
  if (s.status === 'none') return null;
  if (s.status === 'loading') return <div class="card fcard fcard--wait" aria-busy="true" />;
  return (
    <section class="card fcard" data-testid="glycation-card" aria-labelledby="gm-card-h">
      <span class="fcard__head">
        <h2 class="fcard__title" id="gm-card-h"><PathIcon />Glycation Map</h2>
        <a class="fcard__more" href="#/today/glycation" aria-label="Open the Glycation Map" data-testid="glycation-open">›</a>
      </span>
      <span class="gm-sub">How AGEs build up, and what slows them</span>
      {s.status === 'error' && <span class="small" role="alert">{s.message}</span>}
      {s.status === 'safety' && <span class="small">Your two lines come with your Playbook. <a href="#/you/safety">Answer the safety check ›</a></span>}
      {s.status === 'ready' && (
        <>
          <span class="gm-line" data-testid="gm-card-28a"><b>Blood-sugar control</b><St w={asWord(line(s.d, '28a')?.status)} /></span>
          <span class="gm-line" data-testid="gm-card-28b"><b>AGE exposure</b><St w={asWord(line(s.d, '28b')?.status)} /></span>
          <span class="gm-note" data-testid="gm-card-look">Look here first: {lookHere(words(s.d)).replace(/^./, (c) => c.toLowerCase())}</span>
        </>
      )}
    </section>
  );
}

function Wait({ s, back, crumb }: { s: MapState; back: string; crumb: string }) {
  return (
    <main class="screen screen--today group" aria-busy={s.status === 'loading'}>
      <SubHead back={back} crumb={crumb} />
      {s.status === 'none' && <p class="small">The Glycation Map is not in this build.</p>}
      {s.status === 'error' && <p class="small" role="alert">{s.message}</p>}
      {s.status === 'safety' && <p class="small">The map reads your Playbook. <a href="#/you/safety">Answer the safety check first ›</a></p>}
    </main>
  );
}

/** The map (#/today/glycation; boards 173–174, screens 2 and 3). */
export function GlycationMap() {
  const s = useMap();
  if (s.status !== 'ready') return <Wait s={s} back="#/today/group/health" crumb="Home › Health" />;
  const d = s.d;
  const p = d.pack.pathway;
  const a = line(d, '28a');
  const b = line(d, '28b');
  const intro = mapText(p.intro).split(/(?<=\.)\s(?=This is a map)/);
  const under18 = shortText(d.pack, 'Under 18');
  const ws = words(d);
  return (
    <main class="screen screen--today group" data-testid="glycation-map">
      <SubHead back="#/today/group/health" crumb="Home › Health" label="Health" />
      <h1 class="group__t">Glycation Map</h1>
      <p class="gm-intro" data-testid="gm-intro">{intro[0]}</p>
      {intro[1] && <span class="gm-pill" data-testid="gm-not-score">{intro[1].replace(/\.$/, '')}</span>}

      <section class="card fcard" data-testid="gm-lines" aria-labelledby="gm-lines-h">
        <span class="fcard__head"><h2 class="fcard__title" id="gm-lines-h"><HeadIcon f="actions" />Your two lines</h2></span>
        <div class="gm-h"><h3>Blood-sugar control</h3><St w={asWord(a?.status)} testid="gm-28a" /></div>
        <span class="gm-nums">{a?.status !== undefined && ['a1c', 'fpg'].map((id) => <Num key={id} id={id} d={d} />)}</span>
        {d.under18 ? <p class="gm-food" data-testid="gm-under18"><b>Under 18</b>{under18}</p> : a && a.steps.length > 0 && <><span class="gm-sub">What acts here, from your Playbook</span><Steps lines={a.steps} testid="gm-28a-steps" /></>}
        <div class="gm-h"><h3>AGE exposure</h3><St w={asWord(b?.status)} testid="gm-28b" /></div>
        <span class="gm-nums">{['smoke', 'vape', 'upf', 'egfr', 'uacr'].map((id) => <Num key={id} id={id} d={d} />)}</span>
        {!d.under18 && b && b.steps.length > 0 && <><span class="gm-sub">What acts here</span><Steps lines={b.steps} testid="gm-28b-steps" /></>}
        {b?.food && <p class="gm-food" data-testid="gm-food"><b>Food</b>{b.food}</p>}
        <span class="gm-note">A better HbA1c is not proof of fewer AGEs, and the reverse.</span>
      </section>

      <section class="card fcard" data-testid="gm-look" aria-labelledby="gm-look-h">
        <span class="fcard__head"><h2 class="fcard__title" id="gm-look-h"><HeadIcon f="top" />Look here first</h2></span>
        <span data-testid="gm-look-text">{lookHere(ws)}</span>
        <span class="gm-note">A pointer, not a diagnosis.</span>
      </section>

      <section class="card fcard" data-testid="gm-stages" aria-labelledby="gm-stages-h">
        <span class="fcard__head"><h2 class="fcard__title" id="gm-stages-h"><PathIcon />The five stages</h2></span>
        <div class="gm-path">
          <span class="gm-rail" aria-hidden="true" />
          {ws.map(({ st, word }) => {
            const ps = d.pack.pathway.stages[st.n]!;
            const t = tally(d.pack, st);
            return (
              <a key={st.n} class="gm-stage" href={`#/today/glycation/${st.n}`} data-testid={`gm-stage-${st.n}`}>
                <span class={`gm-node${st.n === 0 ? ' gm-node--d' : ''}`} aria-hidden="true">{st.n === 0 ? '' : st.n}</span>
                <span>
                  <b>{st.name}</b>
                  <span class="gm-sub gm-clamp">{stageWhat(ps.what, true)}</span>
                  <span class="gm-meta" data-testid={`gm-tally-${st.n}`}>{t.checked} steps checked: {t.held}</span>
                </span>
                <St w={word} testid={`gm-word-${st.n}`} />
              </a>
            );
          })}
        </div>
      </section>

      <Shown pack={d.pack} />

      <section class="card fcard" data-testid="gm-care" aria-labelledby="gm-care-h">
        <span class="fcard__head"><h2 class="fcard__title" id="gm-care-h"><HeadIcon f="safety" />Take care</h2></span>
        {d.under18 && <p class="gm-care">{under18}</p>}
        <p class="gm-care">{shortText(d.pack, 'Pregnant, ill or frail')}</p>
      </section>
    </main>
  );
}

/** "Supported (B+, in food)\n7 sources" as its parts. */
function verdictParts(v: string): { verdict: string; grade: string | null; basis: string; sources: string } {
  const [head = '', sources = ''] = v.split('\n');
  const m = /^(.*?) \(([A-D])[^,)]*(?:, ([^)]*))?\)/.exec(head);
  return { verdict: m ? m[1]! : head, grade: m ? m[2]! : null, basis: m?.[3] ?? '', sources };
}

function Shown({ pack }: { pack: GlycationPack }) {
  const p = pack.pathway;
  const row = (s: (typeof p.proved)[number]) => {
    const v = verdictParts(s.verdict);
    return (
      <span class="gm-m" key={s.step}>
        <span>{mapText(s.step)}<small>{[v.verdict + (v.basis ? `, ${v.basis}` : ''), v.sources].filter(Boolean).join(' · ')}</small></span>
        {v.grade && <span class={`gm-g gm-g--${v.grade}`} aria-label={`Grade ${v.grade}`}>{v.grade}</span>}
      </span>
    );
  };
  const mixed = p.mixed.filter((s) => mapText(s.step));
  return (
    <section class="card fcard gm-shown" data-testid="gm-shown" aria-labelledby="gm-shown-h">
      <span class="fcard__head"><h2 class="fcard__title" id="gm-shown-h"><HeadIcon f="evidence" />What has been shown</h2></span>
      <div data-testid="gm-proved">{p.proved.map(row)}</div>
      {mixed.length > 0 && (
        <details class="gm-more" data-testid="gm-mixed">
          <summary>{mixed.length} more, mixed or no clear effect</summary>
          {mixed.map(row)}
        </details>
      )}
      <h3>Supplements and superfoods</h3>
      <p data-testid="gm-supplements">{shortText(pack, 'Supplements and superfoods')}</p>
      <h3>What nobody has shown</h3>
      <p data-testid="gm-nobody">{shortText(pack, 'What nobody has shown')}</p>
      <h3>What to do</h3>
      <p data-testid="gm-todo">{shortText(pack, 'What to do')}</p>
    </section>
  );
}

/** One stage (#/today/glycation/<0–5>; boards 173–174, screen 4). */
export function GlycationStage() {
  const s = useMap();
  const st: Stage | undefined = STAGES[Number(subparam.value)];
  if (s.status !== 'ready' || !st) return <Wait s={s.status === 'ready' ? { status: 'none' } : s} back="#/today/glycation" crumb="Glycation Map" />;
  const d = s.d;
  const ps = d.pack.pathway.stages[st.n]!;
  const { groups, supplements } = stageGroups(d.pack, st);
  const row = (m: (typeof supplements)[number]) => (
    <span class="gm-m" key={m.id} data-testid={`gm-method-${m.id}`}>
      <span>{mapText(m.method).split(':')[0]}<small>{[m.verdict, m.sources !== null ? `${m.sources} source${m.sources === 1 ? '' : 's'}` : '', mapText(m.where)].filter(Boolean).join(' · ')}</small></span>
      {m.grade && <span class={`gm-g gm-g--${m.grade}`} aria-label={`Grade ${m.grade}`}>{m.grade}</span>}
    </span>
  );
  return (
    <main class="screen screen--today group" data-testid={`gm-stage-page-${st.n}`}>
      <SubHead back="#/today/glycation" crumb={st.n === 0 ? 'Glycation Map › Drivers' : `Glycation Map › Stage ${st.n}`} label="Glycation Map" />
      <h1 class="group__t">{st.name}</h1>
      <p class="gm-intro" data-testid="gm-stage-what">{stageWhat(ps.what)}</p>

      {st.n === 4 && d.signals ? (
        // the skin AGE reading (Phase 16, board 177 screen 2; 1.10.0-alpha.75)
        <SkinReading sp={d.signals} rows={d.skin} profile={d.profile} stage={d.buildUp === 'Track only' || d.buildUp === 'Good' || d.buildUp === 'Watch' ? d.buildUp : 'No data'} />
      ) : (
        <section class="card fcard" data-testid="gm-stage-nums" aria-labelledby="gm-sn-h">
          <span class="fcard__head"><h2 class="fcard__title" id="gm-sn-h"><HeadIcon f="actions" />Your numbers</h2><St w={stageWord(st, d.scores, d.buildUp)} testid="gm-stage-word" /></span>
          <span class="gm-nums">{st.inputs.map((id) => <Num key={id} id={id} d={d} />)}</span>
        </section>
      )}

      <section class="card fcard" data-testid="gm-acts" aria-labelledby="gm-acts-h">
        <span class="fcard__head"><h2 class="fcard__title" id="gm-acts-h"><HeadIcon f="evidence" />What acts here</h2></span>
        {groups.map((g) => (
          <div key={g.title} data-testid={`gm-group-${g.title.split(' ')[0]!.toLowerCase()}`}>
            <span class="gm-grp">{g.title}</span>
            {g.held.map(row)}
            {g.rest.length > 0 && (
              <details class="gm-more">
                <summary>{g.held.length ? `${g.rest.length} more: ${g.restText}` : `${g.rest.length} checked: ${g.restText}`}</summary>
                {g.rest.map(row)}
              </details>
            )}
          </div>
        ))}
        <span class="gm-grp">Supplements</span>
        <p class="gm-none" data-testid="gm-stage-supplements">{supplementLine(ps.items)}</p>
        {supplements.length > 0 && (
          <details class="gm-more">
            <summary>{supplements.length} checked</summary>
            {supplements.map(row)}
          </details>
        )}
      </section>

      <div class="gm-two">
        <div data-testid="gm-stage-fast"><b>How fast</b>{mapText(ps.howFast)}</div>
        <div data-testid="gm-stage-notshown"><b>Not shown</b>{mapText(ps.notShown)}</div>
      </div>
      {st.n === 4 && d.signals && <SkinAbout sp={d.signals} age={yearsOn(d.profile, localDay())} />}
    </main>
  );
}
