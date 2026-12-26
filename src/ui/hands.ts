/**
 * Whether a scroll on a swipe row came from the person (1.10.0-alpha.55). A browser can move a scroller by itself (a
 * full-page capture, restoring a layout, an assistive tool scrolling into view), and the swipe rows read a settled scroll
 * as a choice: such a move landed Today in Motion on yesterday. A row now takes a landing as a choice only within 1.5
 * seconds of a touch, a pointer press, a wheel turn, a key on it, or its own arrows; otherwise it goes back where it was.
 */
export interface Hands {
  /** Something of the person's touched the row in the last 1.5 seconds. */
  recent(): boolean;
  /** The row's own arrows and keys count as the person's. */
  mark(): void;
  stop(): void;
}

const EVENTS = ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointerup', 'wheel', 'keydown'] as const;

export function watchHands(el: HTMLElement): Hands {
  let last = -Infinity;
  const mark = () => {
    last = performance.now();
  };
  for (const e of EVENTS) el.addEventListener(e, mark, { passive: true });
  return {
    recent: () => performance.now() - last < 1500,
    mark,
    stop: () => {
      for (const e of EVENTS) el.removeEventListener(e, mark);
    }
  };
}
