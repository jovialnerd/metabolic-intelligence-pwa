import { opensFor, type Opens } from './opens';
import { planOf } from './polar';
import type { Setup } from './rules';

/** Where each screen opens, with the main sport's kind looked up (screens outside the start-up bundle use this). */
export function opensOf(s: Setup | null): Opens & { train: NonNullable<Opens['train']> } {
  const o = opensFor(s, s && !s.kept && s.picks.length ? planOf(s).kind : undefined);
  return { ...o, train: o.train ?? '' };
}
