import { CHECK_ITEMS, HARD_EFFORT, hm, ITEM_LABEL, STATUS_WORD, type Briefing, type NightSignal } from '../today/status';
import { noted } from '../today/symptoms';
import { rangeText } from '../today/baseline';
import { BriefingCard, type TodayData } from './TodayCards';
import { useEvening } from './evening-hook';
import './why.css';
import { HeadIcon } from '../ui/head-icons';

/**
 * Why this status (design board 104, 1.10.0-alpha.37), in the Briefing tab: each signal against your usual, with a
 * tick on the ones that set today's status; HRV over 4 weeks; the rule; and your feeling, which is never overruled.
 * Every sentence is a template filled with your numbers.
 */

const r0 = (v: number) => Math.round(v);
const rng = (s: NightSignal) => (s.range ? rangeText(s.range) : '');

interface Row {
  key: string;
  label: string;
  value: string;
  line: string;
  on: boolean;
}

function nightLine(s: NightSignal, what: string): string {
  if (s.state === 'none') return 'Needs readings on 3 of the last 7 nights.';
  if (s.state === 'building') return `Your range builds from 14 nights in the 60 days before this week: ${s.nBase} so far.`;
  const base = `Your range comes from the ${s.nBase} nights before this week${s.provisional ? '; provisional until 28' : ''}.`;
  if (s.id === 'hrv') {
    if (s.state === 'under') return `Under your usual range. ${base}`;
    if (s.state === 'over') return `Above your usual range. ${base}`;
    return `${s.better ? 'Inside your usual range, at or above its middle.' : 'Inside your usual range.'} ${base}`;
  }
  if (s.worse) return `Above your usual two nights running. ${base}`;
  if (s.watch) return `Above your usual over 7 days. Watched; it counts once it holds 2 nights running.`;
  return `${s.state === 'under' ? 'Below' : 'Inside'} your usual ${what}. ${base}`;
}

function rows(b: Briefing, symptoms: readonly string[]): Row[] {
  const on = (k: string) => b.reasons.includes(k as never) || (b.status === 'primed' && k !== 'sleep');
  const c = b.checkin;
  const said = c.items.map((x) => `${ITEM_LABEL[x.id].toLowerCase()} ${x.v}`).join(', ').replace(/^./, (m) => m.toUpperCase());
  const checkLine =
    c.state === 'none' ? 'Not done this morning.'
    : c.state === 'building' ? `Your usual builds over 5 mornings: ${c.days} so far.`
    : c.state === 'below' ? `${said}: further below your usual than your normal day-to-day spread.`
    : c.state === 'soft' ? `${said}: under your usual, within your normal spread, so a note only.`
    : c.state === 'above' ? `${said}: above your usual.`
    : `${said}: your usual.`;
  const e = b.effort;
  const effLine =
    e.state === 'none' ? 'Rate each workout from 0 to 10 to add this signal.'
    : e.state === 'high' ? `Efforts ${e.last2[1]} and ${e.last2[0]}, back to back${e.usual !== null ? `, against your usual ${r0(e.usual)}` : ''}.`
    : e.last2[0] === null ? 'No rated workout yesterday.'
    : `Effort ${e.last2[0]} yesterday${e.usual !== null ? `; your usual is ${r0(e.usual)}` : ''}. Hard days count from ${HARD_EFFORT}, two in a row.`;
  const out: Row[] = [];
  if (b.watch) out.push({ key: 'hrv', label: 'HRV · 7-day average', value: b.hrv.v7 !== undefined ? `${r0(b.hrv.v7)} ms${b.hrv.range ? ` · ${rng(b.hrv)}` : ''}` : '–', line: nightLine(b.hrv, 'range'), on: on('hrv') && b.hrv.range !== undefined });
  out.push({ key: 'checkin', label: 'Morning check-in', value: c.state === 'soft' ? 'note' : c.lead ? `${ITEM_LABEL[c.lead.id]} ${c.lead.v}` : '–', line: checkLine, on: on('checkin') });
  out.push({ key: 'effort', label: 'Session effort · last 2 days', value: e.state === 'none' ? '–' : e.last2.map((x) => (x === null ? 'rest' : x)).reverse().join(', '), line: effLine, on: on('effort') && e.state !== 'none' });
  if (b.watch) {
    out.push({ key: 'pulse', label: 'Resting pulse · 7-day', value: b.pulse.v7 !== undefined ? `${r0(b.pulse.v7)}${b.pulse.range ? ` · ${rng(b.pulse)}` : ''}` : '–', line: nightLine(b.pulse, 'range'), on: on('pulse') && b.pulse.range !== undefined });
    out.push({ key: 'sleep', label: 'Sleep · 7-day', value: b.sleep.v7 !== undefined ? hm(b.sleep.v7) : '–', line: `${b.sleep.usual !== undefined ? `Your usual ${hm(b.sleep.usual)}. ` : ''}Sleep alone doesn’t change the status.`, on: false });
    const last = b.hrv.nights.find((x) => x.date === b.day);
    out.push({ key: 'night', label: 'Last night alone', value: 'not used', line: last ? `HRV ${r0(last.v)} ms. One night is noisy: it counts only through the 7-day average.` : 'Counts only through the 7-day average.', on: false });
  }
  if (b.unwell) out.push({ key: 'unwell', label: 'Feeling unwell', value: 'noted', line: `You noted ${noted(symptoms) || 'feeling unwell'}. An easy day only, and never Primed.`, on: b.reasons.includes('unwell') });
  return out;
}

