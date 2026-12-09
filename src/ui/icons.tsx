import type { Tab } from '../app/router';

/** Stroke icons from the design canvas (24-unit box). */
const PATHS: Record<Tab, string> = {
  today: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  train: 'M3 12h4l3 8 4-16 3 8h4',
  stack: 'M12 3 2 8l10 5 10-5-10-5zM2 13l10 5 10-5M2 18l10 5 10-5',
  markers: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  library: 'M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM4 16a4 4 0 0 1 4-4h10'
};

export function TabIcon({ tab }: { tab: Tab }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d={PATHS[tab]} />
    </svg>
  );
}
