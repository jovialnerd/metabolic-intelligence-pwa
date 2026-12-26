import { feedPrefs } from '../setup/goals';
import { setup } from '../setup/setup';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import { dataVersion, getSetting, setSetting } from '../data/settings';
import { evaluate, feed, type CardState, type Fired, type InsightCard, type Point, type VascularInfo } from '../insights/engine';
import { DOMAINS, RULE_PACK_VERSION, RULES, SRC, type InsightId } from '../insights/rulepack';
import { STATE_WORD } from '../insights/words';
import { clockText } from '../markers/dates';
import { readingDay } from '../markers/reading';
import { history } from '../insights/history';
import { Spark, SRow } from './Spark';
import { useMarkerRows, useProfile, useSessions } from '../markers/data';
import { usualDiet } from '../markers/diet';
import { BP_GROUPS, bpGroup, VASC, type Est } from '../markers/vascular';
import { SKIN_ON, useSkin } from '../skin/data';
import { focusCards, loadFocus, saveFocus, type FocusCard } from '../today/focus';
import { TRAIN_INSIGHTS } from '../today/groups';
import { localDay } from '../ui/day';
import { Icon } from './TodayCards';
import { useTrainSettings } from './Train';
import { lazyPart } from '../app/lazy';
import { HeadIcon } from '../ui/head-icons';

// "Seen in your data": the day-pairs pattern, loaded with Day pairs' own chunk (1.10.0-alpha.48)
const SeenPattern = lazyPart(() => import('./Pairs').then((m) => m.SeenPattern));

/** Insight cards: Today's feed, a picked card in My Focus, Insights for you, a card's detail and the weekly review by domain. */

const FIRED_KEY = 'insights.fired';

export { STATE_WORD };

const ICONS: Record<InsightId, string> = {
  recovery: 'M3 12h4l3 8 4-16 3 8h4',
  feeldata: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM8.5 14.5c1 1.2 2.1 1.8 3.5 1.8s2.5-.6 3.5-1.8M9 9.5h.01M15 9.5h.01',
  sleeptime: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  sleepreg: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2',
  ortho: 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5',
  fitness: 'M14 4.5a1.5 1.5 0 1 0 0 .1M9 21l2.5-6-3-3 2.5-5 4 3h4M5 12l3-2',
  trainweek: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  matches: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 3c-2 3-2 6 0 9s2 6 0 9M3.5 9c3-1 6 0 8.5 3s5.5 4 8.5 3',
  jump: 'M12 3v12M7 8l5-5 5 5M5 21h14',
  matchday: 'M12 14l4-4M3.5 17a9 9 0 1 1 17 0',
  muscle: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 21a8 8 0 0 1 16 0',
  visceral: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z',
  bioage: 'M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9',
  glucose: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 3 2 3 4',
  lipids: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11zM9 14h6',
  crp: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 3 2 3 4M12 21v-4',
  bp: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z',
  pwv: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20zM7 12h2.5l1.5-2.5 2 4.5 1.5-2H17',
  vascular: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20zM12 10v3.5l2.5 1.5',
  skin: 'M12 3a7 8 0 1 0 0 16a7 8 0 1 0 0-16zM9.5 10h.01M14.5 10h.01M9.5 14.5c1.5 1 3.5 1 5 0'
};
const TONE: Record<string, string> = { recovery: 'tone-pulse', fitness: 'tone-teal', body: 'tone-teal', metabolic: 'icon--accent' };

export interface InsightsData {
  ready: boolean;
  cards: InsightCard[];
  shown: InsightCard[];
  held: InsightCard[];
  byId: (id: InsightId) => InsightCard | undefined;
}

/** Every card from your stored data and the Today feed (clinician first, 3 to work on, your best win). */
export function useInsights(): InsightsData {
  const rows = useMarkerRows();
  const sessions = useSessions();
  const profile = useProfile();
  const train = useTrainSettings();
  const [fired, setFired] = useState<Fired | null>(null);
  useEffect(() => {
    void getSetting<Fired>(FIRED_KEY, {}).then(setFired);
  }, [dataVersion.value]);
  const today = localDay();
  const skin = SKIN_ON ? useSkin() : null;
  const ready = rows !== null && profile !== null && train.ready && fired !== null && (!SKIN_ON || skin !== null);
  const out = useMemo(() => {
    if (!ready) return null;
    const diet = usualDiet(rows!);
    const input = { today, rows: rows!, sessions, profile: profile!, days: { week: train.week, matches: train.matches, dayFor: train.dayFor }, ...(diet.values.diet_protein !== undefined ? { proteinG: diet.values.diet_protein } : {}), ...(skin ? { skin } : {}) };
    const cards = evaluate(input);
    return { cards, ...feed(cards, fired!, today, 3, feedPrefs(setup.value)) };
  }, [ready, rows, sessions, profile, train, fired, today, skin, setup.value]);
  useEffect(() => {
    // Keep when each card fired and ended, so a card that just left "to be improved" can stay quiet for its cooldown.
    if (out && fired && JSON.stringify(out.fired) !== JSON.stringify(fired)) void setSetting(FIRED_KEY, out.fired);
  }, [out]);
  return {
    ready: out !== null,
    cards: out?.cards ?? [],
    shown: out?.shown ?? [],
    held: out?.held ?? [],
    byId: (id) => out?.cards.find((c) => c.id === id)
  };
}

