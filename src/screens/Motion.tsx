import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { SleepStage } from '../data/db';
import { setup } from '../setup/setup';
import {
  backTo,
  bySport,
  clock,
  dayMonth,
  dayName,
  dayPulse,
  dayStrip,
  firstDay,
  fiveMinute,
  fmt,
  hm,
  hmShort,
  km1,
  lastEight,
  leadOf,
  liveWorkouts,
  monthAt,
  monthFrom,
  monthLabel,
  nounOf,
  pulseScale,
  shareCardOf,
  shortDay,
  startMonth,
  startWeek,
  usualOf,
  vsKm,
  vsPeak,
  weekAt,
  weekSpan,
  workoutKcal,
  type DayStrip,
  type MonthMotion as MonthMotionT,
  type SportRow,
  type StripWorkout,
  type WeekMotion as WeekMotionT
} from '../today/motion';
import { addDays } from '../train/plan';
import { sportName } from '../train/workouts';
import { SubHead } from './MainHead';
import { tick } from '../today/haptics';
import { InfoButton, InfoRow } from '../ui/InfoSheet';
import { watchHands, type Hands } from '../ui/hands';
import { useMotion, type MotionData } from './motion-data';
import { drawShareCard, shareOrSave } from './share-card';
import { Icon, ICON } from './TodayCards';
import './motion.css';

/**
 * Daily activity from Health Connect (Phase 7, revised 21 December; 1.10.0-alpha.51): Today in Motion on Today, the
 * week, the month (119) and By Sport (120). In 1.10.0-alpha.52 Today became the 24-hour dial (board 127) and the week a
 * chart of plain bars from the average to the peak, the heart above each bar (boards 122, 123), both chosen on 21 December. A workout with distance shows its kilometres;
 * one without shows its peak heart rate. Every number comes from src/today/motion.ts over the same rows, so the screens
 * agree. Where Health Connect has nothing, the screens show nothing rather than an estimate.
 */

const P = {
  route: 'M4 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 19h7.5a3.5 3.5 0 0 0 0-7h-6a3.5 3.5 0 0 1 0-7H16',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20zM7 12h2.5l1.5-2.5 2 4.5 1.5-2H17',
  flame: 'M12 2c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.6.3 1.6 1.2 2.6 2.4 2.6C11 7.5 11 4.5 12 2z',
  run: 'M14.5 3.2a1.7 1.7 0 1 0 .01 0M8.5 9.5l4.2-1.6 3.1 3.6 3.2.6M12.7 7.9 10.6 13M10.6 13l3.2 3.1-1 4.9M10.6 13l-3 4.2H4.5',
  sync: 'M20 11a8 8 0 0 0-14.3-4.9M4 4.5V9h4.5M4 13a8 8 0 0 0 14.3 4.9M20 19.5V15h-4.5',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  bars: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  check: 'M5 12.5l4.5 4.5L19 7',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  share: 'M12 15V3M7.5 7.5 12 3l4.5 4.5M5 13v7h14v-7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7'
};
/** A filled heart, for the week's peak-heart-rate days. */
const HEART_FILL = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7C19.5 15.9 12 20.5 12 20.5z';

const SPORT_HREF = '#/today/sport';
const INPUTS_HREF = '#/markers/inputs';

/** Who wrote the workouts: "Polar Flow". */
function counterName(source: string): string {
  if (source === 'polar') return 'Polar Flow';
  if (source === 'withings') return 'Withings';
  if (source.startsWith('com.fitbit.')) return 'Fitbit';
  return 'your watch app';
}

/** "Health Connect · Polar Flow · synced today 12:40". */
function Source({ d, cur = true }: { d: MotionData; cur?: boolean }) {
  const newest = liveWorkouts(d.sessions).at(-1);
  const who = newest ? counterName(newest.source) : null;
  let when = '';
  if (d.synced) {
    const t = new Date(d.synced);
    const day = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    when = `synced ${day === d.today ? 'today' : shortDay(day)} ${clock(t.getHours() * 60 + t.getMinutes())}`;
  }
  // no source words on the card (Nova, 24 December; 1.10.0-alpha.67): when it last synced, and nothing without a sync
  void who;
  if (!when) return null;
  return (
    <p class="mo-src" data-testid={cur ? 'mo-src' : undefined}>
      <Icon d={P.sync} size={14} />
      {when.charAt(0).toUpperCase() + when.slice(1)}
    </p>
  );
}

const hasWatch = () => !!setup.value?.has?.includes('watch');

// ---------------------------------------------------------------- swiping between days, weeks and months (1.10.0-alpha.53)

/** Move by `delta` days, weeks or months: one step scrolls there, a jump (back to today) lands at once. */
type Go = (delta: number) => void;

/**
 * A row of pages, one in view: the period before, this one and the one after (never past today). Swiping snaps to a
 * page; where it lands becomes the period in view, and the row re-centres on it with nothing moving. The arrows in
 * each card's header do the same without a swipe, and the new period is read out. Only the page in view can be reached
 * by keyboard or screen reader; its height sets the row's.
 */
function Pager({ name, offset, min, onLand, label, render }: { name: string; offset: number; min: number; onLand: (o: number) => void; label: (o: number) => string; render: (o: number, cur: boolean, go: Go) => ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const pages = [offset - 1, offset, offset + 1].filter((o) => o >= min && o <= 0);
  const cur = pages.indexOf(offset);
  const now = useRef({ pages, offset, onLand });
  now.current = { pages, offset, onLand };
  const hands = useRef<Hands | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const page = el.children[cur] as HTMLElement | undefined;
    if (!page) return;
    el.scrollLeft = page.offsetLeft;
    const fit = () => (el.style.height = `${page.offsetHeight}px`);
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(page);
    // turning the phone changes the width: stay on the page in view
    const stay = () => (el.scrollLeft = page.offsetLeft);
    window.addEventListener('resize', stay);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', stay);
    };
  }, [offset, pages.length]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let wait = 0;
    const h = (hands.current = watchHands(el));
    const land = () => {
      const { pages: p, offset: o, onLand: f } = now.current;
      // a move the person did not make (1.10.0-alpha.55): back to the page in view, no change
      if (!h.recent()) {
        const page = el.children[p.indexOf(o)] as HTMLElement | undefined;
        if (page && Math.abs(el.scrollLeft - page.offsetLeft) > 1) el.scrollLeft = page.offsetLeft;
        return;
      }
      // the page whose left edge rests on the row's: only once a swipe has settled exactly on one
      const left = el.getBoundingClientRect().left;
      let at = -1;
      let gap = Infinity;
      Array.from(el.children).forEach((c, i) => {
        const g = Math.abs(c.getBoundingClientRect().left - left);
        if (g < gap) [gap, at] = [g, i];
      });
      const to = gap <= 2 ? p[at] : undefined;
      if (to !== undefined && to !== o) {
        tick();
        f(to);
      }
    };
    const scrolled = () => {
      clearTimeout(wait);
      wait = window.setTimeout(land, 150);
    };
    // where the browser has it, scrollend tells when a swipe has settled; elsewhere, a pause in scrolling does
    const ends = 'onscrollend' in window;
    if (ends) el.addEventListener('scrollend', land);
    else el.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      el.removeEventListener('scrollend', land);
      el.removeEventListener('scroll', scrolled);
      clearTimeout(wait);
      h.stop();
    };
  }, []);
  const go: Go = (delta) => {
    const to = Math.max(min, Math.min(0, offset + delta));
    if (to === offset) return;
    const el = ref.current;
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el || still || Math.abs(to - offset) !== 1) onLand(to);
    else {
      hands.current?.mark();
      el.scrollTo({ left: (el.children[pages.indexOf(to)] as HTMLElement).offsetLeft, behavior: 'smooth' });
    }
  };
  return (
    <div class="mo-swipe">
      <div class="mo-pager" ref={ref} data-testid={`${name}-pager`}>
        {pages.map((o, i) => (
          <div key={o} class="mo-page" {...(i === cur ? { 'data-cur': '' } : { inert: true, 'aria-hidden': 'true' })}>
            {render(o, i === cur, go)}
          </div>
        ))}
      </div>
      <p class="sr-only" aria-live="polite" data-testid={`${name}-said`}>{label(offset)}</p>
    </div>
  );
}