/** HRV over 4 weeks: single nights as dots, the 7-day average as a line, your usual range shaded. */
function HrvChart({ s }: { s: NightSignal }) {
  const W = 320, H = 120, P = 8;
  const pts = [...s.nights.map((x) => x.v), ...s.trend.map((x) => x.v), ...(s.range ? [s.range.lo, s.range.hi] : [])];
  if (s.nights.length < 2) return null;
  const lo = Math.min(...pts), hi = Math.max(...pts), pad = (hi - lo) * 0.1 || 1;
  const first = s.nights[0]!.date;
  const span = Math.max(1, (Date.parse(`${s.nights[s.nights.length - 1]!.date}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / 86_400_000);
  const x = (d: string) => P + ((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / 86_400_000 / span) * (W - 2 * P);
  const y = (v: number) => H - P - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - 2 * P);
  const line = s.trend.filter((t) => t.date >= first).map((t) => `${x(t.date).toFixed(1)},${y(t.v).toFixed(1)}`).join(' ');
  const now = s.v7 !== undefined ? `Today the 7-day average is ${r0(s.v7)} ms.` : '';
  return (
    <svg class="why__chart" role="img" viewBox={`0 0 ${W} ${H}`} aria-label={`HRV over four weeks: dots are nights, the line is the 7-day average${s.range ? `, the band is your usual range ${rng(s)} ms` : ''}. ${now}`} data-testid="why-chart">
      {s.range && <rect class="why__band" x={P} width={W - 2 * P} y={y(s.range.hi)} height={Math.max(1, y(s.range.lo) - y(s.range.hi))} />}
      {s.nights.map((n) => <circle key={n.date} class="why__dot" cx={x(n.date).toFixed(1)} cy={y(n.v).toFixed(1)} r="2.6" />)}
      {line && <polyline class="why__line" points={line} fill="none" />}
    </svg>
  );
}

export function WhyStatus({ data }: { data: TodayData }) {
  const b = data.b;
  if (b.pause) return null;
  const title = !b.status ? 'No Status Yet' : b.status === 'recover' ? 'Two Signals Agree' : b.status === 'primed' ? 'Every Signal at or Above Your Usual' : 'No Two Signals Agree';
  return (
    <>
      <section class="card fcard" data-testid="why" aria-labelledby="why-h">
        {/* Board 104: the screen's own heading says "Why Steady" and where it comes from, so the card names the finding. */}
        <h2 class="fcard__title" id="why-h"><HeadIcon f="insight" />{title}</h2>
        <div class="why__rows">
          {rows(b, data.m.symptoms ?? []).map((r) => (
            <div key={r.key} class={`why__row${r.on ? ' why__row--on' : ''}`} data-testid={`why-${r.key}`}>
              <span class="why__tick" aria-hidden="true">{r.on ? '✓' : '·'}</span>
              <b>{r.label}{r.on && <span class="visually-hidden"> (counts today)</span>}</b>
              <span class="why__v">{r.value}</span>
              <span class="small">{r.line}</span>
            </div>
          ))}
        </div>
      </section>
      {b.watch && b.hrv.nights.length > 1 && (
        <section class="card fcard">
          <span class="fcard__head"><span class="fcard__title"><HeadIcon f="heart" />HRV, 4 Weeks</span><span class="fcard__more">ms</span></span>
          <HrvChart s={b.hrv} />
          <span class="why__key small"><i class="why__key-l" />7-day average <i class="why__key-d" />Single nights {b.hrv.range && <><i class="why__key-b" />Your usual range</>}</span>
        </section>
      )}
      <section class="card fcard" data-testid="why-rule">
        <span class="fcard__title"><HeadIcon f="evidence" />The Rule, Every Morning</span>
        <ul class="plain small">
          <li><b>Recover:</b> two separate signals below your usual at once: 7-day HRV under your range with a low check-in; efforts of {HARD_EFFORT} or more two days running with a low check-in; or feeling unwell with night heart rate above your range two nights running.</li>
          <li><b>Steady:</b> anything else. The default.</li>
          <li><b>Primed:</b> your check-in at or above your usual, every other signal at or better than its middle, and no guardrail.</li>
          <li><b>A note:</b> one soft signal or one bad night: a note, never a change.</li>
        </ul>
        <span class="small">Your usual: the 60 days before this week for night signals (from 14 nights), the last 28 days for the check-in ({CHECK_ITEMS.length} questions, from 5 mornings). One device at a time.</span>
      </section>
      <section class="card fcard">
        <span class="fcard__title"><HeadIcon f="insight" />Your Feeling Counts</span>
        <span class="small">Feel better than this? Say so: your check-in is part of the status, and your note goes into any summary you share when you tick it.</span>
        <span class="btnrow">
          <a class="btn btn--small btn--soft" href="#/today/checkin" data-testid="why-feel">I Feel Better Than This</a>
          <a class="btn btn--small btn--outline" href="#/today/checkin/note" data-testid="why-note">Add a Note</a>
        </span>
      </section>
      <p class="small">A wellness summary from your own data, not a medical assessment.</p>
    </>
  );
}

/**
 * Today › Briefing › Why this status (board 104), a screen of its own since navigation build 2 (1.10.0-alpha.42):
 * each signal against your range, four weeks of HRV, the rule and your say. In the evening, when Today So Far holds
 * the top of Today, the morning briefing itself comes first here.
 */
export function WhyScreen({ data }: { data: TodayData }) {
  const ev = useEvening();
  const b = data.b;
  const h1 = b.pause ? 'Today Is Paused' : b.status ? `Why ${STATUS_WORD[b.status]}` : 'No Status Yet';
  return (
    <section data-testid="why-screen">
      <h1 class="picktitle" data-testid="why-h1">{h1}</h1>
      <p class="small" style={{ margin: '4px 0 12px' }}>
        {b.status ? 'Set from your 7-day trends and this morning’s check-in.' : b.pause ? 'You noted something that needs a person first.' : 'Your status comes with this morning’s check-in.'}
      </p>
      {(ev || b.pause || !b.status) && <BriefingCard data={data} />}
      <WhyStatus data={data} />
    </section>
  );
}