export function StateChip({ state }: { state: CardState }) {
  return <span class={`ichip ichip--${state}`}>{STATE_WORD[state]}</span>;
}

function EvidenceLine({ id }: { id: InsightId }) {
  const r = RULES[id];
  return (
    <span class="ievidence">
      <span class="ievidence__tier">{r.evidence} evidence</span>
      {r.sources.map((s, i) => (
        <span key={s.url}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></span>
      ))}
    </span>
  );
}

const W = 300;

/** The card's picture: a line over your band, bars, two rows of dots, or a band scale. */
export function Trend({ c, h = 72 }: { c: InsightCard; h?: number }) {
  if (c.scale) {
    const { value, cuts, labels } = c.scale;
    const lo = cuts[0] - 25;
    const hi = cuts[1] + 25;
    const at = Math.max(2, Math.min(98, ((value - lo) / (hi - lo)) * 100));
    const w1 = ((cuts[0] - lo) / (hi - lo)) * 100;
    const w2 = ((cuts[1] - cuts[0]) / (hi - lo)) * 100;
    return (
      <span class="iscale" role="img" aria-label={`${c.value} ${c.unit}: ${labels[value >= cuts[1] ? 2 : value >= cuts[0] ? 1 : 0]}`}>
        <span class="iscale__bar" style={{ gridTemplateColumns: `${w1}fr ${w2}fr ${100 - w1 - w2}fr` }}>
          <span class="iscale__a" /><span class="iscale__b" /><span class="iscale__c" />
          <span class="iscale__mark" style={{ left: `${at}%` }} />
        </span>
        <span class="iscale__labels" style={{ gridTemplateColumns: `${w1}fr ${w2}fr ${100 - w1 - w2}fr` }}>
          {labels.map((l) => <span key={l}>{l}</span>)}
        </span>
      </span>
    );
  }
  if (c.bars && c.bars.length) {
    const max = Math.max(...c.bars.map((b) => b.v), 1);
    return (
      <span class="ibars" role="img" aria-label={`Weekly totals, oldest first: ${c.bars.map((b) => Math.round(b.v)).join(', ')}`}>
        {c.bars.map((b, i) => (
          <span key={b.date} class="ibars__col">
            <span class={`ibars__bar${i === c.bars!.length - 1 ? ' ibars__bar--now' : ''}`} style={{ height: `${Math.max(4, (b.v / max) * 96)}px` }} />
            <span class="ibars__label">{i === c.bars!.length - 1 ? 'This week' : shortDate(b.date)}</span>
          </span>
        ))}
      </span>
    );
  }
  if (c.series2 && c.series && c.series.length) return <Dots a={c.series} b={c.series2} />;
  const pts = c.series ?? [];
  if (pts.length < 2) return null;
  const vals = pts.map((p) => p.v).concat(c.band ?? []);
  const vmin = Math.min(...vals);
  const vmax = Math.max(...vals);
  const pad = (vmax - vmin) * 0.12 || 1;
  const y = (v: number) => 6 + ((vmax + pad - v) / (vmax - vmin + 2 * pad)) * (h - 12);
  const x = (i: number) => 6 + (i * (W - 12)) / (pts.length - 1);
  const last = pts[pts.length - 1]!;
  return (
    <svg class="itrend" role="img" aria-label={`${RULES[c.id].title}, ${pts.length} values from ${shortDate(pts[0]!.date)} to ${shortDate(last.date)}${c.bandLabel ? `; ${c.bandLabel}` : ''}`} viewBox={`0 0 ${W} ${h}`} width="100%" height={h} preserveAspectRatio="none">
      {c.band && <rect class="itrend__band" x="0" y={y(c.band[1]).toFixed(1)} width={W} height={Math.max(2, y(c.band[0]) - y(c.band[1])).toFixed(1)} rx="6" />}
      <polyline class="itrend__line" points={pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')} vector-effect="non-scaling-stroke" />
      <circle class="itrend__dot" cx={x(pts.length - 1).toFixed(1)} cy={y(last.v).toFixed(1)} r="4.5" />
    </svg>
  );
}

function Dots({ a, b }: { a: Point[]; b: Point[] }) {
  const row = (pts: Point[], cls: string, top: number) => {
    const m = pts.map((p) => p.v).sort((p, q) => p - q)[Math.floor(pts.length / 2)]!;
    return pts.map((p, i) => <circle key={p.date} class={cls} cx={(8 + (i * (W - 16)) / Math.max(1, pts.length - 1)).toFixed(1)} cy={(top + 15 + Math.max(-12, Math.min(12, (p.v - m) / 5))).toFixed(1)} r="4.5" />);
  };
  return (
    <span class="idots">
      <svg role="img" aria-label={`Bedtime and wake time for ${a.length} nights`} viewBox={`0 0 ${W} 80`} width="100%" height="80" preserveAspectRatio="none">
        <rect class="idots__lane" x="0" y="0" width={W} height="30" rx="6" />
        <rect class="idots__lane" x="0" y="48" width={W} height="30" rx="6" />
        {row(a, 'idots__bed', 0)}
        {row(b, 'idots__wake', 48)}
      </svg>
      <span class="idots__key"><i class="idots__k idots__k--bed" />Bedtime {clockText(Math.min(...a.map((p) => p.v)))}–{clockText(Math.max(...a.map((p) => p.v)))}<i class="idots__k idots__k--wake" />Wake {clockText(Math.min(...b.map((p) => p.v)))}–{clockText(Math.max(...b.map((p) => p.v)))}</span>
    </span>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (d: string) => (MONTHS[Number(d.slice(5, 7)) - 1] ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}` : d.slice(5, 10));

/**
 * The card's last single reading, the same line on the card in My Focus, in Insights for you and on its page
 * (1.10.0-alpha.27): "Last reading 49 ms · 14 Dec 2026". Where the big number above is that reading, the line
 * gives only its day.
 */
function LastReading({ c, big }: { c: InsightCard; big: boolean }) {
  if (!c.last) return null;
  const withValue = !(big && c.last.same);
  return (
    <span class="icard__last" data-testid={`last-${c.id}`}>
      Last reading{withValue ? <> <b>{c.last.text}</b></> : ''} · {readingDay(c.last.date)}
    </span>
  );
}

/** One insight card with its six parts: title and state, value and trend, why it matters, what to do, next check, data note. */
/** `focus` (My Focus): the data only, headline, value, trend and its source; the explanation and what to do stay in the detail. */
export function InsightCardView({ c, full = true, href, focus }: { c: InsightCard; full?: boolean; href?: string; focus?: boolean }) {
  const r = RULES[c.id];
  const body = (
    <>
      <span class="fcard__head">
        <span class="fcard__title"><Icon d={ICONS[c.id]} size={20} class={c.stale ? 'icon--muted' : TONE[r.domain]} />{r.title}</span>
        <StateChip state={c.state} />
      </span>
      <span class="icard__headline">{c.headline}</span>
      {c.value && (
        <span class="icard__value">
          <span class="fcard__big">{c.prefix && <small>{c.prefix} </small>}{c.value}<small> {c.unit}</small></span>
          {c.valueNote && <span class="small">{c.valueNote}</span>}
        </span>
      )}
      <LastReading c={c} big={!!c.value} />
      {!c.stale && <Trend c={c} />}
      {c.bandLabel && !c.stale && c.series && c.series.length > 1 && <span class="ikey"><i aria-hidden="true" />{c.bandLabel}</span>}
      {!focus && c.detail && <span class="icard__detail">{c.detail}</span>}
      {full && <span class="icard__why">Why it matters: {r.why}</span>}
      {full && <EvidenceLine id={c.id} />}
      {c.clinician && !focus && <span class="icard__clinician">{c.clinician}</span>}
      {c.actions.length > 0 && !focus && (full ? (
        <span class="icard__todo">
          <span class="eyebrow">What to do</span>
          <ol>{c.actions.map((a) => <li key={a}>{a}</li>)}</ol>
        </span>
      ) : <span class="icard__try">Try: {c.actions[0]}</span>)}
      {!focus && <span class="icard__foot"><span>Next check: <b>{c.nextCheck}</b></span></span>}
    </>
  );
  const cls = `card fcard icard${c.stale ? ' icard--stale' : ''}`;
  return href ? <a class={cls} href={href} data-testid={`insight-${c.id}`}>{body}</a> : <section class={cls} data-testid={`insight-${c.id}`}>{body}</section>;
}

const detailHref = (id: InsightId) => (id === 'skin' ? '#/markers/bioage/skin' : `#/today/insight/${id}`);

/** My Focus: the feed card, with up to 3 to work on and your best win. */
export function InsightFeedCard() {
  const d = useInsights();
  if (!d.ready) return <div class="card fcard fcard--wait" aria-busy="true" />;
  return (
    <section class="card fcard ifeed" data-testid="insight-feed">
      <span class="fcard__head">
        <span class="fcard__title"><Icon d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z" size={20} class="icon--sun" />Insights for You</span>
        <a class="fcard__more" href="#/today/insights" data-testid="insight-feed-all">{d.shown.length ? `See all ${d.shown.length} ›` : 'Open ›'}</a>
      </span>
      {d.shown.length === 0 ? (
        <span class="small">Nothing to report today</span>
      ) : (
        <ul class="ifeed__list">
          {d.shown.map((c) => (
            <li key={c.id}>
              <a href={detailHref(c.id)} class={`ifeed__row ifeed__row--${c.state}`} data-testid={`feed-${c.id}`}>
                <span class="ifeed__icon" aria-hidden="true"><Icon d={ICONS[c.id]} size={20} /></span>
                <span class="ifeed__text">
                  <span class="ifeed__state">{STATE_WORD[c.state]}</span>
                  <b>{RULES[c.id].title}</b>
                  <span class="small">{c.headline}</span>
                </span>
                <span class="ifeed__chev" aria-hidden="true">›</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "hs-CRP 0.8 mg/L" → the number large, the words around it small. */
function bigParts(text: string): { pre: string; v: string; post: string } {
  const m = /^(.*?)(\d+ h \d{2}|-?\d[\d.:/,]*)(.*)$/.exec(text);
  return m ? { pre: m[1]!.trim(), v: m[2]!.replace(/,$/, ''), post: m[3]!.replace(/^,/, '').trim() } : { pre: '', v: text, post: '' };
}

/**
 * A card you picked into My Focus (Phase 12, option B; 1.10.0-alpha.69): three rows. The head with its state; the
 * big value with the card's last readings beside it (src/insights/history.ts); one line, the headline and the
 * reading's day. The explanation and what to do stay on its page.
 */
export function InsightFocusCard({ id }: { id: FocusCard }) {
  const d = useInsights();
  const rows = useMarkerRows();
  const c = d.byId(id as InsightId);
  if (!d.ready) return <div class="card fcard fcard--wait" aria-busy="true" />;
  // a card that does not apply to this person (Match Day with no matches) draws nothing, on Home or in its group
  if (!c) return null;
  const hist = rows ? history(c.id, rows, c) : null;
  // the big number is what the card judges (a 7-day home average, a 4-week average…) where it has one, so the state
  // and the number agree; else the last reading, as the graph's newest dot. The day is always the last reading's.
  const big = c.value ? { pre: c.prefix ?? '', v: c.value, post: [c.unit, c.valueNote].filter(Boolean).join(', ') } : c.last ? bigParts(c.last.text) : null;
  const date = c.last?.date ?? c.latest;
  return (
    <a class={`card fcard icard icard--mini${c.stale ? ' icard--stale' : ''}`} href={detailHref(c.id)} data-testid={`insight-${c.id}`}>
      <span class="fcard__head">
        <span class="fcard__title"><Icon d={ICONS[c.id]} size={20} class={c.stale ? 'icon--muted' : TONE[RULES[c.id].domain]} />{RULES[c.id].title}</span>
        <StateChip state={c.state} />
      </span>
      {(big || hist) && (
        <span class="imini">
          {big ? <span class="imini__v" data-testid={`mini-${c.id}`}>{big.pre && <small>{big.pre}</small>}{big.pre && ' '}<b>{big.v}</b>{big.post && ' '}{big.post && <small>{big.post}</small>}</span> : <span />}
          {hist && <Spark h={hist} label={`${RULES[c.id].title}: the last ${hist.kind === 'dots' ? hist.bed.length : hist.pts.length} readings`} />}
        </span>
      )}
      <span class="imini__foot" data-testid={`last-${c.id}`}>{[c.headline, date ? readingDay(date) : ''].filter(Boolean).join(' · ')}</span>
    </a>
  );
}

function Back({ href, label }: { href: string; label: string }) {
  return (
    <header class="subhead">
      <a class="iconbtn" href={href} aria-label={label}><Icon d="M15 5l-7 7 7 7" size={22} /></a>
    </header>
  );
}

/** Today › Insights for you: the whole feed, clinician cards first. */
export function InsightsList() {
  const d = useInsights();
  const n = (s: CardState) => d.shown.filter((c) => c.state === s).length;
  const parts = [n('clinician') && `${n('clinician')} for your doctor`, n('improve') && `${n('improve')} to work on`, n('win') && `${n('win')} ${n('win') === 1 ? 'win' : 'wins'}`].filter(Boolean);
  return (
    <main class="screen" data-testid="insights-list">
      <Back href="#/today" label="Back to Home" />
      <h1 class="picktitle">Insights for you</h1>
      {d.ready && <p class="small">{parts.length ? parts.join(', ') : 'Nothing to report today'} · after the latest sync or import</p>}
      {d.shown.map((c) => <InsightCardView key={c.id} c={c} href={detailHref(c.id)} />)}
      {d.ready && (
        <p class="small">
          Clinician cards come first, then what to work on, then your best win. At most 3 cards to work on at a time; the rest
          {d.held.length ? ` (${d.held.length} now)` : ''} wait in the <a href="#/insights/cards">weekly review</a>.
        </p>
      )}
    </main>
  );
}

/** Today › Insights for you › one card: its trend, the signals it reads, what to do, the evidence, and Show in My Focus. */
export function InsightDetail() {
  // One component per card (1.10.0-alpha.28): moving from one card's page to another must not carry over the first
  // card's "Show in My Focus" state while the second one's loads, or a quick tap would act on the wrong state.
  return <DetailFor key={subparam.value} />;
}

function DetailFor({ cardId, back = '#/today/insights', backLabel = 'Back to Insights for you' }: { cardId?: InsightId; back?: string; backLabel?: string }) {
  const id = cardId ?? (subparam.value as InsightId);
  const d = useInsights();
  const [picked, setPicked] = useState<boolean>(focusCards.value.includes(id as FocusCard));
  useEffect(() => {
    void loadFocus().then((v) => setPicked(v.includes(id as FocusCard)));
  }, [id]);
  const r = RULES[id];
  if (!r) return <main class="screen"><Back href={back} label={backLabel} /><p class="card small">No such card.</p></main>;
  const c = d.byId(id);
  const toggle = async () => {
    const now = focusCards.value;
    await saveFocus(picked ? now.filter((x) => x !== id) : [...now, id as FocusCard]);
    setPicked(!picked);
  };
  return (
    <main class="screen" data-testid="insight-detail">
      <Back href={back} label={backLabel} />
      <h1 class="picktitle">{r.title}</h1>
      {c && (
        <>
          <p class="idetail__state"><StateChip state={c.state} /><span class="small">{c.headline}{c.since ? ` · since ${shortDate(c.since)}` : ''}{c.vascular ? ' · estimate' : ''}</span></p>
          {c.vascular && !c.stale ? <VascularParts c={c} v={c.vascular} /> : (c.series?.length || c.bars?.length || c.scale) && !c.stale ? (
            <section class="card fcard">
              <span class="fcard__head"><span class="fcard__title"><HeadIcon f="insight" />{c.value ? `${c.value} ${c.unit}` : r.title}</span>{c.valueNote && <span class="fcard__more">{c.valueNote}</span>}</span>
              <Trend c={c} h={110} />
              {c.bandLabel && <span class="ikey"><i aria-hidden="true" />{c.bandLabel}</span>}
            </section>
          ) : null}
          {!(c.vascular && !c.stale) && <section class="card fcard">
            <span class="fcard__title"><HeadIcon f="evidence" />What the Card Reads</span>
            <LastReading c={c} big={false} />
            {c.votes ? (
              <ul class="ivotes">
                {c.votes.map((v) => (
                  <li key={v.label}>
                    <span class={`ivotes__mark ivotes__mark--${v.ok === null ? 'none' : v.ok ? 'ok' : 'off'}`} aria-hidden="true" />
                    <span><b>{v.label}</b><span class="small">{v.value}{v.ok === null ? '' : v.ok ? ' · in your band' : ' · off your band'}</span></span>
                  </li>
                ))}
              </ul>
            ) : null}
            {c.detail && <span class="icard__detail">{c.detail}</span>}
            <span class="small">{r.sub}.</span>
          </section>}
          {(c.actions.length > 0 || c.clinician) && (
            <section class="card fcard">
              {c.clinician && <span class="icard__clinician">{c.clinician}</span>}
              {c.actions.length > 0 && <span class="icard__todo"><span class="eyebrow">What to do</span><ol>{c.actions.map((a) => <li key={a}>{a}</li>)}</ol></span>}
              <span class="icard__foot"><span>Next check: <b>{c.nextCheck}</b></span></span>
            </section>
          )}
          <section class="card fcard">
            <span class="fcard__title"><HeadIcon f="evidence" />Why It Matters</span>
            <span class="icard__why">{r.why}</span>
            <EvidenceLine id={id} />
            {id === 'bp' && <span class="small">For clinic readings, the 2025 AHA/ACC guideline’s stage 1 starts at 130/80, a band earlier than ESC.</span>}
            {id === 'vascular' && <span class="small">Not part of your biological age: PhenoAge, KDM and DEXA age come from labs and scans. Stiffness rising together with blood pressure is flagged on the <a href="#/today/insight/pwv">Arterial Stiffness</a> card.</span>}
            <a class="small" href={r.href}>Open the screen that holds this data ›</a>
          </section>
        </>
      )}
      {id === 'vascular' ? (
        <section class="card fcard" data-testid="vasc-in-focus">
          <span class="fcard__title"><HeadIcon f="setup" />In My Focus</span>
          <span class="small">Vascular age shows inside the Biological Age card, beside PhenoAge, KDM and DEXA, whenever that card is in My Focus.</span>
        </section>
      ) : <section class="card fcard">
        <label class="ipin">
          <span><b>Show in My Focus</b><span class="small">{picked ? 'In My Focus. It stays there in every state, and shows one quiet line when there is nothing to report.' : 'Not in My Focus. It still reaches you through Insights for you when it fires.'}</span></span>
          <input type="checkbox" checked={picked} onChange={() => void toggle()} data-testid="insight-pin" />
        </label>
      </section>}
    </main>
  );
}

const ageText = (e: Est) => String(Math.round(e.age));

/** The estimate on a line of ages: the scale-vs-clinic range shaded, the estimate as a ring, your calendar age as a tick. */
function RangeBar({ v }: { v: VascularInfo }) {
  const ages = [v.lo.age, v.hi.age, v.est.age, ...(v.calendar !== undefined ? [v.calendar] : [])];
  const a0 = Math.max(VASC.ageMin, Math.floor((Math.min(...ages) - 5) / 5) * 5);
  const a1 = Math.min(VASC.ageMax, Math.ceil((Math.max(...ages) + 5) / 5) * 5);
  const x = (a: number) => 8 + ((a - a0) / (a1 - a0)) * (W - 16);
  const label = `Estimate about ${ageText(v.est)}, could be ${ageText(v.lo)} to ${ageText(v.hi)}${v.calendar !== undefined ? `; your calendar age ${v.calendar}` : ''}`;
  return (
    <svg class="vrange" role="img" aria-label={label} viewBox={`0 0 ${W} 60`} width="100%">
      <rect class="vrange__track" x="8" y="20" width={W - 16} height="10" rx="5" />
      <rect class="vrange__band" x={x(v.lo.age).toFixed(1)} y="20" width={(x(v.hi.age) - x(v.lo.age)).toFixed(1)} height="10" rx="5" />
      {v.calendar !== undefined && <line class="vrange__you" x1={x(v.calendar).toFixed(1)} y1="12" x2={x(v.calendar).toFixed(1)} y2="38" />}
      {v.calendar !== undefined && <text class="vrange__youtext" x={(x(v.calendar) + 5).toFixed(1)} y="10">you, {v.calendar}</text>}
      <circle class="vrange__dot" cx={x(v.est.age).toFixed(1)} cy="25" r="7" />
      <text class="vrange__text" x={x(v.lo.age).toFixed(1)} y="54" text-anchor="middle">{ageText(v.lo)}</text>
      <text class="vrange__text" x={x(v.hi.age).toFixed(1)} y="54" text-anchor="middle">{ageText(v.hi)}</text>
      <text class="vrange__text vrange__text--est" x={x(v.est.age).toFixed(1)} y="54" text-anchor="middle">{ageText(v.est)}</text>
    </svg>
  );
}

/** The Vascular age detail: the estimate and its range, 12 months, how it is worked out, your blood pressure group, Withings' own number. */
function VascularParts({ c, v }: { c: InsightCard; v: VascularInfo }) {
  const g = bpGroup(v.bp.group);
  const i = BP_GROUPS.findIndex((x) => x.id === g.id);
  const rows = BP_GROUPS.slice(Math.max(0, Math.min(i - 1, BP_GROUPS.length - 3)), Math.max(0, Math.min(i - 1, BP_GROUPS.length - 3)) + 3);
  const pwv = `${v.pwv.toFixed(1)} m/s`;
  const est = (id: string) => v.byGroup.find((x) => x.id === id)!.est;
  return (
    <>
      <section class="card fcard" data-testid="vasc-estimate">
        <span class="fcard__head"><span class="fcard__title"><HeadIcon f="heart" />Your Estimate</span><span class="fcard__more">4-week average</span></span>
        <span class="icard__value">
          <span class="fcard__big"><small>{c.prefix} </small>{c.value}<small> y</small></span>
          {v.calendar !== undefined && <span class="small">you’re {v.calendar}</span>}
        </span>
        <RangeBar v={v} />
        <span class="small">For about 2 in 3 people the clinic test lands within {VASC.scaleSd.toFixed(1)} m/s of the scale. Here that spans {ageText(v.lo)} to {ageText(v.hi)}, so read the number as a rough place and the trend as the signal.</span>
      </section>
      {c.series && c.series.length > 1 && (
        <section class="card fcard" data-testid="vasc-trend">
          <span class="fcard__head"><span class="fcard__title"><HeadIcon f="time" />Last 12 Months</span><span class="fcard__more">4-week average</span></span>
          <Trend c={c} h={110} />
          {c.bandLabel && <span class="ikey"><i aria-hidden="true" />{c.bandLabel}</span>}
          <span class="small">PWV {pwv} from {v.n} {v.n === 1 ? 'reading' : 'readings'} in the 4 weeks to {shortDate(v.last)}. A change shows only when the estimate leaves your usual range.</span>
        </section>
      )}
      <section class="card fcard">
        <span class="icard__todo">
          <span class="eyebrow">How it’s worked out</span>
          <ol>
            <li>Your pulse wave velocity, 4-week average: <span class="nowrap">{pwv}</span>.</li>
            <li>Your blood pressure group from the cuff, 12-month home average: {g.label.toLowerCase()}, {v.bp.sys}/{v.bp.dia} ({v.bp.n} readings).</li>
            <li>The age at which healthy people in that group average <span class="nowrap">{pwv}</span>: {ageText(v.est)}.</li>
          </ol>
        </span>
        <span class="ievidence"><span class="ievidence__tier">Strong evidence</span><a href={SRC.pwvRef.url} target="_blank" rel="noopener noreferrer">RVAS 2010 reference values</a></span>
      </section>
      <section class="card fcard" data-testid="vasc-group">
        <span class="fcard__head"><span class="fcard__title"><HeadIcon f="heart" />Blood Pressure Group</span><span class="ichip ichip--clinician">{g.label}</span></span>
        <span class="small">The same {pwv} reads differently in each group:</span>
        <table class="vgroups">
          <caption class="sr-only">Vascular age for {pwv} by blood pressure group</caption>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} class={x.id === g.id ? 'vgroups__you' : undefined} aria-current={x.id === g.id ? 'true' : undefined}>
                <th scope="row"><b>{x.label}{x.id === g.id ? ' · you' : ''}</b><span class="small">{x.range}</span></th>
                <td>{est(x.id).clamp < 0 ? 'under ' : est(x.id).clamp > 0 ? 'over ' : ''}{ageText(est(x.id))} y</td>
              </tr>
            ))}
          </tbody>
        </table>
        {v.recent && (
          <span class="small" data-testid="vasc-recent">Your last 90 days average {v.recent.sys}/{v.recent.dia} ({v.recent.n} readings): {bpGroup(v.recent.group).label.toLowerCase()}. If that holds, the estimate will read about {ageText(v.recent.est)}.</span>
        )}
        <span class="small">If your 12-month average moves group, the estimate moves with it. Lower blood pressure reads older here only because you are then compared with people whose arteries are softer. Home readings go in the clinic groups as they are.</span>
      </section>
      {v.withings && (
        <section class="card fcard" data-testid="vasc-withings">
          <span class="fcard__head"><span class="fcard__title"><HeadIcon f="heart" />Withings’ Own Estimate</span><b class="nowrap">{Math.round(v.withings.value)} y</b></span>
          <span class="small">Withings compares you with its own reference group, and its method is not published beyond one sentence (<a href={SRC.bruno.url} target="_blank" rel="noopener noreferrer">Bruno 2022</a>). The gap comes from the reference, not from your readings. Latest {shortDate(v.withings.date)}.</span>
        </section>
      )}
    </>
  );
}

/** Markers › Bio-age: the Vascular age card, below the methods, as an estimate beside biological age. */
export function VascularBioAge() {
  const d = useInsights();
  const c = d.byId('vascular');
  return (
    <section class="vbio" data-testid="bioage-vascular">
      <h2 class="eyebrow">Beside Your Biological Age</h2>
      <p class="small">An estimate beside your biological age, not part of it.</p>
      {c ? <InsightCardView c={c} full={false} href="#/markers/bioage/vascular" /> : <div class="card fcard fcard--wait" aria-busy="true" />}
      <p class="small note">Vascular age: the age at which healthy people with your blood pressure have your pulse wave velocity, from the European reference values (<a href={SRC.pwvRef.url} target="_blank" rel="noopener noreferrer">RVAS 2010</a>). The scale measures heart to feet, standing, and differs from the clinic test (<a href={SRC.campo.url} target="_blank" rel="noopener noreferrer">Campo 2017</a>).</p>
    </section>
  );
}

/** Markers › Bio-age, staging: the Skin card under "From your home devices", beside Vascular age. Opens its detail. */
export function SkinBioAge() {
  const d = useInsights();
  const c = d.byId('skin');
  return (
    <section class="vbio" data-testid="bioage-skin">
      {c ? <InsightCardView c={c} full={false} href="#/markers/bioage/skin" /> : <div class="card fcard fcard--wait" aria-busy="true" />}
      <p class="small note">Skin: your weekly face photo against your own baseline, reporting only changes larger than your repeat-photo noise. No age: an estimate shows only if it passes its test.</p>
    </section>
  );
}

/** Markers › Bio-age › Vascular age: the card's detail, with Back to Bio-age. */
export function VascularDetail() {
  return <DetailFor cardId="vascular" back="#/markers/bioage" backLabel="Back to Bio-age" />;
}

/** Weekly review › Cards: every insight card by domain, the pattern seen in your data (day pairs), and cards waiting for data. */
export function InsightsByDomain() {
  const d = useInsights();
  if (!d.ready) return null;
  return (
    <div class="idomains" data-testid="insights-by-domain">
      {DOMAINS.map((dom) => (
        <section class="card fcard" key={dom.id} data-testid={`domain-${dom.id}`}>
          <h2 class="fcard__title"><HeadIcon f="insight" />{dom.label}</h2>
          <ul class="ifeed__list">
            {d.cards.filter((c) => RULES[c.id].domain === dom.id).map((c) => (
              <li key={c.id}>
                <a href={detailHref(c.id)} class="ifeed__row ifeed__row--plain" data-testid={`row-${c.id}`}>
                  <span class="ifeed__text"><b>{RULES[c.id].title}</b><span class="small">{c.headline}</span></span>
                  <StateChip state={c.state} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <SeenPattern />
      <p class="small">Steady cards have nothing new to report. The pattern is the one Day pairs show: your last 14 mornings, the best 5 against the other 9. Rule pack {RULE_PACK_VERSION}.</p>
    </div>
  );
}

/**
 * Plan › Training › Week (Nova, 24 December; 1.10.0-alpha.70): the training insight cards, Training Week, Match
 * Exposure and Match Day, live with Train rather than in a Home group. Only those that apply are drawn.
 */
export function TrainInsights() {
  const d = useInsights();
  if (!d.ready) return null;
  const ids = TRAIN_INSIGHTS.filter((id) => d.byId(id as InsightId));
  if (!ids.length) return null;
  return (
    <section style={{ display: 'contents' }} data-testid="train-insights">
      <h2 class="eyebrow tabhead"><HeadIcon f="insight" />Your Training Cards</h2>
      {ids.map((id) => <InsightFocusCard key={id} id={id} />)}
    </section>
  );
}

/** The Health card's rows, in the order of the boards (171–172). */
const HEALTH_ROWS: InsightId[] = ['bp', 'pwv', 'lipids', 'glucose', 'crp'];

/** A reading's day, without the year when it is this year's ("21 Dec"). */
const rowDay = (d: string) => (d.slice(0, 4) === localDay().slice(0, 4) ? readingDay(d).replace(/ \d{4}$/, '') : readingDay(d));

/**
 * The Health card (Phase 13, boards 171–172; Nova, 24 December; 1.10.0-alpha.71): five rows, each that card's own
 * judgement: Blood Pressure, Arterial Stiffness, Lipids, Glucose Control, Inflammation. A row has the state as a dot
 * and a word, the reading's day, the value the card judges (as on its own card) and its last 8 readings; it opens
 * the card's page. No verdict or score for the five together. The head opens Home › Health.
 */
export function HealthCard() {
  const d = useInsights();
  const rows = useMarkerRows();
  if (!d.ready) return <div class="card fcard fcard--wait" aria-busy="true" />;
  const cards = HEALTH_ROWS.map((id) => d.byId(id)).filter((c): c is InsightCard => !!c);
  return (
    <section class="card fcard srows" data-testid="health-card" aria-labelledby="hc-h">
      <span class="fcard__head">
        <h2 class="fcard__title" id="hc-h"><Icon d={ICONS.lipids} size={20} class={TONE.metabolic} />Health</h2>
        <a class="fcard__more" href="#/today/group/health" aria-label="Home › Health" data-testid="health-card-open">›</a>
      </span>
      {cards.length === 0 && <span class="small">No readings yet for blood pressure, arterial stiffness or labs.</span>}
      {cards.map((c) => {
        const big = c.value ? { v: c.value, u: c.unit ?? '' } : c.last ? (({ v, post }) => ({ v, u: post }))(bigParts(c.last.text)) : null;
        const date = c.last?.date ?? c.latest;
        const note = [STATE_WORD[c.state], date ? rowDay(date) : ''].filter(Boolean).join(' · ');
        return (
          <SRow
            key={c.id}
            testid={`health-${c.id}`}
            name={RULES[c.id].title}
            note={note}
            dot={c.state}
            {...(big ? { value: big.v, unit: big.u } : {})}
            hist={rows ? history(c.id, rows, c) : null}
            href={detailHref(c.id)}
          />
        );
      })}
    </section>
  );
}