/** The card header's period with an arrow on each side: earlier on the left, later on the right. */
function Nav({ cur, label, older, newer, go, what }: { cur: boolean; label: string; older: boolean; newer: boolean; go: Go; what: string }) {
  return (
    <span class="mo-nav">
      <button type="button" class="mo-nav__b" aria-label={`Earlier ${what}`} disabled={!older} onClick={() => go(-1)} data-testid={cur ? 'mo-prev' : undefined}>
        <Icon d={P.left} size={16} />
      </button>
      <span class="small" data-testid={cur ? 'mo-when' : undefined}>{label}</span>
      <button type="button" class="mo-nav__b" aria-label={`Later ${what}`} disabled={!newer} onClick={() => go(1)} data-testid={cur ? 'mo-next' : undefined}>
        <Icon d={P.right} size={16} />
      </button>
    </span>
  );
}

/** The week the share screen draws: the one in view when Share was tapped. */
const shareWeek = signal<number | null>(null);

// ---------------------------------------------------------------- the 24-hour dial (board 127, chosen 21 December)

const C = 170;
const R_SLEEP = 84;
const R_WORK = 106;
const R_SPIKE = 114;
/** The bezel round the rings, with a tick each hour (1.10.0-alpha.55, board 135). */
const R_BEZEL = 126;
const f1 = (v: number) => v.toFixed(1);
/** Minutes from midnight to a point on the dial: midnight at the top, clockwise. */
const pt = (m: number, r: number): [number, number] => {
  const a = (m / 1440) * 2 * Math.PI - Math.PI / 2;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
};
function arc(a: number, b: number, r: number): string {
  const end = Math.min(b, a + 1439.5);
  const [x0, y0] = pt(a, r);
  const [x1, y1] = pt(end, r);
  return `M${f1(x0)} ${f1(y0)}A${r} ${r} 0 ${end - a > 720 ? 1 : 0} 1 ${f1(x1)} ${f1(y1)}`;
}
/** A spike's length for a heart rate: longer for a higher rate, kept inside the card. */
const spike = (b: number) => Math.min(36, Math.max(2, (b - 70) * 0.3));

type Box = readonly [number, number, number, number];
const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Where the peak's number goes beside its heart: outward, above, below, then inward. The first place that stays on the
 * card and touches neither a spike nor the heart wins; failing all, the first on the card (its halo keeps it readable).
 */
export function peakLabel(hx: number, hy: number, wide: number, keepOff: readonly Box[]): { x: number; y: number; a: 'start' | 'middle' | 'end' } {
  const out: 'start' | 'end' = hx >= C ? 'start' : 'end';
  const inn: 'start' | 'end' = out === 'start' ? 'end' : 'start';
  const mid = Math.min(338 - wide / 2, Math.max(2 + wide / 2, hx));
  const tries = [
    { x: out === 'start' ? hx + 9 : hx - 9, y: hy + 4, a: out },
    { x: mid, y: hy - 10, a: 'middle' as const },
    { x: mid, y: hy + 19, a: 'middle' as const },
    { x: inn === 'start' ? hx + 9 : hx - 9, y: hy + 4, a: inn }
  ];
  const box = (t: (typeof tries)[number]): Box => {
    const x1 = t.a === 'start' ? t.x : t.a === 'end' ? t.x - wide : t.x - wide / 2;
    return [x1, t.y - 10, x1 + wide, t.y + 2];
  };
  const onCard = (b: Box) => b[0] >= 2 && b[2] <= 338 && b[1] >= 0 && b[3] <= 340;
  const heart: Box = [hx - 7, hy - 7, hx + 7, hy + 7];
  return tries.find((t) => onCard(box(t)) && ![heart, ...keepOff].some((k) => hits(box(t), k))) ?? tries.find((t) => onCard(box(t))) ?? tries[1]!;
}

/** The night's blocks, merged across gaps of a few minutes, for the spoken description. */
function sleepSpans(strip: DayStrip): [number, number][] {
  const out: [number, number][] = [];
  for (const s of [...strip.sleep].sort((a, b) => a.from - b.from)) {
    const last = out.at(-1);
    if (last && s.from - last[1] <= 15) last[1] = Math.max(last[1], s.to);
    else out.push([s.from, s.to]);
  }
  return out;
}

function dialLabel(strip: DayStrip, now: number, empty: boolean): string {
  if (empty) return 'Today: no workouts or sleep in Health Connect.';
  const parts: string[] = [];
  const spans = sleepSpans(strip);
  if (spans.length) parts.push(`Asleep ${spans.map(([a, b]) => (a <= 0 ? `until ${clock(b)}` : `${clock(a)} to ${clock(b)}`)).join(' and ')}`);
  for (const w of strip.workouts) parts.push(`${w.name} ${clock(w.from)} to ${clock(w.to)}${w.km !== null ? `, ${km1(w.km)} km` : ''}${w.hrMax !== undefined && w.hr.length > 1 ? `, heart rate peaking at ${w.hrMax}` : ''}`);
  return `Today as a 24-hour dial, up to ${clock(now)}. ${parts.length ? `${parts.join('; ')}.` : 'No sleep or workout stored yet.'}`;
}

interface Center { big: string; unit: string; sub: string }

