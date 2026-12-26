import { CAPACITIES, type CapacityDef } from './capacities';
import { capacityCategories } from '../markers/categories';
import { metric } from '../metrics/registry';
import { capShort } from '../setup/blueprint';
import { opensFor } from '../setup/opens';
import { planOf } from '../setup/polar';
import { setup } from '../setup/setup';

/**
 * Map › Capacities (navigation build 3, 1.10.0-alpha.43): which categories feed which capacity, both ways. A
 * capacity's categories are the one that measures it, then those its cell systems map to (the BioAge dashboard's
 * Performance Impact tab), as on the capacity's page since 1.10.0-alpha.31.
 */

export interface CapLink { id: number; via: string | null }

export function capacityLinks(c: CapacityDef): CapLink[] {
  return capacityCategories(c.metrics, c.systems, (m) => metric(m).category);
}

/** A capacity by its id ("power") or, for addresses from before 1.10.0-alpha.43, its place in the list ("2"). */
export function capacityByKey(key: string): CapacityDef | undefined {
  if (/^\d+$/.test(key)) return CAPACITIES[Number(key)];
  return CAPACITIES.find((c) => c.id === key);
}

/** The capacities a category feeds, in Health Score order. */
export function capacitiesOf(categoryId: number): CapacityDef[] {
  return CAPACITIES.filter((c) => capacityLinks(c).some((l) => l.id === categoryId));
}

/** "Also feeds Maximal Strength, Recovery Capacity +2": the other capacities a category feeds, or "". */
export function alsoFeeds(categoryId: number, except: string | null): string {
  const others = capacitiesOf(categoryId).filter((c) => c.id !== except).map((c) => capShort(c.name));
  if (!others.length) return '';
  return `${except ? 'Also feeds' : 'Feeds'} ${others.slice(0, 2).join(', ')}${others.length > 2 ? ` +${others.length - 2}` : ''}`;
}

/**
 * Your capacity: the one onboarding's plan leans on; null before onboarding, when it was kept simple, or for a coach,
 * whose Map opens on all 8 (src/setup/opens.ts).
 */
export function yourCapacity(): string | null {
  const st = setup.value;
  return st && opensFor(st).map === 'cap' ? planOf(st).rule.cap : null;
}
