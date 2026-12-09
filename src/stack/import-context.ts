import type { DataPack } from '../data/pack-types';
import type { StackContext } from '../import/pipeline';
import { stackKey, type StackChoice } from './active';
import { windowsFor } from './windows';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

/** Match stack.csv ingredients to the data pack: by id, full name, name without its bracket, or an old v04 name. */
export function stackContext(p: DataPack, choice: StackChoice): StackContext {
  const byKey = new Map<string, DataPack['ingredients'][number]>();
  for (const i of p.ingredients) {
    const old = i.v04Names && !i.v04Names.startsWith('—') ? [i.v04Names, i.v04Names.replace(/\s*\(.*\)\s*$/, '')] : [];
    const names = [i.id, i.name, i.name.replace(/\s*\(.*\)\s*$/, ''), ...old];
    for (const n of names) {
      const k = norm(n);
      if (k && !byKey.has(k)) byKey.set(k, i);
    }
  }
  const key = stackKey(choice);
  return {
    find(text) {
      const i = byKey.get(norm(text));
      return i ? { id: i.id, name: i.name, nsf: i.nsf === 'Yes' ? 'Y' : i.nsf === 'Exempt (food)' ? 'food' : 'N', doseG: i.doseG } : undefined;
    },
    defaultWindow: (id) => windowsFor(id)[0]!.window,
    inStack: (id) => p.ingredients.some((i) => i.id === id && i.stack[key]),
    packLabel: p.pack,
    stackLabel: `${choice.mode === 'core' ? 'Core' : 'Full'}${choice.gate ? ' with the NSF gate' : ''}`
  };
}