function Dial({ strip, now, center, empty, cur }: { strip: DayStrip; now: number; center: Center; empty: boolean; cur: boolean }) {
  const t = (id: string) => (cur ? id : undefined);
  const top = strip.workouts.filter((w) => w.hrMax !== undefined && w.hr.length > 1).reduce<StripWorkout | null>((a, w) => (!a || w.hrMax! > a.hrMax! ? w : a), null);
  const bigSize = center.big.length > 5 ? 28 : 34;
  return (
    <div class="mo-dial" role="img" aria-label={dialLabel(strip, now, empty)} data-testid={t('mo-dial')}>
      <svg viewBox="0 0 340 340" aria-hidden="true">
        <defs>
          <pattern id="mo-later" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" x2="0" y1="0" y2="6" class="later-ln" stroke-width="2.2" />
          </pattern>
        </defs>
        <circle class="bezel" cx={C} cy={C} r={R_BEZEL} />
        {Array.from({ length: 24 }, (_, h) => {
          const [x0, y0] = pt(h * 60, R_BEZEL - (h % 6 ? 5 : 9));
          const [x1, y1] = pt(h * 60, R_BEZEL);
          return <line key={`t${h}`} class={h % 6 ? 'btk' : 'btk btk--6'} x1={f1(x0)} y1={f1(y0)} x2={f1(x1)} y2={f1(y1)} />;
        })}
        <circle class="trk" cx={C} cy={C} r={R_SLEEP} />
        <circle class="trk" cx={C} cy={C} r={R_WORK} />
        {!empty && now < 1440 && <path class="arc later" d={arc(now, 1440, R_WORK)} data-testid={t('mo-later')} />}
        {strip.sleep.map((s, i) => <path key={`s${i}`} class={`arc st-${s.stage}`} d={arc(s.from, Math.max(s.to, s.from + 1), R_SLEEP)} data-stage={s.stage} />)}
        {strip.workouts.map((w, i) => {
          const five = fiveMinute(w.hr);
          const pk = w.hr.length > 1 && w.peakAt !== null && w.hrMax !== undefined ? w.hr.find(([t]) => t === w.peakAt) : undefined;
          return (
            <g key={`w${i}`} data-testid={t('mo-dial-w')}>
              <path class="arc wk mo-glow" d={arc(w.from, Math.max(w.to, w.from + 4), R_WORK)} />
              {five.map(([t, b]) => {
                const [x0, y0] = pt(t + 2.5, R_SPIKE);
                const [x1, y1] = pt(t + 2.5, R_SPIKE + spike(b));
                return <line key={t} class="spk" x1={f1(x0)} y1={f1(y0)} x2={f1(x1)} y2={f1(y1)} />;
              })}
              {pk && (() => {
                const reach = R_SPIKE + spike(Math.max(...five.map(([, b]) => b)));
                const [hx, hy] = pt(pk[0], reach + 10);
                const label = w === top ? String(w.hrMax) : '';
                // every spike of the day, as a box with a pixel to spare
                const spikes: Box[] = strip.workouts.flatMap((v) => fiveMinute(v.hr).map(([t, b]) => {
                  const [x0, y0] = pt(t + 2.5, R_SPIKE);
                  const [x1, y1] = pt(t + 2.5, R_SPIKE + spike(b));
                  return [Math.min(x0, x1) - 1.5, Math.min(y0, y1) - 1.5, Math.max(x0, x1) + 1.5, Math.max(y0, y1) + 1.5] as Box;
                }));
                const place = label ? peakLabel(hx, hy, label.length * 7.6, spikes) : null;
                return (
                  <>
                    <path class="hrt mo-glow" transform={`translate(${f1(hx - 7)} ${f1(hy - 7)}) scale(${(14 / 24).toFixed(3)})`} d={HEART_FILL} />
                    {place && <text class="pk" x={f1(place.x)} y={f1(place.y)} text-anchor={place.a} data-testid={t('mo-peak')}>{label}</text>}
                  </>
                );
              })()}
            </g>
          );
        })}
        {!empty && now < 1440 && (() => {
          const [x0, y0] = pt(now, 74);
          const [x1, y1] = pt(now, R_WORK + 9);
          return (
            <g data-testid={t('mo-now')}>
              <line class="hand" x1={f1(x0)} y1={f1(y0)} x2={f1(x1)} y2={f1(y1)} />
              <circle class="hand-dot" cx={f1(x1)} cy={f1(y1)} r={3.8} />
            </g>
          );
        })()}
        {[0, 6, 12, 18].map((h) => {
          const [x, y] = pt(h * 60, 66);
          return <text key={h} class="ax" x={f1(x)} y={f1(y + 3.5)} text-anchor="middle">{String(h).padStart(2, '0')}</text>;
        })}
        <text class="dbig" x={C} y={C + 6} text-anchor="middle" style={`font-size:${bigSize}px`} data-testid={t('mo-big')}>
          {center.big}
          {center.unit && <tspan class="du" dx="3">{center.unit}</tspan>}
        </text>
        <text class="dsub" x={C} y={C + 28} text-anchor="middle" {...(center.sub.length > 22 ? { textLength: 136, lengthAdjust: 'spacingAndGlyphs' } : {})} data-testid={t('mo-sub')}>{center.sub}</text>
      </svg>
    </div>
  );
}

/** A thin bar in parts, for the tiles. */
function Split({ parts }: { parts: [number, string][] }) {
  const all = parts.reduce((a, [v]) => a + v, 0);
  let x = 0;
  return (
    <svg class="mo-mini" viewBox="0 0 100 8" aria-hidden="true" preserveAspectRatio="none">
      {all > 0 && parts.map(([v, cls], i) => {
        const w = (v / all) * 100;
        const r = <rect key={i} class={cls} x={f1(x)} y="0" width={f1(Math.max(0.6, w - 1.5))} height="8" rx="3" />;
        x += w;
        return r;
      })}
    </svg>
  );
}

/** Average to peak heart rate, on 60–200 bpm. */
function Range({ avg, peak }: { avg: number; peak: number }) {
  const x = (b: number) => Math.max(0, Math.min(100, ((b - 60) / 140) * 100));
  return (
    <svg class="mo-mini" viewBox="0 0 100 10" aria-hidden="true" preserveAspectRatio="none">
      <rect class="rt" x="0" y="3" width="100" height="4" rx="2" />
      <rect class="wk-f" x={f1(x(avg))} y="2" width={f1(Math.max(1.5, x(peak) - x(avg)))} height="6" rx="2" />
    </svg>
  );
}

function T3({ big, sub, off, testid, children }: { big: string; sub: string; off?: boolean; testid: string | undefined; children?: preact.ComponentChildren }) {
  return (
    <div class={`mo-t3${off ? ' mo-t3--off' : ''}`} data-testid={testid}>
      <b>{big}</b>
      <span>{sub}</span>
      {children}
    </div>
  );
}

