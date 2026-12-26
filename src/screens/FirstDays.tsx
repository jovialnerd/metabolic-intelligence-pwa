import './FirstDays.css';
import './hero.css';

/**
 * Shared by the first days' screens (design boards 72–78, 1.10.0-alpha.31): the blueprint, My Focus's first-week
 * cards, a capacity's map and the check-in's quick test. Importing this brings in their styles.
 */

export const FD_ICON = {
  key: 'M7.5 15.5a4 4 0 1 0 0-.01M10.4 12.6 20 3M16 7l3 3M13.5 9.5l2 2',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2',
  bars: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  sun: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z',
  pulse: 'M3 12h4l3 8 4-16 3 8h4',
  watch: 'M8 6V3h8v3M8 18v3h8v-3M6 6h12v12H6zM12 9v3l2 1.5',
  scale: 'M4 5h16v15H4zM8.5 10a3.5 3.5 0 0 1 7 0M12 10l1.6-1.6',
  flask: 'M9 3h6M10 3v6l-5.2 9a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9V3M7.3 15h9.4',
  chair: 'M7 3v9h10V3M6 12h12M7 12v9M17 12v9M7 16.5h10',
  run: 'M14.5 3.2a1.7 1.7 0 1 0 .01 0M8.5 9.5l4.2-1.6 3.1 3.6 3.2.6M12.7 7.9 10.6 13M10.6 13l3.2 3.1-1 4.9M10.6 13l-3 4.2H4.5',
  stack: 'M12 3 2 8l10 5 10-5-10-5zM2 13l10 5 10-5M2 18l10 5 10-5',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 21a8 8 0 0 1 16 0',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z'
} as const;

/** Each capacity's icon in the blueprint (board 75). */
export const CAP_ICON: Record<string, string> = {
  aerobic: FD_ICON.pulse, strength: FD_ICON.stack, power: FD_ICON.run, recovery: FD_ICON.moon,
  protein: FD_ICON.stack, metabolic: FD_ICON.drop, injury: FD_ICON.person, neuromuscular: FD_ICON.bolt
};

/** A 24-pixel line icon, as the design draws them. */
export function FdIcon({ d, class: cls, size = 20 }: { d: string; class?: string; size?: number }) {
  return (
    <svg class={cls} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path d={d} />
    </svg>
  );
}

/** Seven dots, the done ones filled: the mornings before the day pairs start. */
export function Track({ done, of, label }: { done: number; of: number; label: string }) {
  const n = Math.max(of, 2);
  const pct = (i: number) => (i / (n - 1)) * 100;
  const d = Math.min(done, n);
  return (
    <div class="track" role="img" aria-label={label}>
      <span class="track__fill" style={{ width: `${d > 1 ? pct(d - 1) : 0}%` }} />
      {Array.from({ length: n }, (_, i) => (
        <span key={i} class={`track__dot${i < d ? ' is-done' : ''}${i === d - 1 ? ' is-last' : ''}`} style={{ left: `${pct(i)}%` }} />
      ))}
    </div>
  );
}
