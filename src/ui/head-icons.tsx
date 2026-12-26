/**
 * Card heads (Phase 11, Nova, 24 December; 1.10.0-alpha.67): every card's head is a leading icon and a small-capital
 * title. A card takes its family's icon, so the set is learned once (board page, Phase 11, "The icons, by family").
 * Section heads take the same form: a star for Your Top Three, a list for More for Today.
 */
export const HEAD = {
  sleep: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM7.5 12h2l1.5-2.5 2 4 1.5-1.5h2',
  move: 'M13 3.5a1.5 1.5 0 1 1 0 .01M9 21l2.5-6 2.5 2v4M7 12l3-3 4 1 2 3h3M10 9l-1.5 5',
  strength: 'M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12',
  food: 'M3 11h18a9 9 0 0 1-18 0zM8 7c0-1 1-2 1-3M12 7c0-1 1-2 1-3M16 7c0-1 1-2 1-3',
  stack: 'M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7zM8.5 8.5l7 7',
  time: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2',
  blood: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  age: 'M7 3h10M7 21h10M8 3c0 4 8 5 8 9s-8 5-8 9M16 3c0 4-8 5-8 9s8 5 8 9',
  evidence: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7',
  insight: 'M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z',
  actions: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  safety: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  setup: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
  share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  top: 'M12 3l2.6 5.6 6 .6-4.5 4 1.3 6-5.4-3.1-5.4 3.1 1.3-6-4.5-4 6-.6z',
  more: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'
} as const;

export type HeadFamily = keyof typeof HEAD;

export function HeadIcon({ f }: { f: HeadFamily }) {
  return (
    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" data-head={f}>
      <path d={HEAD[f]} />
    </svg>
  );
}