/** Today in Motion's ⓘ (1.10.0-alpha.55, board 136): the dial's legend, moved off the card. */
function DialInfo() {
  return (
    <InfoButton label="What the dial shows" title="What the dial shows" testid="mo-info">
      <ul class="info-list">
        <InfoRow mark={<svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" class="mo-k-o" /><circle cx="12" cy="12" r="5" class="mo-k-i" /></svg>} name="The 24 hours">Midnight at the top, noon at the bottom. The hand is now; the hatched part is still to come.</InfoRow>
        <InfoRow mark={<i class="mo-k-hr" />} name="Outer ring: workouts">Each workout as an arc, its heart rate as spikes, one for every five minutes, longer for higher. The heart marks the day’s peak.</InfoRow>
        <InfoRow mark={<i class="mo-k-st"><b class="st-d" /><b class="st-l" /><b class="st-r" /><b class="st-w" /></i>} name="Inner ring: the night">The night before the day, by stage: deep, light, REM and awake, the same colours as the bar under “asleep”.</InfoRow>
        <InfoRow mark={<b class="mo-k-mid">km</b>} name="The middle">The day’s distance; where no workout has one, the highest heart rate and its sport.</InfoRow>
        <InfoRow mark={<Icon d={P.heart} size={16} class="mo-k-pill" />} name="Your usual">Against your own earlier workouts of the same sport.</InfoRow>
      </ul>
      <p class="info-note">From Health Connect, synced when the app opens. Swipe the card, or use its arrows, for the days before.</p>
    </InfoButton>
  );
}

/** One day as a 24-hour dial, then three numbers: today so far (board 127), or an earlier day after a swipe. */
function DayCard({ d, date, off, cur, go, min, watch, recent }: { d: MotionData; date: string; off: number; cur: boolean; go: Go; min: number; watch: boolean; recent: boolean }) {
  const isToday = date === d.today;
  const t = (id: string) => (cur ? id : undefined);
  const strip = dayStrip(date, d.stages, d.bed, d.wake, d.sessions, d.curves);
  const ws = strip.workouts;
  const live = liveWorkouts(d.sessions);
  const lead = leadOf(ws);
  const none = !isToday ? 'No workout that day' : watch || recent ? 'No workout yet today' : 'Comes with a watch';
  const asleep = d.asleep.get(date);
  const bed = d.bed.get(date);
  const wake = d.wake.get(date);
  const lastNight = isToday ? 'asleep last night' : 'asleep the night before';
  const mins = ws.reduce((a, w) => a + w.minutes, 0);
  const empty = !strip.sleep.length && !ws.length && !(watch || recent);
  const center: Center = lead?.kind === 'km'
    ? { big: km1(lead.km), unit: 'km', sub: lead.count > 1 ? `${lead.count} workouts with distance` : lead.sport.name }
    : lead?.kind === 'peak'
      ? { big: String(lead.bpm), unit: 'bpm', sub: `Peak · ${lead.sport.name}` }
      : ws.length
        ? { big: hm(mins), unit: '', sub: ws.length === 1 ? ws[0]!.name : `${ws.length} workouts` }
        : asleep !== undefined
          ? { big: hm(asleep / 60), unit: '', sub: lastNight }
          : { big: '—', unit: '', sub: none };
  const pill = lead?.kind === 'km'
    ? vsKm(lead.sport.km!, lead.sport.name, usualOf(live, lead.sport.kind, date, 'km'))
    : lead?.kind === 'peak'
      ? vsPeak(lead.bpm, usualOf(live, lead.sport.kind, date, 'peak'))
      : ws.length
        ? 'No distance or heart rate with this workout'
        : none;
  const k = workoutKcal(ws);
  const the = ws.length === 1 ? 'the workout' : 'the workouts';
  // the night that ended this morning, by stage, for the sleep tile
  const night = strip.sleep.filter((s) => s.from < 720);
  const byStage = (['d', 'l', 'r', 'w'] as SleepStage[]).map((st) => [night.filter((s) => s.stage === st || (st === 'l' && s.stage === 's')).reduce((a, s) => a + s.to - s.from, 0), `st-${st}`] as [number, string]);
  const w0 = ws[0];
  const peakAll = ws.reduce((a, w) => Math.max(a, w.hrMax ?? 0), 0);
  const at = new Date();
  const now = isToday ? at.getHours() * 60 + at.getMinutes() : 1440;
  return (
    <section class="card fcard mo mo8" aria-labelledby={`mo-h${off}`} data-testid={t('motion-card')}>
      <span class="fcard__head">
        <h2 class="fcard__title" id={`mo-h${off}`}><Icon d={P.run} size={20} class="mo-ic" />{isToday ? 'Today in Motion' : off === -1 ? 'Yesterday in Motion' : `${dayName(date)} in Motion`}</h2>
        {cur && <DialInfo />}
      </span>
      <Nav cur={cur} label={isToday ? `Today, so far · ${clock(now)}` : `${dayName(date)} ${dayMonth(date)}`} older={off > min} newer={off < 0} go={go} what="day" />
      {off < -1 && <a class="mo-back" href="#/today" onClick={(e) => { e.preventDefault(); go(-off); }} data-testid={t('mo-today')}>Back to today ›</a>}
      <Dial strip={strip} now={now} center={center} empty={empty} cur={cur} />
      {lead ? (
        <a class="mo-pill" href={SPORT_HREF} data-testid={t('mo-lead')}>
          <Icon d={lead.kind === 'km' ? P.route : P.heart} size={15} />
          <span>{pill}</span>
        </a>
      ) : (
        <p class="mo-pill mo-pill--off" data-testid={t('mo-lead')}>{pill}</p>
      )}
      <div class="mo-t3s">
        {!ws.length ? (
          <T3 big="—" sub="Workout kcal" off testid={t('mo-kcal')} />
        ) : k.all !== null ? (
          <T3 big={fmt(k.all)} sub={k.active !== null ? `kcal, ${fmt(k.active)} of them active` : `kcal in ${the}`} testid={t('mo-kcal')}>
            {k.active !== null && <Split parts={[[k.active, 'wk-f'], [Math.max(0, k.all - k.active), 'wk-f2']]} />}
          </T3>
        ) : k.active !== null ? (
          <T3 big={fmt(k.active)} sub={`active kcal in ${the}`} testid={t('mo-kcal')} />
        ) : (
          <T3 big="—" sub="No calories came with this workout" off testid={t('mo-kcal')} />
        )}
        {asleep !== undefined ? (
          <T3 big={hm(asleep / 60)} sub={bed !== undefined && wake !== undefined ? `asleep, ${clock(bed)} to ${clock(wake)}` : lastNight} testid={t('mo-sleep')}>
            <Split parts={byStage} />
          </T3>
        ) : (
          <T3 big="—" sub={!isToday ? 'No night stored' : watch || recent ? 'No night stored for last night' : 'Sleep'} off testid={t('mo-sleep')} />
        )}
        {!w0 ? (
          <T3 big="—" sub="Workout time" off testid={t('mo-work')} />
        ) : ws.length === 1 ? (
          <T3 big={hm(w0.minutes)} sub={w0.hrMax !== undefined ? `${w0.hrAvg !== undefined ? `average ${w0.hrAvg}, ` : ''}peak ${w0.hrMax}` : `${clock(w0.from)} to ${clock(w0.to)}`} testid={t('mo-work')}>
            {w0.hrMax !== undefined && w0.hrAvg !== undefined && <Range avg={w0.hrAvg} peak={w0.hrMax} />}
          </T3>
        ) : (
          <T3 big={hm(mins)} sub={`${ws.length} workouts${peakAll ? `, peak ${peakAll}` : ''}`} testid={t('mo-work')}>
            <Split parts={ws.map((w, i) => [w.minutes, i % 2 ? 'wk-f2' : 'wk-f'] as [number, string])} />
          </T3>
        )}
      </div>
      <Source d={d} cur={cur} />
    </section>
  );
}

/** The day whose one-line Today in Motion was opened (1.10.0-alpha.64); it stays open for the rest of that day. */
const motionOpenDay = signal<string | null>(null);

/**
 * Today › Today in Motion: today's dial; a swipe right brings yesterday, then the days before (1.10.0-alpha.53).
 * `slim` (Opening Today, board 157; 1.10.0-alpha.64): with no workout yet today the card is one line, which opens it.
 */
export function MotionCard({ slim }: { slim?: boolean } = {}) {
  const d = useMotion();
  const [off, setOff] = useState(0);
  // opened for the day, kept outside the card: Today can redraw the card as its other cards load
  const open = d !== null && motionOpenDay.value === d.today;
  if (!d) return null;
  const watch = hasWatch();
  const since = addDays(d.today, -30);
  const recent = d.sessions.some((s) => s.start.slice(0, 10) >= since) || [...d.asleep.keys()].some((k) => k >= since);
  if (!watch && !recent && !setup.value) return null;
  const todayWorkouts = d.sessions.filter((s) => !s.removed && s.start.slice(0, 10) === d.today).length;
  if (slim && !open && todayWorkouts === 0) {
    const last = d.asleep.get(d.today);
    return (
      <button type="button" class="card fcard mo-slim" onClick={() => { motionOpenDay.value = d.today; }} aria-expanded="false" data-testid="motion-slim">
        <Icon d={P.run} size={18} class="mo-ic" />
        <span>
          <b>Today in Motion</b>
          <span class="small">No workout yet today{last !== undefined ? ` · asleep ${hm(last / 60)} last night` : ''}. Open for yesterday.</span>
        </span>
        <span aria-hidden="true">›</span>
      </button>
    );
  }
  const min = backTo(d.today, firstDay(d.sessions, d.asleep), 'day');
  const o = Math.max(min, Math.min(0, off));
  const say = (x: number) => (x === 0 ? 'Today' : x === -1 ? 'Yesterday' : shortDay(addDays(d.today, x)));
  return (
    <Pager name="mo" offset={o} min={min} onLand={setOff} label={say} render={(x, cur, go) => <DayCard d={d} date={addDays(d.today, x)} off={x} cur={cur} go={go} min={min} watch={watch} recent={recent} />} />
  );
}

// ---------------------------------------------------------------- the week (boards 122 and 123, chosen 21 December)

const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];


