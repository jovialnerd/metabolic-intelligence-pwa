import { CAPACITIES } from '../health/capacities';
import { capacityCategories } from '../markers/categories';
import { metric } from '../metrics/registry';

/** The capacity a setup's map starts at (1.10.0-alpha.31): its name, its index in Health Score, and how many categories feed it. */
export function setupCapacity(capId: string): { id: string; name: string; index: number; cats: number } {
  const index = Math.max(CAPACITIES.findIndex((c) => c.id === capId), 0);
  const c = CAPACITIES[index]!;
  return { id: c.id, name: c.name, index, cats: capacityCategories(c.metrics, c.systems, (m) => metric(m).category).length };
}
