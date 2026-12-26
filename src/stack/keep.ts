import type { StackItem } from '../data/db';
import type { DataPack, Ingredient } from '../data/pack-types';
import { personalDb } from '../data/personal';
import { getSetting, KEEP_KEY, setSetting, stackChoice, touch } from '../data/settings';
import { packRole, prevRole } from '../content/verdicts';
import { localDay } from '../ui/day';
import { activeStack, changesInEffect, stackKey, wasInStack, type StackChoice, type StackKeep } from './active';
import { windowsFor } from './windows';

/**
 * Stack items a new workbook changed (1.10.0-alpha.61). Nova chose "flag, keep as is": on a phone that ran a schema-1
 * pack, each item whose verdict, stack or daily amount changed keeps the previous pack's place and amount, shows its
 * old and new verdict and why, and stays so until you change it here or in Change a dose.
 */

/** Records the swap once, when a schema-2 pack replaces an older pack on this phone. */
export async function noteSwap(p: DataPack, replaced: string[]): Promise<void> {
  if (p.schema !== 2 || !replaced.length) return;
  if (await getSetting<StackKeep | null>(KEEP_KEY, null)) return;
  const last = (await personalDb().stackConfig.orderBy('id').last())?.id ?? 0;
  const keep: StackKeep = { from: replaced[replaced.length - 1]!, date: localDay(), lastId: last };
  await setSetting(KEEP_KEY, keep);
  stackChoice.value = { ...stackChoice.value, keep };
  touch();
}

export interface KeptChange {
  ingredient: Ingredient;
  was: { verdict: string; role: 'Core' | 'Full' | 'None'; doseG: number | null; inStack: boolean };
  now: { verdict: string; role: 'Core' | 'Full' | 'None'; doseG: number | null; inStack: boolean };
  /** What changed, in the order shown. */
  what: ('verdict' | 'stack' | 'amount')[];
}

/** The items still kept from the previous pack for this choice: in either stack, something changed, not yet acted on. */
export function keptChanges(p: DataPack, choice: StackChoice, rows: StackItem[], date = localDay()): KeptChange[] {
  const k = choice.keep;
  if (!k) return [];
  const key = stackKey(choice);
  const changes = changesInEffect(rows, date);
  const out: KeptChange[] = [];
  for (const i of p.ingredients) {
    if (i.prevVerdict === undefined) continue;
    const c = changes.get(i.id);
    if (c && (c.id ?? 0) > k.lastId) continue;
    const wasIn = wasInStack(i, choice);
    const nowIn = !!i.stack[key] && i.doseG !== null;
    if (!wasIn && !nowIn) continue;
    const was = { verdict: i.prevVerdict ?? 'Not in the previous workbook', role: prevRole(i) ?? 'None', doseG: i.prevDoseG ?? null, inStack: wasIn };
    const now = { verdict: i.verdict, role: packRole(i), doseG: i.doseG, inStack: nowIn };
    const what: KeptChange['what'] = [];
    if (was.verdict !== now.verdict) what.push('verdict');
    if (was.inStack !== now.inStack || was.role !== now.role) what.push('stack');
    if (wasIn && nowIn && was.doseG !== now.doseG) what.push('amount');
    if (what.length) out.push({ ingredient: i, was, now, what });
  }
  return out;
}

/**
 * Settles one kept item with a stack row dated today: "new" takes this pack's place and amount, "old" keeps the
 * previous pack's. A dose you set yourself before the swap stays the dose.
 */
export async function settleKept(p: DataPack, choice: StackChoice, rows: StackItem[], k: KeptChange, use: 'new' | 'old'): Promise<void> {
  const side = use === 'new' ? k.now : k.was;
  const current = activeStack(p, choice, rows, localDay()).find((a) => a.ingredient.id === k.ingredient.id);
  const own = current?.change?.status === 'active' ? current.change : undefined;
  const dose = own?.dose ?? side.doseG ?? k.ingredient.doseG ?? 0;
  const i = k.ingredient;
  const row: StackItem = {
    effectiveDate: localDay(),
    ingredientId: i.id,
    product: i.name,
    dose,
    unit: 'g',
    window: own?.window ?? windowsFor(i.id)[0]!.window,
    nsf: i.nsf === 'Yes' ? 'Y' : i.nsf === 'Exempt (food)' ? 'food' : 'N',
    status: side.inStack ? 'active' : 'stopped',
    reason: use === 'new' ? `Took data pack ${p.pack}'s change` : `Kept as data pack ${choice.keep?.from ?? 'before'} had it`
  };
  await personalDb().stackConfig.add(row);
  touch();
}
