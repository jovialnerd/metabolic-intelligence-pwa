import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Session } from '../data/db';
import { liveRows } from '../import/pipeline';
import { useSessionsHr } from '../markers/data';
import { buildupFrom, cardioDays, complete, fixedTop, HR_SETTINGS_HREF, STEPS, stepFor, waiting28, WORD_MEANS, type CardioDay } from '../train/cardio';
import { durationText, minutesOf, sportName } from '../train/workouts';
import { tick } from '../today/haptics';
import { localDay } from '../ui/day';
import { InfoButton } from '../ui/InfoSheet';
import { watchHands, type Hands } from '../ui/hands';
import { CardioPlot, CardioWords, dayText, ticksOf, WORD_CLASS, yOf, type Geometry } from './cardio-chart';
import { Icon, ICON } from './TodayCards';

/**
 * Today › Cardio Load Buildup (1.10.0-alpha.54, Draft A, boards 129–131 and 134; Nova's choices of 21 December): the
 * days move under a fixed line two thirds across, as on Polar Flow, one day per notch, with the haptic tick on
 * landing (Settings › Your App) and the date and word announced. Polar's fixed scale, the band round Tolerance on.
 * Under the line: the date in words, the word and what it means, the day's Cardio Load, Strain and Tolerance, and the
 * workouts that made the day's load with Polar's five steps in words. Numbers come from the same sessions and the same
 * functions as My Focus, Week and Workouts (src/train/cardio.ts), so a day reads the same everywhere.
 */

/** Days across the chart, as on Polar's screen. */
const ACROSS = 35;
/** Where the line sits, from the left. */
const LINE_AT = 0.66;

/** The day under the line, kept while you open a workout and come back. */
export const cardioPick = signal<string | null>(null);

const SPORT = {
  mountain: 'M3 20h18L14.5 8l-3.5 6-2-3z',
  ball: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 3c-2.5 3-2.5 15 0 18M3.5 9.5c5 1.5 12 1.5 17 0M4.5 16c4.5-1.6 10.5-1.6 15 0',
  run: 'M14.5 3.2a1.7 1.7 0 1 0 .01 0M8.5 9.5l4.2-1.6 3.1 3.6 3.2.6M12.7 7.9 10.6 13M10.6 13l3.2 3.1-1 4.9M10.6 13l-3 4.2H4.5',
  bike: 'M5.5 17.5a3.5 3.5 0 1 0 .01 0M18.5 17.5a3.5 3.5 0 1 0 .01 0M5.5 17.5 9 10h6l3.5 7.5M9 10 7.5 7H6M12 17.5 15 10',
  weights: 'M6 8v8M3.5 10v4M18 8v8M20.5 10v4M6 12h12',
  bolt: 'M13 2 5 14h6l-1 8 8-12h-6z',
  swim: 'M3 18c2 0 2-1.5 4.5-1.5S9.5 18 12 18s2.5-1.5 4.5-1.5S19 18 21 18M8 13l4-6 4 3M15.5 6.5a1.5 1.5 0 1 0 .01 0'
};

function sportIcon(name: string): string {
  const n = name.toLowerCase();
  if (/hik|walk|trek|mountain|climb/.test(n)) return SPORT.mountain;
  if (/volley|ball|tennis|soccer|football|badminton|squash|padel|hockey|golf/.test(n)) return SPORT.ball;
  if (/run|jog|sprint/.test(n)) return SPORT.run;
  if (/cycl|bik|spin/.test(n)) return SPORT.bike;
  if (/strength|weight|gym|lift|core/.test(n)) return SPORT.weights;
  if (/hiit|interval|circuit|crossfit|boxing/.test(n)) return SPORT.bolt;
  if (/swim|row|paddl/.test(n)) return SPORT.swim;
  return ICON.pulse;
}

const time = (iso: string) => iso.slice(11, 16);

