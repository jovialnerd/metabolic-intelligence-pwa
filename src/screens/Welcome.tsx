import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import './Welcome.css';
import art from './welcome/art.json';
import N from './welcome/numbers.json';
import { CAP_WORD, CAPS3D, capGraph, startMap3d, supports3d, type Cap3d, type Map3d } from './welcome/map3d';

/**
 * The welcome (design boards 68–71, 1.10.0-alpha.31): four screens before onboarding's three steps on a new phone,
 * and again from You › Your setup › Replay the welcome, which writes nothing. The pictures are the design's own,
 * kept as SVG markup (welcome/art.json): screen 1's map redraws for the capacity you tap, and every picture draws
 * itself in, then a slow light runs along its lines. Reduced motion shows them still.
 *
 * 1.10.0-alpha.60 (a trial, Nova 23 December): screen 1's map is drawn in 3D where WebGL2 exists and Reduce Motion is
 * off (welcome/map3d.ts); everywhere else, and if the 3D map fails to start, the drawn map stays.
 *
 * 1.10.0-alpha.77 (Phase 18, boards 183–185; Nova, 26 December): one arc, you today and you tomorrow: the promise,
 * trust, today, tomorrow. One headline and one sentence each, the rest folded into How it works. Screen 1's map starts
 * from You (the 3D map wears the same You above and the studies below). The numbers are the data pack's
 * (welcome/numbers.json and the pictures, both written by scripts/welcome-art.py).
 */

type Cap = keyof typeof art.w1;
const isCap = (x: string | null): x is Cap => !!x && x in art.w1;

const n = (x: number) => x.toLocaleString('en-US');
interface Page {
  pic: () => string;
  head: string;
  lead: string;
  how: JSX.Element;
}
const PAGES: Page[] = [
  {
    pic: () => '',
    head: 'Decode your biology. Direct your tomorrow.',
    lead: 'We unify multi-domain longevity science into clear models, helping you monitor what matters and turn today’s choices into steps toward lasting vitality.',
    how: (
      <>
        Your goal sets the capacity to watch. Each capacity runs on cell systems, each system shows in biomarker categories, and each category rests on the studies behind it: <b>{n(N.markers)} markers</b> in <b>{N.categories} categories</b>.
      </>
    )
  },
  {
    pic: () => art.w2,
    head: 'Only what holds up.',
    lead: 'Every food, supplement and practice is graded on recent studies independent of industry, and every number names its study.',
    how: (
      <>
        Of <b>{n(N.screened)} studies screened</b>, <b>{n(N.qualifying)} qualify</b>: published 2024 to 2026 and not paid for by industry. A Keep or a Conditional needs at least five. Supplements are checked for NSF Certified for Sport, and every stack is checked against the strictest upper limits.
      </>
    )
  },
  {
    pic: () => art.w3,
    head: 'Your morning, lined up.',
    lead: 'Last night’s sleep and yesterday’s food and doses, beside this morning’s check-in and quick test, then today’s plan.',
    how: (
      <>
        The check-in takes two minutes and the quick test about one, chosen for your sport. After <b>14 mornings</b> you see what came before your best ones: patterns to test, not proof.
      </>
    )
  },
  {
    pic: () => art.w4,
    head: 'What you’ll know, and\u00a0when.',
    lead: 'The longer you use it, the more your own data shows. All of it stays on this phone.',
    how: (
      <>
        No account and no analytics. A backup is a file you keep. Nothing leaves the phone unless you tap Share.
      </>
    )
  }
];
/**
 * Screen 1's map in 3D. The capacities are a fixed row of real buttons above the drawing, never moving targets, so
 * tapping and the keyboard work as before; the drawing turns to the one chosen.
 */
