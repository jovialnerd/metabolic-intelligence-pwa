import type { ComponentType } from 'preact';
import { useLayoutEffect, useEffect, useRef, useState } from 'preact/hooks';
import { localDay } from '../ui/day';

/**
 * A screen loaded on first visit, so the start-up bundle stays small. The service worker
 * precaches every chunk, so it opens offline too. While it loads, an empty screen holds the
 * place (a moment on first use only).
 */
export function lazyScreen(load: () => Promise<ComponentType>): ComponentType {
  let Loaded: ComponentType | null = null;
  let pending: Promise<ComponentType> | null = null;
  return function LazyScreen() {
    const [, setReady] = useState(0);
    useEffect(() => {
      if (Loaded) return;
      let live = true;
      pending ??= load().then((c) => (Loaded = c));
      void pending.then(() => live && setReady((n) => n + 1));
      return () => { live = false; };
    }, []);
    return Loaded ? <Loaded /> : <main class="screen" aria-busy="true" />;
  };
}

/**
 * A card as this phone last showed it today (Opening Today, board 157; 1.10.0-alpha.64), kept on the device only
 * (localStorage, this app), as Today's briefing already is. It is drawn, inert and hidden from screen readers, while
 * the card loads, so Today opens with no empty boxes; the live card replaces it. Never yesterday's, and never for
 * more than a few seconds, so a card with nothing to show today does not keep an old picture.
 */
const SNAP_PREFIX = `mi-${import.meta.env.MODE}-snap-`;
const SNAP_MS = 4000;
const CONTENTS = { display: 'contents' } as const;
const HIDDEN = { display: 'none' } as const;

function readSnap(key: string): string | null {
  try {
    const s = JSON.parse(localStorage.getItem(SNAP_PREFIX + key) ?? 'null') as { day?: string; html?: string } | null;
    return s?.day === localDay() && typeof s.html === 'string' ? s.html : null;
  } catch {
    return null;
  }
}

function writeSnap(key: string, html: string): void {
  try {
    // no ids or test hooks in the copy: it is a picture of the card, not a second one
    const clean = html.replace(/\s(?:id|for|data-testid|aria-labelledby|aria-describedby|aria-controls)="[^"]*"/g, '');
    localStorage.setItem(SNAP_PREFIX + key, JSON.stringify({ day: localDay(), html: clean }));
  } catch {
    /* not kept: the next start shows the empty box */
  }
}

/** Part of a screen loaded on first use (a tab or a card), with its props; an empty card holds its place meanwhile. */
/** `quiet`: nothing while it loads, for a card that is usually absent (the payoff card), so nothing jumps. */
/** `snap`: a key under which the card's last look today is kept and drawn while it loads (see above). */
/** `hold`: a height in px kept empty while it loads (Home's tiles, 1.10.0-alpha.70), so nothing below it moves. */
export function lazyPart<P extends object = Record<string, never>>(load: () => Promise<ComponentType<P>>, opts: { quiet?: boolean; snap?: string; hold?: number } = {}): ComponentType<P> {
  let Loaded: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P>> | null = null;
  return function LazyPart(props: P) {
    const [, setReady] = useState(0);
    const ref = useRef<HTMLDivElement>(null);
    const [snap] = useState(() => (opts.snap ? readSnap(opts.snap) : null));
    const [showSnap, setShowSnap] = useState(() => !!snap);
    useEffect(() => {
      if (Loaded) return;
      let live = true;
      pending ??= load().then((c) => (Loaded = c));
      void pending.then(() => live && setReady((n) => n + 1));
      return () => { live = false; };
    }, []);
    useEffect(() => {
      if (!snap) return;
      const t = setTimeout(() => setShowSnap(false), SNAP_MS);
      return () => clearTimeout(t);
    }, []);
    // Once the live card has content, it replaces the picture, and its look is kept for the next start today.
    useLayoutEffect(() => {
      const el = ref.current;
      if (!opts.snap || !el) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const check = () => {
        // a card's own empty box while its data loads does not count as content
        const has = !!el.querySelector(':scope > :not(.fcard--wait):not(.suggest--wait)') && !el.querySelector('[aria-busy="true"]');
        if (has) setShowSnap(false);
        if (has) {
          clearTimeout(timer);
          timer = setTimeout(() => writeSnap(opts.snap!, el.innerHTML), 600);
        }
      };
      check();
      const mo = new MutationObserver(check);
      mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
      return () => {
        mo.disconnect();
        clearTimeout(timer);
      };
    });
    if (!opts.snap) return Loaded ? <Loaded {...props} /> : opts.hold ? <div aria-hidden="true" style={{ height: `${opts.hold}px`, flex: 'none' }} /> : opts.quiet ? null : <div class="card fcard fcard--wait" aria-busy="true" />;
    return (
      <>
        {/* while the picture shows, the live card loads out of sight, so it is never drawn twice */}
        <div class="lazy-snapwrap" style={showSnap && snap ? HIDDEN : CONTENTS} ref={ref}>{Loaded && <Loaded {...props} />}</div>
        {showSnap && snap ? (
          <div class="lazy-snap" style={CONTENTS} inert aria-hidden="true" dangerouslySetInnerHTML={{ __html: snap }} />
        ) : (
          !Loaded && !opts.quiet && <div class="card fcard fcard--wait" aria-busy="true" />
        )}
      </>
    );
  };
}
