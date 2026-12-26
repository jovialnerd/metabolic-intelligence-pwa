import { useMemo } from 'preact/hooks';
import { useScience } from '../content/science';
import { pack } from '../data/pack-state';
import { measuredCount } from '../markers/categories';
import { useMarkerRows } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { capShort } from '../setup/blueprint';
import { coachOnly } from '../setup/opens';
import { planOf } from '../setup/polar';
import { setup } from '../setup/setup';
import { capacityByKey, capacityLinks } from './capacity-links';
import { nextBest, type NextBest } from './next-best';

/**
 * Your next best reading, as Map › your capacity works it out (board 87), for Today's Do Next card (board 93) and the
 * Add sheet (board 94), 1.10.0-alpha.49. The same rows, science, capacity and rule as the Map, so the three agree.
 * `firstNode`: nothing behind the capacity is measured and the quick test has no reading yet, so the quick test comes
 * first, as the Map's "Light Your First Node" says.
 */
export interface NextView {
  list: NextBest[];
  short: string;
  capId: string;
  firstNode: boolean;
  test: { title: string; text: string };
  hasWatch: boolean;
}

/** undefined while loading; null where there is none to give (no setup, a kept setup, a coach-only setup). */
export function useNextBest(): NextView | null | undefined {
  const rows = useMarkerRows();
  const sci = useScience();
  const st = setup.value;
  const p = pack.value;
  return useMemo(() => {
    if (!st || st.kept || coachOnly(st)) return null;
    if (!rows || !sci || !p) return undefined;
    const plan = planOf(st);
    const def = capacityByKey(plan.rule.cap);
    if (!def) return null;
    const latest = latestByMetric(rows);
    const links = capacityLinks(def);
    const lit = links.filter((l) => {
      const c = p.categories.find((x) => x.id === l.id);
      return !!c && measuredCount(c, latest).measured > 0;
    }).length;
    const hasWatch = !!st.has?.includes('watch');
    return {
      list: nextBest(links, p.categories, latest, sci, hasWatch),
      short: capShort(def.name),
      capId: def.id,
      firstNode: !latest.has(plan.test.metric) && lit === 0,
      test: { title: plan.test.title, text: plan.test.text },
      hasWatch
    };
  }, [rows, sci, st, p]);
}