function Map3D({ cap, host, onPick, onFail }: { cap: Cap3d; host: { current: HTMLDivElement | null }; onPick: (e: Event, key: boolean) => void; onFail: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const ctl = useRef<Map3d | null>(null);
  useEffect(() => {
    try {
      ctl.current = startMap3d(canvas.current!, labels.current!, cap);
    } catch {
      ctl.current = null;
    }
    if (!ctl.current) onFail();
    return () => ctl.current?.stop();
  }, []);
  useEffect(() => ctl.current?.setCap(cap), [cap]);
  const g = capGraph(cap);
  const name = (id: Cap3d) => capGraph(id).name.replace(/ \(.*\)$/, '');
  return (
    <div
      class="w1g w3d"
      ref={host}
      onClick={(e) => onPick(e, false)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick(e, true)}
      data-testid="welcome-map"
      data-cap={cap}
      data-mode="3d"
      role="group"
      aria-label={`${name(cap)}: linked to ${g.systems.length} cell systems and ${g.cats.length} biomarker categories. Tap another capacity to see its links.`}
    >
      <div class="w3d__strip" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art.you }} />
      <div class="w3d__caps">
        {CAPS3D.map((id) => (
          <button key={id} type="button" class={`w3d__cap${id === cap ? ' is-on' : ''}`} data-wcap={id} aria-label={id === cap ? `${name(id)}, selected` : name(id)}>
            {CAP_WORD[id]}
          </button>
        ))}
      </div>
      <div class="w3d__scene">
        <canvas ref={canvas} class="w3d__gl" aria-hidden="true" />
        <div ref={labels} class="w3d__labs" aria-hidden="true" />
      </div>
      <p class="w3d__key" aria-hidden="true"><i class="w3d__dot w3d__dot--sys" />Cellular systems<i class="w3d__dot w3d__dot--cat" />Biomarker categories</p>
      <div class="w3d__strip" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art.studies }} />
    </div>
  );
}

/** `onDone` runs on Skip and after the last screen; `start` opens another screen first (Back from Step 1: the last). */
export function Welcome({ onDone, start = 0 }: { onDone: () => void; start?: number }) {
  const [page, setPage] = useState(start);
  const [cap, setCap] = useState<Cap>('power');
  const [three, setThree] = useState(() => supports3d());
  const head = useRef<HTMLHeadingElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  const first = useRef(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    // The heading takes focus when the screen changes, so a screen reader reads the new one; not on first open.
    if (first.current) first.current = false;
    else head.current?.focus({ preventScroll: true });
  }, [page]);
  useEffect(() => {
    if (!byKey.current) return;
    byKey.current = false;
    map.current?.querySelector<SVGElement>(`[data-wcap="${cap}"]`)?.focus();
  }, [cap]);

  const pick = (e: Event, key: boolean) => {
    const id = (e.target as Element).closest('[data-wcap]')?.getAttribute('data-wcap') ?? null;
    if (!isCap(id)) return;
    e.preventDefault();
    byKey.current = key;
    setCap(id);
  };

  const p = PAGES[page]!;
  const last = page === PAGES.length - 1;
  return (
    <div class="wl-bg">
      <main class="wl" data-testid="welcome" data-page={page + 1}>
        <p class="wl__step">
          {page + 1} of {PAGES.length}
          {page === 0 && <span class="wl__hint">Tap a capacity</span>}
        </p>
        {page === 0 && three ? (
          <Map3D cap={cap} host={map} onPick={pick} onFail={() => setThree(false)} />
        ) : page === 0 ? (
          <div
            class="w1g"
            ref={map}
            onClick={(e) => pick(e, false)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pick(e, true)}
            data-testid="welcome-map"
            data-cap={cap}
            dangerouslySetInnerHTML={{ __html: art.w1[cap] }}
          />
        ) : (
          <div class="wl__art" dangerouslySetInnerHTML={{ __html: p.pic() }} />
        )}
        <h1 class="wl__head wl__head--short" tabIndex={-1} ref={head} data-testid="welcome-head">{p.head}</h1>
        <p class="wl__lead" data-testid="welcome-lead">{p.lead}</p>
        <details class="wl__fold" key={page} data-testid="welcome-how">
          <summary>How it works</summary>
          <p class="wl__how">{p.how}</p>
        </details>
        <div class="wl__foot">
          <span class="wl__dots" role="img" aria-label={`Screen ${page + 1} of ${PAGES.length}`}>
            {PAGES.map((_, i) => <i key={i} class={i === page ? 'on' : undefined} />)}
          </span>
          {!last && <button type="button" class="wl__skip" onClick={onDone} data-testid="welcome-skip">Skip</button>}
          {last ? (
            <button type="button" class="wl__next wl__next--cta" onClick={onDone} data-testid="welcome-start">Make It Mine ›</button>
          ) : (
            <button type="button" class="wl__next" onClick={() => setPage(page + 1)} data-testid="welcome-next">Next ›</button>
          )}
        </div>
      </main>
    </div>
  );
}