export function CardioBuildup() {
  const sh = useSessionsHr();
  const today = localDay();
  const model = useMemo(() => {
    if (!sh) return null;
    const live = liveRows(sh.sessions).filter((s) => !s.removed);
    const wait = complete(sh.hr) ? [] : waiting28(sh.waiting, today);
    const from = buildupFrom(live, today);
    if (!from) return { live, wait, days: [] as CardioDay[], top: 300, hr: sh.hr };
    const days = cardioDays(live, from, today);
    return { live, wait, days, top: fixedTop(days), hr: sh.hr };
  }, [sh, today]);
  if (!model) return <div class="card fcard fcard--wait" aria-busy="true" />;
  if (!model.days.length) {
    return (
      <section class="card fcard" data-testid="cl-notice">
        <p class="small">
          {model.wait.length || !complete(model.hr)
            ? 'Cardio Load needs your resting heart rate, maximum heart rate and weighting curve.'
            : 'No workouts with heart rate yet.'}
        </p>
        {!complete(model.hr) && <a class="btn btn--small btn--soft" href={HR_SETTINGS_HREF} data-testid="cl-settings">Set Heart-Rate Settings ›</a>}
      </section>
    );
  }
  return <Buildup days={model.days} top={model.top} live={model.live} waiting={model.wait.length} today={today} />;
}