function NoWatch({ what, testid }: { what: string; testid: string }) {
  return (
    <section class="card fcard mo" data-testid={testid}>
      <span class="fcard__head">
        <h2 class="fcard__title"><Icon d={P.run} size={20} class="mo-ic" />{what}</h2>
      </span>
      <p class="small">No workouts with distance or heart rate yet.</p>
    </section>
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function MiniBars({ vals, cls }: { vals: (number | null)[]; cls: string }) {
  const max = Math.max(...vals.map((v) => v ?? 0), 1);
  const w = 100 / vals.length;
  return (
    <svg class="mo-mini mo-mini--bars" viewBox="0 0 100 22" aria-hidden="true" preserveAspectRatio="none">
      {vals.map((v, i) => {
        const h = v ? Math.max(2, (v / max) * 20) : 1.5;
        return <rect key={i} class={v ? cls : 'rt'} x={f1(i * w + 1.5)} y={f1(22 - h)} width={f1(w - 3)} height={f1(h)} rx="1.5" />;
      })}
    </svg>
  );
}

/** One week, Monday to Sunday: this week, or an earlier one after a swipe (boards 122, 123). */
function WeekCard({ d, w, off, cur, go, min }: { d: MotionData; w: WeekMotionT; off: number; cur: boolean; go: Go; min: number }) {
  const t = (id: string) => (cur ? id : undefined);
  const live = liveWorkouts(d.sessions);
  const T = w.totals;
  const all = w.days.flatMap((x) => x.workouts.map((wk) => ({ ...wk, date: x.date })));
  const far = all.filter((x) => x.km !== null);
  const nouns = [...new Set(far.map((x) => nounOf(x.name)))];
  const kcal = T.kcal.active ?? T.kcal.all;
  // the heart-rate lane: each day's highest peak, with its average and your usual peak for that sport
  const pulses = w.days.map((x) => (x.later ? null : dayPulse(x.workouts)));
  const usualPk = w.days.map((x, i) => (pulses[i] ? usualOf(live, pulses[i]!.w.kind, x.date, 'peak') : null));
  const usualKm = w.days.map((x) => (x.lead?.kind === 'km' ? usualOf(live, x.lead.sport.kind, x.date, 'km') : null));
  const vals = pulses.flatMap((p, i) => (p ? [p.peak, p.avg ?? p.peak, usualPk[i]?.value ?? p.peak] : []));
  const sc = vals.length ? pulseScale(vals) : null;
  const kmTop = Math.max(6, Math.ceil((Math.max(...w.days.map((x, i) => Math.max(x.lead?.kind === 'km' ? x.lead.km : 0, usualKm[i]?.value ?? 0))) * 1.15) / 3) * 3);
  const hasKm = T.far > 0;
  const kmH = hasKm ? 96 : 0;
  const hrTop = kmH + (hasKm ? 28 : sc ? 30 : 0);
  const hrBot = hrTop + (sc ? 116 : 8);
  const chipY = hrBot + 14;
  const H = chipY + 36;
  const x0 = 34;
  const cw = (336 - x0) / 7;
  const cx = (i: number) => x0 + cw * (i + 0.5);
  const yb = (b: number) => (sc ? hrBot - ((b - sc.lo) / (sc.hi - sc.lo)) * (hrBot - hrTop) : hrBot);
  const yk = (k: number) => kmH - 8 - (k / kmTop) * (kmH - 40);
  const aria = `${w.last ? 'Last week' : 'This week'}, ${weekSpan(w.mon)}. ${w.days
    .filter((x) => !x.later)
    .map((x, i) => {
      const p = pulses[i];
      const lead = x.lead?.kind === 'km' ? `${km1(x.lead.km)} km, ` : '';
      return `${x.today ? 'Today' : dayName(x.date)}: ${p ? `${lead}${p.w.name}, ${p.avg !== null ? `heart rate average ${p.avg}, ` : ''}peak ${p.peak}${usualPk[i] ? `, your usual peak ${usualPk[i]!.value}` : ''}` : x.lead?.kind === 'km' ? `${km1(x.lead.km)} km, ${x.lead.sport.name}` : x.workouts.length ? x.workouts.map((k) => k.name).join(', ') : 'no workout'}`;
    })
    .join('; ')}.`;
  const topPk = all.filter((x) => x.hrMax !== undefined).reduce<(typeof all)[number] | null>((a, x) => (!a || x.hrMax! > a.hrMax! ? x : a), null);
  const longest = far.reduce<(typeof all)[number] | null>((a, x) => (!a || x.km! > a.km! ? x : a), null);
  const bySportMin = new Map<string, number>();
  for (const x of all) bySportMin.set(x.name, (bySportMin.get(x.name) ?? 0) + x.minutes);
  const sportsMin = [...bySportMin].sort((a, b) => b[1] - a[1]);
  const nights = w.days.filter((x) => x.asleepS !== null);
  const tiles = [
    longest && (
      <div class="mo-t3 mo-t3--km" data-testid={t('mow-longest')} key="l">
        <span class="mo-t3__h"><Icon d={P.route} size={15} />Longest</span>
        <b>{km1(longest.km!)} <small>km</small></b>
        <span>{longest.name}, {longest.date === d.today ? 'today' : `${dayName(longest.date).slice(0, 3)} ${Number(longest.date.slice(8, 10))}`}</span>
        <em>{vsKm(longest.km!, longest.name, usualOf(live, longest.kind, longest.date, 'km'))}</em>
      </div>
    ),
    topPk && (
      <div class="mo-t3" data-testid={t('mow-peak')} key="p">
        <span class="mo-t3__h"><Icon d={P.heart} size={15} />Highest peak</span>
        <b>{topPk.hrMax} <small>bpm</small></b>
        <span>{topPk.name}, {topPk.date === d.today ? 'today' : `${dayName(topPk.date).slice(0, 3)} ${Number(topPk.date.slice(8, 10))}`}</span>
        <em>{vsPeak(topPk.hrMax!, usualOf(live, topPk.kind, topPk.date, 'peak'))}</em>
      </div>
    ),
    kcal !== null && (
      <div class="mo-t3" data-testid={t('mow-kcal')} key="k">
        <span class="mo-t3__h"><Icon d={P.flame} size={15} />{T.kcal.active !== null ? 'Active kcal' : 'Workout kcal'}</span>
        <b>{fmt(kcal)}</b>
        <span>in workouts</span>
        <MiniBars vals={w.days.map((x) => (x.workouts.length ? workoutKcal(x.workouts)[T.kcal.active !== null ? 'active' : 'all'] : null))} cls="wk-f" />
      </div>
    ),
    <div class="mo-t3" data-testid={t('mow-workouts')} key="t">
      <span class="mo-t3__h"><Icon d={P.calendar} size={15} />Time moving</span>
      <b>{hm(T.minutes)}</b>
      <span>{plural(T.count, 'workout')}{sportsMin.length ? ` · ${sportsMin.slice(0, 2).map(([n, m]) => `${n} ${m < 60 ? `${Math.round(m)} min` : hm(m)}`).join(' · ')}` : ''}</span>
      {sportsMin.length > 1 && <Split parts={[[sportsMin[0]![1], 'wk-f'], [sportsMin.slice(1).reduce((a, [, m]) => a + m, 0), 'wk-f2']]} />}
    </div>,
    nights.length > 0 && (
      <div class="mo-t3" data-testid={t('week-sleep')} key="s">
        <span class="mo-t3__h"><Icon d={ICON.moon} size={15} />Asleep</span>
        <b>{hm(w.sleepAvgS! / 60)}</b>
        <span>a night, on average · {plural(nights.length, 'night')}</span>
        <MiniBars vals={w.days.map((x) => x.asleepS)} cls="st-r" />
      </div>
    )
  ].filter(Boolean);
  return (
    <>
      <section class="card fcard mo mo8" aria-labelledby={`mow-h${off}`} data-testid={t('week-motion')}>
        <span class="fcard__head">
          <h2 class="fcard__title" id={`mow-h${off}`}><Icon d={P.run} size={20} class="mo-ic" />{off === -1 ? 'Last Week in Motion' : 'Week in Motion'}</h2>
        </span>
        <Nav cur={cur} label={`${weekSpan(w.mon)}${w.mon.slice(0, 4) === d.today.slice(0, 4) ? '' : ` ${w.mon.slice(0, 4)}`}`} older={off > min} newer={off < 0} go={go} what="week" />
        {off < -1 && <a class="mo-back" href="#/today/week" onClick={(e) => { e.preventDefault(); go(-off); }} data-testid={t('mo-today')}>Back to this week ›</a>}
        {T.count ? (
          <p class="mo8-big" data-testid={t('mow-total')}>
            {T.far ? <>{km1(T.km)}<small>km</small></> : <>{T.count}<small>{T.count === 1 ? 'workout' : 'workouts'}</small></>}
          </p>
        ) : (
          <p class="mo8-big mo8-big--none" data-testid={t('mow-total')}>No workouts</p>
        )}
        <p class="mo8-sub" data-testid={t('mow-sub')}>
          {!T.count ? (
            <>{w.sleepAvgS !== null ? <>Asleep <b>{hm(w.sleepAvgS / 60)}</b> a night</> : 'Nothing stored for this week'}</>
          ) : T.far ? (
            <>in <b>{nouns.length === 1 && nouns[0] ? plural(T.far, nouns[0]) : plural(T.far, 'workout')}{nouns.length === 1 && nouns[0] ? '' : ' with distance'}</b> · <b>{plural(T.count, 'workout')}</b>, <b>{hm(T.minutes)}</b></>
          ) : (
            <><b>{hm(T.minutes)}</b> moving</>
          )}
          {topPk && !T.far ? <> · peak <b>{topPk.hrMax}</b></> : null}
          {kcal !== null ? <> · <b>{fmt(kcal)}</b> {T.kcal.active !== null ? 'active kcal' : 'kcal'}</> : null}
        </p>
        <div class="mo-chart mo-week" role="img" aria-label={aria}>
          <svg viewBox={`0 0 340 ${H}`} aria-hidden="true">
            {hasKm && (
              <>
                <text class="lane" x={x0} y={12}>DISTANCE · KM</text>
                {[0, kmTop / 2, kmTop].map((k) => (
                  <g key={`k${k}`}>
                    <line class="gl" x1={x0 - 2} x2={336} y1={f1(yk(k))} y2={f1(yk(k))} />
                    <text class="ax" x={x0 - 6} y={f1(yk(k) + 3)} text-anchor="end">{k}</text>
                  </g>
                ))}
              </>
            )}
            {sc && (
              <>
                <text class="lane" x={x0} y={hrTop - 16}>HEART RATE · BPM</text>
                {sc.grid.map((g) => (
                  <g key={`g${g}`}>
                    <line class="gl" x1={x0 - 2} x2={336} y1={f1(yb(g))} y2={f1(yb(g))} />
                    <text class="ax" x={x0 - 6} y={f1(yb(g) + 3)} text-anchor="end">{g}</text>
                  </g>
                ))}
              </>
            )}
            {w.days.map((x, i) => {
              const c = cx(i);
              const p = pulses[i];
              const day = `${LETTER[i]} ${Number(x.date.slice(8, 10))}`;
              const attrs = x.lead?.kind === 'km' ? { 'data-km': km1(x.lead.km) } : x.lead?.kind === 'peak' ? { 'data-peak': String(x.lead.bpm) } : {};
              return (
                <g key={x.date} data-testid={x.lead && cur ? 'mow-day' : undefined} data-date={x.date} {...attrs}>
                  {x.lead?.kind === 'km' && (
                    <>
                      <rect class="km-b" x={f1(c - 9)} y={f1(yk(x.lead.km))} width="18" height={f1(Math.max(1, yk(0) - yk(x.lead.km)))} rx="2" />
                      <text class="kv" x={f1(c)} y={f1(yk(x.lead.km) - 5)} text-anchor="middle">{km1(x.lead.km)}</text>
                      {usualKm[i] && <line class="usual" x1={f1(c - 13)} x2={f1(c + 13)} y1={f1(yk(usualKm[i]!.value))} y2={f1(yk(usualKm[i]!.value))} />}
                    </>
                  )}
                  {p && (
                    <>
                      {p.avg !== null && p.avg < p.peak && <rect class="hr-b" x={f1(c - 5)} y={f1(yb(p.peak))} width="10" height={f1(yb(p.avg) - yb(p.peak))} rx="2" />}
                      {usualPk[i] && <line class="usual" x1={f1(c - 13)} x2={f1(c + 13)} y1={f1(yb(usualPk[i]!.value))} y2={f1(yb(usualPk[i]!.value))} />}
                      {p.avg !== null && p.avg < p.peak && <text class="avl" x={f1(c + 8)} y={f1(yb(p.avg))}>{p.avg}</text>}
                      <path class="hrt mo-glow" transform={`translate(${f1(c - 7)} ${f1(yb(p.peak) - 20)}) scale(${(14 / 24).toFixed(3)})`} d={HEART_FILL} />
                      <text class="hv" x={f1(c)} y={f1(yb(p.peak) - 24)} text-anchor="middle">{p.peak}</text>
                    </>
                  )}
                  {!p && !x.later && x.lead?.kind !== 'km' && <line class="rest" x1={f1(c - 6)} x2={f1(c + 6)} y1={f1(hrBot)} y2={f1(hrBot)} />}
                  <rect class={`chip${x.workouts.length ? ' chip--on' : ''}${x.today ? ' chip--today' : ''}`} x={f1(c - 18)} y={chipY} width="36" height="18" rx="9" />
                  <text class={`chip-t${x.later ? ' chip-t--later' : ''}`} x={f1(c)} y={chipY + 12.5} text-anchor="middle">{x.today ? 'Today' : day}</text>
                  {!x.later && <text class="sp" x={f1(c)} y={chipY + 31} text-anchor="middle">{x.workouts.length ? hmShort(x.workouts.reduce((a, k) => a + k.minutes, 0)) : 'rest'}</text>}
                </g>
              );
            })}
          </svg>
        </div>
        <p class="mo-leg">
          {hasKm && <span><i class="km-b" />Distance, km</span>}
          {sc && <span><i class="hr-b" />Average to peak heart rate</span>}
          {sc && <span><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d={HEART_FILL} class="hrt" /></svg>Peak</span>}
          <span><i class="usual-i" />Your usual, that sport</span>
          {off === 0 && <span>Today: as far as synced</span>}
        </p>
        <div class="mo-t3s mo-t3s--2">{tiles}</div>
        {T.count > 0 && (
          <a class="mo-share" href="#/today/share" onClick={() => (shareWeek.value = off)} data-testid={t('mow-share')}>
            <Icon d={P.share} size={16} />Share this week as a picture
          </a>
        )}
        <Source d={d} cur={cur} />
      </section>
    </>
  );
}

/** Today › Week: this week's card; a swipe right brings last week, then the weeks before (1.10.0-alpha.53). */
export function WeekMotion() {
  const d = useMotion();
  const [off, setOff] = useState<number | null>(null);
  if (!d) return null;
  const start = startWeek(d.today, d.sessions, d.asleep);
  if (start === null) return hasWatch() || !setup.value ? null : <NoWatch what="Week in Motion" testid="week-motion-none" />;
  const min = Math.min(start, backTo(d.today, firstDay(d.sessions, d.asleep), 'week'));
  const o = Math.max(min, Math.min(0, off ?? start));
  const w = weekAt(d.today, o, d.sessions, d.asleep);
  const list = w.days.flatMap((x) => x.workouts.map((wk) => ({ ...wk, date: x.date, today: x.date === d.today }))).reverse();
  const say = (x: number) => { const m = weekAt(d.today, x, d.sessions, d.asleep).mon; return `${x === 0 ? 'This week' : x === -1 ? 'Last week' : 'Week of'} ${weekSpan(m)}`; };
  return (
    <>
      <Pager name="mow" offset={o} min={min} onLand={setOff} label={say} render={(x, cur, go) => <WeekCard d={d} w={weekAt(d.today, x, d.sessions, d.asleep)} off={x} cur={cur} go={go} min={min} />} />
      {list.length > 0 && (
        <section class="card fcard mo" aria-labelledby="mowk-h" data-testid="week-workouts">
          <span class="fcard__head">
            <h2 class="fcard__title" id="mowk-h"><Icon d={P.run} size={20} class="mo-ic" />Workouts</h2>
            <span class="small">distance, or peak</span>
          </span>
          <ul class="mo-rows">
            {list.map((x, i) => (
              <li key={i} data-testid="mow-row">
                <span><b>{x.name}</b> · {x.today ? 'today' : shortDay(x.date).replace(/ \w+$/, '')}</span>
                <b>{[x.km !== null ? `${km1(x.km)} km` : '', hm(x.minutes), x.hrMax !== undefined ? `peak ${x.hrMax}` : '', x.kcal !== undefined ? `${fmt(x.kcal)} kcal${x.kcalKind === 'active' ? ' active' : ''}` : ''].filter(Boolean).join(' · ')}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- the month (board 119)

/** One month's calendar: this month, or an earlier one after a swipe (board 119). */
function MonthCard({ d, m, off, cur, go, min }: { d: MotionData; m: MonthMotionT; off: number; cur: boolean; go: Go; min: number }) {
  const t = (id: string) => (cur ? id : undefined);
  const name = monthLabel(m.month, d.today);
  const T = m.totals;
  const lastDay = m.cells.filter((c) => !c.later).at(-1)!.date;
  const kmDays = m.cells.filter((c) => c.lead?.kind === 'km').length;
  const pkDays = m.cells.filter((c) => c.lead?.kind === 'peak').length;
  return (
    <>
      <section class="card fcard mo" aria-labelledby={`mom-h${off}`} data-testid={t('month-motion')}>
        <span class="fcard__head">
          <h2 class="fcard__title" id={`mom-h${off}`}><Icon d={P.calendar} size={20} class="mo-ic" />{name} in Motion</h2>
        </span>
        <Nav cur={cur} label={lastDay === m.first ? dayMonth(lastDay) : `${Number(m.first.slice(8, 10))}–${dayMonth(lastDay)}${m.month.slice(0, 4) === d.today.slice(0, 4) ? '' : ` ${m.month.slice(0, 4)}`}`} older={off > min} newer={off < 0} go={go} what="month" />
        {off < -1 && <a class="mo-back" href="#/today/month" onClick={(e) => { e.preventDefault(); go(-off); }} data-testid={t('mo-today')}>Back to this month ›</a>}
        <p class="mo-big" data-testid={t('mom-total')}>
          {T.count ? (T.far ? `${km1(T.km)} km` : `${T.count} workout${T.count === 1 ? '' : 's'}`) : 'No workouts'}{' '}
          <span class="small">{!T.count ? (m.sleepAvgS !== null ? `Asleep ${hm(m.sleepAvgS / 60)} a night` : 'Nothing stored for this month') : T.far ? `in ${T.far} workout${T.far === 1 ? '' : 's'} with distance · ${T.count} workout${T.count === 1 ? '' : 's'} in all` : 'none with distance'}</span>
        </p>
        <div class="mo-cal" role="img" aria-label={`${name} by day: ${kmDays} day${kmDays === 1 ? '' : 's'} with distance, filled, with the kilometres; ${pkDays} with a workout without distance, ringed, with the peak heart rate; the other days without a workout.${m.cells.some((c) => c.today) ? ' Today outlined, as far as synced.' : ''}`}>
          {LETTER.map((h, i) => <span key={`h${i}`} class="h" aria-hidden="true">{h}</span>)}
          {Array.from({ length: m.lead }, (_, i) => <span key={`e${i}`} class="e" aria-hidden="true" />)}
          {m.cells.map((c) => {
            const day = Number(c.date.slice(8, 10));
            const cls = [c.lead?.kind === 'km' ? 'km' : c.lead?.kind === 'peak' ? 'pk' : c.later ? 'e e--later' : 'n', c.today ? 'today' : ''].filter(Boolean).join(' ');
            const title = c.lead ? `${shortDay(c.date)}: ${c.lead.kind === 'km' ? `${km1(c.lead.km)} km` : `peak ${c.lead.bpm}`}, ${c.lead.sport.name}` : undefined;
            return (
              <span key={c.date} class={cls} title={title} aria-hidden="true" data-testid={c.lead && cur ? 'mom-day' : undefined} data-date={c.date} data-km={c.lead?.kind === 'km' ? km1(c.lead.km) : undefined} data-peak={c.lead?.kind === 'peak' ? c.lead.bpm : undefined}>
                {day}
                {c.lead && <small>{c.lead.kind === 'km' ? km1(c.lead.km) : c.lead.bpm}</small>}
              </span>
            );
          })}
        </div>
        <div class="mo-leg">
          <span><i class="mo-lv km" />Distance, km</span>
          <span><i class="mo-lv pk" />Peak heart rate, no distance</span>
          <span><i class="mo-lv n" />No workout</span>
        </div>
        <div class="mo-sum">
          <div><b>{km1(T.km)} km</b><span>{T.far} workout{T.far === 1 ? '' : 's'} with distance</span></div>
          <div><b>{T.count}</b><span>workout{T.count === 1 ? '' : 's'}</span></div>
          {m.sleepAvgS !== null ? <div><b>{hm(m.sleepAvgS / 60)}</b><span>asleep a night</span></div> : <div><b>—</b><span>sleep: none stored</span></div>}
        </div>
        <Source d={d} cur={cur} />
      </section>
    </>
  );
}

/** Today › Month: this month's calendar; a swipe right brings last month, then the months before (1.10.0-alpha.53). */
export function MonthMotion() {
  const d = useMotion();
  const [off, setOff] = useState<number | null>(null);
  if (!d) return null;
  const start = startMonth(d.today, d.sessions, d.asleep);
  if (start === null) return hasWatch() || !setup.value ? null : <NoWatch what="Month in Motion" testid="month-motion-none" />;
  const min = Math.min(start, backTo(d.today, firstDay(d.sessions, d.asleep), 'month'));
  const o = Math.max(min, Math.min(0, off ?? start));
  const m = monthAt(d.today, o, d.sessions, d.asleep);
  const maxW = Math.max(...m.weeks.map((w) => w.km), 0.1);
  const say = (x: number) => monthLabel(monthFrom(d.today, x), d.today);
  return (
    <>
      <Pager name="mom" offset={o} min={min} onLand={setOff} label={say} render={(x, cur, go) => <MonthCard d={d} m={monthAt(d.today, x, d.sessions, d.asleep)} off={x} cur={cur} go={go} min={min} />} />
      {m.weeks.length > 1 && (
        <section class="card fcard mo" aria-labelledby="momw-h" data-testid="month-weeks">
          <span class="fcard__head">
            <h2 class="fcard__title" id="momw-h"><Icon d={P.bars} size={20} class="mo-ic" />Week by Week</h2>
            <span class="small">km</span>
          </span>
          <div class="mo-wk">
            {m.weeks.map((w) => (
              <div key={w.label} class="mo-wk__row">
                <span>{w.label}</span>
                <span class="mo-wk__t"><i style={`width:${((w.km / maxW) * 100).toFixed(1)}%`} /></span>
                <b>{km1(w.km)} km · {w.count}</b>
              </div>
            ))}
          </div>
          <p class="small">Kilometres, and workouts in all, Monday to Sunday.</p>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- by sport (board 120)


function Row({ r }: { r: SportRow }) {
  return (
    <li data-testid="sport-row">
      <span><b>{r.name}</b> · {r.count}{r.km !== null ? ` · ${km1(r.km)} km` : r.highest !== null ? ` · highest ${r.highest}` : ''}</span>
      <b>{r.usual ? (r.km !== null ? `usual ${km1(r.usual.value)} km` : `usual peak ${r.usual.value}`) : 'usual after 3'}</b>
    </li>
  );
}

export function SportScreen() {
  const d = useMotion();
  const head = (
    <>
      <SubHead back="#/today" crumb="Home › Today in Motion › By Sport" />
      <h1 class="mo-h1">Your Usual, by Sport</h1>
    </>
  );
  if (!d) return <>{head}<div class="card fcard fcard--wait" aria-hidden="true" /></>;
  const live = liveWorkouts(d.sessions);
  // the chart's sport: the newest workout with a distance or a heart rate
  const newest = [...live].reverse().find((s) => (s.distanceM ?? 0) > 0 || s.hrMax !== undefined);
  const groups = bySport(d.today, d.sessions);
  if (!newest) {
    return (
      <>
        {head}
        <section class="card fcard" data-testid="sport-empty">
          <p class="small">No workouts with distance or heart rate yet. They come with a watch’s workouts, through the app’s Health Connect sync: <a href={INPUTS_HREF}>Markers › Inputs</a>.</p>
        </section>
      </>
    );
  }
  // the chart: the newest workout's sport, by distance when it has it, by peak when not
  const far = (newest.distanceM ?? 0) > 0;
  const eight = lastEight(d.sessions, newest.kind, far ? 'km' : 'peak');
  const sName = sportName(newest.kind);
  const noun = far ? nounOf(sName) : null;
  const title = far ? (noun ? `Your ${noun[0]!.toUpperCase()}${noun.slice(1)}s` : `Your ${sName} Workouts`) : `${sName}: Your Peaks`;
  const vals = eight.points.map((p) => p.value);
  const lo = far ? 0 : Math.max(0, Math.min(...vals, eight.usual?.value ?? Infinity) - 15);
  const hi = far ? Math.max(4, Math.ceil(Math.max(...vals, eight.usual?.value ?? 0) * 1.15)) : Math.max(...vals, eight.usual?.value ?? 0) + 8;
  const base = 96;
  const y = (v: number) => base - ((v - lo) / (hi - lo)) * 80;
  const bw = 38;
  const latest = eight.points.at(-1)!;
  const unit = far ? ' km' : '';
  return (
    <>
      {head}
      <section class="card fcard mo" aria-labelledby="mo8-h" data-testid="sport-chart">
        <span class="fcard__head">
          <h2 class="fcard__title" id="mo8-h"><Icon d={far ? P.route : P.heart} size={20} class="mo-ic" />{title}</h2>
          <span class="small" data-testid="sport-latest">{latest.date === d.today ? 'today' : shortDay(latest.date)} {far ? km1(latest.value) : latest.value}{unit}</span>
        </span>
        <div class="mo-chart" role="img" aria-label={`Your last ${eight.points.length} ${sName} workouts, ${far ? 'kilometres' : 'peak heart rate'}: ${eight.points.map((p) => (far ? km1(p.value) : p.value)).join(', ')}.${eight.usual ? ` Your usual ${far ? km1(eight.usual.value) : eight.usual.value}${unit}.` : ''}`}>
          <svg viewBox="0 0 330 116" aria-hidden="true">
            {eight.points.map((p, i) => (
              <g key={i}>
                <rect class={`mo-b${i === eight.points.length - 1 ? '' : ' mo-b--past'}${far ? '' : ' mo-b--hr'}`} x={18 + i * bw} y={y(p.value)} width={26} height={Math.max(1, base - y(p.value))} rx={4} />
                <text class="val" x={31 + i * bw} y={y(p.value) - 4} text-anchor="middle">{far ? km1(p.value) : p.value}</text>
                <text class="lab" x={31 + i * bw} y={base + 14} text-anchor="middle">{p.date === d.today ? 'today' : Number(p.date.slice(8, 10))}</text>
              </g>
            ))}
            {eight.usual && <line class="usual" x1={14} x2={14 + 8 * bw} y1={y(eight.usual.value)} y2={y(eight.usual.value)} data-testid="sport-usual-line" />}
          </svg>
        </div>
        <p class="small" data-testid="sport-usual">
          {eight.usual
            ? <>Your usual{far ? (noun ? ` ${noun}` : '') : ' peak'}: <b>{far ? `${km1(eight.usual.value)} km` : eight.usual.value}</b>, the middle of the {eight.usual.n} before {latest.date === d.today ? 'today’s' : `${shortDay(latest.date)}’s`}, the dashed line. It moves with you; it is not a goal.</>
            : <>Your usual shows once 3 earlier workouts of this sport have {far ? 'a distance' : 'a heart rate'}.</>}
        </p>
      </section>
      <section class="card fcard mo" aria-labelledby="mosp-h" data-testid="sport-month">
        <span class="fcard__head">
          <h2 class="fcard__title" id="mosp-h"><Icon d={P.bars} size={20} class="mo-ic" />{monthLabel(d.today.slice(0, 7), d.today)}, by Sport</h2>
          <span class="small">1–{dayMonth(d.today)}</span>
        </span>
        {groups.distance.length > 0 && (
          <>
            <p class="small"><b>Distance</b></p>
            <ul class="mo-rows">{groups.distance.map((r) => <Row key={r.kind} r={r} />)}</ul>
          </>
        )}
        {groups.peak.length > 0 && (
          <>
            <p class="small"><b>Peak heart rate</b>, workouts without distance</p>
            <ul class="mo-rows">{groups.peak.map((r) => <Row key={r.kind} r={r} />)}</ul>
          </>
        )}
        {!groups.distance.length && !groups.peak.length && <p class="small">No workouts this month yet.</p>}
        <p class="small">Each usual is the middle of your 8 workouts of that sport before the day shown, so the tiles and this list agree.</p>
      </section>
      {/* "Where These Come From" left the screen in 1.10.0-alpha.67: no data sources on cards or detail screens (Nova, 24 December) */}
    </>
  );
}

// ---------------------------------------------------------------- the week as a picture (board 128, 1.10.0-alpha.53)

/** Today › Week › Share: the week in view as a square picture, shared only when you tap. */
export function ShareScreen() {
  const d = useMotion();
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  const [said, setSaid] = useState('');
  const head = (
    <>
      <SubHead back="#/today/week" crumb="Home › Week › Share" />
      <h1 class="mo-h1">Share Your Week</h1>
    </>
  );
  const start = d ? startWeek(d.today, d.sessions, d.asleep) : null;
  const off = shareWeek.value ?? start ?? 0;
  const w = d ? weekAt(d.today, off, d.sessions, d.asleep) : null;
  const card = w ? shareCardOf(w) : null;
  const newest = d ? liveWorkouts(d.sessions).at(-1) : undefined;
  const source = `${newest ? counterName(newest.source) : 'Health Connect'} · Health Connect`;
  const key = card ? JSON.stringify(card) : '';
  useEffect(() => {
    if (!card || !w?.totals.count) return;
    let live = true;
    let url = '';
    void drawShareCard(card, source).then((blob) => {
      if (!live) return;
      url = URL.createObjectURL(blob);
      setPng({ blob, url });
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);
  if (!d || !w || !card) return <>{head}<div class="card fcard fcard--wait" aria-hidden="true" /></>;
  if (!w.totals.count) {
    return (
      <>
        {head}
        <section class="card fcard" data-testid="share-empty"><p class="small">This week has no workouts to share yet.</p></section>
      </>
    );
  }
  const alt = `A square picture: My week in motion, ${card.span}. ${card.big} ${card.unit}; ${card.sub}. ${card.days.filter((x) => x.peak !== null || x.km !== null).map((x) => `${x.label}: ${x.km !== null ? `${km1(x.km)} km` : ''}${x.km !== null && x.peak !== null ? ', ' : ''}${x.peak !== null ? `peak ${x.peak}` : ''}`).join('; ')}.`;
  const go = async () => {
    if (!png) return;
    try {
      const r = await shareOrSave(png.blob, `my-week-in-motion-${w.mon}.png`);
      setSaid(r === 'shared' ? 'Shared.' : r === 'saved' ? 'Saved as a picture in your downloads.' : '');
    } catch {
      setSaid('The phone could not share it. Try again, or save it with a long press on the picture.');
    }
  };
  return (
    <>
      {head}
      <section class="card fcard mo" data-testid="share-card">
        {png ? <img class="mo-shot" src={png.url} alt={alt} width={1080} height={1080} data-testid="share-img" /> : <div class="mo-shot mo-shot--wait" aria-hidden="true" />}
        <button type="button" class="btn btn--primary mo-share-go" disabled={!png} onClick={() => void go()} data-testid="share-go">
          <Icon d={P.share} size={18} />Share as a picture
        </button>
        <p class="small" aria-live="polite" data-testid="share-said">{said}</p>
        <p class="small">Made on this phone, and sent only when you tap Share and choose where: these numbers and dates, nothing else. No name, no health records, no link back to your data.</p>
      </section>
    </>
  );
}