function Buildup({ days, top, live, waiting, today }: { days: CardioDay[]; top: number; live: Session[]; waiting: number; today: string }) {
  const lines = waiting === 0;
  const start = cardioPick.value ? days.findIndex((d) => d.day === cardioPick.value) : -1;
  const [sel, setSel] = useState(start >= 0 ? start : days.length - 1);
  const [said, setSaid] = useState('');
  const strip = useRef<HTMLDivElement>(null);
  const [vw, setVw] = useState(0);
  // `to`: where an arrow or key is taking the strip, so quick presses add up before the scroll arrives
  const now = useRef<{ sel: number; cw: number; n: number; landed: number; to: number | null }>({ sel, cw: 0, n: days.length, landed: sel, to: null });
  const hands = useRef<Hands | null>(null);
  const cw = vw / ACROSS;
  now.current.sel = sel;
  now.current.cw = cw;
  now.current.n = days.length;
  const lineX = vw * LINE_AT;
  const g: Geometry = { cw, padL: lineX - cw / 2, padR: vw - lineX - cw / 2, y0: 14, h: 170, top };
  const base = g.y0 + g.h;

  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const fit = () => setVw(el.clientWidth);
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  // the day under the line stays under it when the width changes or new days arrive
  useLayoutEffect(() => {
    const el = strip.current;
    if (el && cw > 0) el.scrollLeft = now.current.sel * cw;
  }, [cw, days.length]);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    let raf = 0;
    let wait = 0;
    const h = (hands.current = watchHands(el));
    const at = () => {
      const { cw: w, n } = now.current;
      return w > 0 ? Math.max(0, Math.min(n - 1, Math.round(el.scrollLeft / w))) : now.current.sel;
    };
    // the values follow the line while the days move; the tick and the announcement come when they settle
    const moved = () => {
      // a move the person did not make changes nothing (1.10.0-alpha.55); the landing puts the strip back
      if (!h.recent()) {
        if (!ends) {
          clearTimeout(wait);
          wait = window.setTimeout(land, 150);
        }
        return;
      }
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        const i = at();
        if (i !== now.current.sel) setSel(i);
      });
      if (!ends) {
        clearTimeout(wait);
        wait = window.setTimeout(land, 150);
      }
    };
    const land = () => {
      if (!h.recent()) {
        const back = now.current.sel * now.current.cw;
        if (Math.abs(el.scrollLeft - back) > 1) el.scrollLeft = back;
        return;
      }
      const i = at();
      now.current.to = null;
      setSel(i);
      if (i !== now.current.landed) {
        now.current.landed = i;
        tick();
        const d = days[i];
        if (d) {
          cardioPick.value = d.day;
          setSaid(`${d.day === today ? 'Today' : dayText(d.day)}: Cardio Load ${Math.round(d.load)}${d.word && lines ? `, ${d.word}` : ''}.`);
        }
      }
    };
    const ends = 'onscrollend' in window;
    el.addEventListener('scroll', moved, { passive: true });
    if (ends) el.addEventListener('scrollend', land);
    return () => {
      el.removeEventListener('scroll', moved);
      el.removeEventListener('scrollend', land);
      cancelAnimationFrame(raf);
      clearTimeout(wait);
      h.stop();
    };
  }, [days, lines, today]);

  const go = (delta: number) => {
    const el = strip.current;
    const from = now.current.to ?? now.current.sel;
    const to = Math.max(0, Math.min(days.length - 1, from + delta));
    if (!el || cw <= 0 || to === from) return;
    now.current.to = to;
    hands.current?.mark();
    const still = Math.abs(delta) > 1 || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.scrollTo({ left: to * cw, behavior: still ? 'auto' : 'smooth' });
  };
  const keys = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7, Home: -days.length, End: days.length };
    const k = step[e.key];
    if (k === undefined) return;
    e.preventDefault();
    go(k);
  };

  const d = days[sel]!;
  const word = lines ? d.word : null;
  const isToday = d.day === today;
  const when = isToday ? `Today, ${dayText(d.day).replace(/ \d{4}$/, '')}` : dayText(d.day);
  const ws = live.filter((s) => s.load !== undefined && s.start.slice(0, 10) === d.day).sort((a, b) => (a.start < b.start ? -1 : 1));
  const without = live.filter((s) => s.load === undefined && s.start.slice(0, 10) === d.day).length;
  const plotH = base + 40;
  const valueText = `${when}: Cardio Load ${Math.round(d.load)}${word ? `, Strain ${Math.round(d.strain)}, Tolerance ${Math.round(d.tolerance)}, ${word}` : ''}`;

  return (
    <>
      {waiting > 0 && (
        <p class="card fcard small" data-testid="cl-notice">
          Cardio Load needs your heart-rate settings: {waiting} {waiting === 1 ? 'workout' : 'workouts'} in the last 28 days {waiting === 1 ? 'has' : 'have'} heart rate but no Cardio Load yet, so Strain, Tolerance and the word are left out until then. <a href={HR_SETTINGS_HREF} data-testid="cl-settings">Set them ›</a>
        </p>
      )}
      <section class="card fcard cl cl-glass" aria-labelledby="cl-h" data-testid="cl-chart">
        <div class="cl-ph">
          <h2 id="cl-h">Cardio Load</h2>
          <BuildupInfo />
          <span class="cl-arr">
            <button type="button" class="cl-nav__b" aria-label="Day before" disabled={sel === 0} onClick={() => go(-1)} data-testid="cl-prev"><Icon d="M15 5l-7 7 7 7" size={16} /></button>
            <button type="button" class="cl-nav__b" aria-label="Day after" disabled={sel === days.length - 1} onClick={() => go(1)} data-testid="cl-next"><Icon d="M9 5l7 7-7 7" size={16} /></button>
          </span>
        </div>
        <div class="cl-frame" style={{ height: `${plotH}px` }}>
          <svg class="cl-axis" viewBox={`0 0 30 ${plotH}`} width="30" height={plotH} aria-hidden="true">
            {ticksOf(top).map((v) => <text key={v} class="cl-ax" x="26" y={(yOf(g, v) + 3).toFixed(1)} text-anchor="end">{v}</text>)}
          </svg>
          <div
            class="cl-strip"
            ref={strip}
            tabIndex={0}
            role="slider"
            aria-label="Day under the line"
            aria-valuemin={1}
            aria-valuemax={days.length}
            aria-valuenow={sel + 1}
            aria-valuetext={valueText}
            onKeyDown={keys}
            style={{ scrollPaddingLeft: `${g.padL.toFixed(1)}px` }}
            data-testid="cl-scrub"
          >
            {vw > 0 && (
              <>
                <CardioPlot days={days} g={g} later lines={lines} heads />
                <div class="cl-snaps" aria-hidden="true">
                  {days.map((x, i) => <span key={x.day} style={{ left: `${(g.padL + i * cw).toFixed(2)}px`, width: `${cw.toFixed(2)}px` }} />)}
                </div>
              </>
            )}
          </div>
          {vw > 0 && (
            <svg class="cl-cursor" viewBox={`0 0 ${vw} ${plotH}`} width={vw} height={plotH} aria-hidden="true" data-testid="cl-line">
              <line class="cl-tt" x1={lineX} x2={lineX} y1={g.y0 - 6} y2={base} />
              <path class="cl-ttc" d={`M${lineX - 4.5} ${g.y0 - 9}h9l-4.5 6z`} />
              <path class="cl-ttc" d={`M${lineX - 4.5} ${base + 5}h9l-4.5 -6z`} />
              {d.load > 0 && <circle class="cl-halo cl-dot--load" cx={lineX} cy={yOf(g, d.load)} r="8.5" />}
              {word && <circle class="cl-halo cl-dot--tol" cx={lineX} cy={yOf(g, d.tolerance)} r="8.5" />}
              {word && <circle class="cl-halo cl-dot--str" cx={lineX} cy={yOf(g, d.strain)} r="8.5" />}
              {d.load > 0 && <circle class="cl-dot cl-dot--load" cx={lineX} cy={yOf(g, d.load)} r="4.2" />}
              {word && <circle class="cl-dot cl-dot--tol" cx={lineX} cy={yOf(g, d.tolerance)} r="4.2" />}
              {word && <circle class="cl-dot cl-dot--str" cx={lineX} cy={yOf(g, d.strain)} r="4.2" />}
            </svg>
          )}
        </div>
        <p class="sr-only" aria-live="polite" data-testid="cl-said">{said}</p>
      </section>
      <section class="card fcard cl cl-glass" aria-label="The day under the line" data-testid="cl-day">
        <div class="cl-pills">
          <span class="cl-pill" data-testid="cl-date">{when}</span>
          <span class={`cl-pill ${word ? `cl-pill--w ${WORD_CLASS[word]}` : 'cl-pill--wait'}`} data-testid="cl-word">{word ? <><i aria-hidden="true" />{word}</> : lines ? 'Not enough yet' : 'Needs settings'}</span>
        </div>
        <p class="cl-means" data-testid="cl-means">
          {word
            ? WORD_MEANS[word]
            : lines
              ? <>Strain, Tolerance and the word need 3 workouts with heart rate in 28 days: <b>{d.sessions28} so far</b>.</>
              : 'Strain, Tolerance and the word wait for your heart-rate settings.'}
        </p>
        <div class="cl-vals cl-vals--line">
          <div data-testid="cl-load"><i class="cl-k-load" /><span>Cardio Load<small>{ws.length ? `${ws.length} ${ws.length === 1 ? 'workout' : 'workouts'} that day` : 'no workout that day'}</small></span><b>{Math.round(d.load)}</b></div>
          <div data-testid="cl-strain"><i class="cl-k-str" /><span>Strain<small>7-day average</small></span><b>{word ? Math.round(d.strain) : '–'}</b></div>
          <div data-testid="cl-tol"><i class="cl-k-tol" /><span>Tolerance<small>28-day average</small></span><b>{word ? Math.round(d.tolerance) : '–'}</b></div>
        </div>
      </section>
      {ws.length > 0 && (
        <ul class="cl cl-rows" aria-label={`Workouts on ${when}`}>
          {ws.map((s) => {
            const step = stepFor(live, s);
            const k = step ? STEPS.findIndex((x) => x.step === step) : -1;
            const min = minutesOf(s);
            const name = sportName(s.kind);
            return (
              <li key={s.id ?? s.start}>
                <a class="cl-row" href={`#/train/workout/${s.id}`} data-testid="cl-row">
                  <span class="cl-ic" aria-hidden="true"><Icon d={sportIcon(name)} size={18} /></span>
                  <span class="cl-r1"><b>{name}</b><span>{time(s.start)}{s.end ? `–${time(s.end)}` : ''}</span></span>
                  <span class="cl-r2">
                    {min !== undefined && <b>{durationText(min)}</b>}
                    {k >= 0 && <span class="cl-steps" aria-hidden="true">{STEPS.map((_, j) => <i key={j} class={j <= k ? 'on' : ''} />)}</span>}
                    <span>{step ? `${step.toLowerCase()} for you · ` : 'Cardio Load '}<b>{Math.round(s.load!)}</b></span>
                  </span>
                  <span class="cl-go" aria-hidden="true">›</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {without > 0 && <p class="small cl-without" data-testid="cl-without">{without} more {without === 1 ? 'workout' : 'workouts'} that day without a Cardio Load (no heart rate, or a setting missing).</p>}
    </>
  );
}

/** The ⓘ on the chart (1.10.0-alpha.55, board 138): the chart's legend and the words, moved off the screen. */
export function BuildupInfo() {
  return (
    <InfoButton label="About Cardio Load" title="About Cardio Load" testid="cl-info">
      <CardioWords />
      <p class="info-note">The words are Polar’s method, worked out on your phone; they need 3 workouts with heart rate in 28 days. They say how your last 7 days compare with your last 28, nothing more.</p>
    </InfoButton>
  );
}
