import { describe, expect, it } from 'vitest';
import type { StackItem } from '../../src/data/db';
import { activeStack, type StackChoice } from '../../src/stack/active';
import { keptChanges } from '../../src/stack/keep';
import { pack } from './pack';

/**
 * 1.10.0-alpha.61, Nova's choice for stack items the v03 workbook changed: flag them and keep them as pack v09 had
 * them until you change them. Pack v10 carries the v09 verdict and amount of every item that was in v09.
 */
const keep = { from: 'v09', date: '2026-12-23', lastId: 10 };
const core: StackChoice = { mode: 'core', gate: true, keep };
const full: StackChoice = { mode: 'full', gate: true, keep };
const row = (over: Partial<StackItem>): StackItem => ({ id: 11, effectiveDate: '2026-12-23', ingredientId: 'I02', product: 'x', dose: 4, unit: 'g', window: 'breakfast', nsf: 'Y', status: 'active', ...over });
const ids = (c: StackChoice, rows: StackItem[] = []) => activeStack(pack, c, rows, '2026-12-24').map((i) => `${i.ingredient.id} ${i.doseG}`);

describe('stack items kept from the previous pack', () => {
  it('a fresh phone (no previous pack) gets v10 as it is', () => {
    expect(ids({ mode: 'core', gate: true })).toEqual(['I01 5', 'I05 25', 'I06 1.8', 'I07 0.5', 'I10 15', 'I11 0.01']);
  });

  it('a phone that ran v09 keeps its core stack: beta-alanine stays, beetroot keeps 5 g', () => {
    expect(ids(core)).toEqual(['I01 5', 'I02 4', 'I05 25', 'I06 1.8', 'I07 0.5', 'I10 5', 'I11 0.01']);
    const k = keptChanges(pack, core, []);
    expect(k.map((x) => `${x.ingredient.id} ${x.what.join('+')}`)).toEqual(['I02 verdict+stack', 'I10 verdict+amount']);
    const beet = k.find((x) => x.ingredient.id === 'I10')!;
    expect([beet.was.verdict, beet.now.verdict, beet.was.doseG, beet.now.doseG]).toEqual(['Keep, fix dose', 'Recommended food', 5, 15]);
  });

  it('the full stack flags the items that left it and the one that joined', () => {
    const k = keptChanges(pack, full, []);
    const by = (id: string) => k.find((x) => x.ingredient.id === id);
    // chlorella and cinnamon were Conditional and stay in the full stack as food powders; L-theanine's amount changed
    expect(by('I37')?.what).toEqual(['amount']);
    expect(by('I10')?.what).toEqual(['verdict', 'amount']);
    expect(k.every((x) => x.was.inStack || x.now.inStack)).toBe(true);
    // while kept, an item counts with the previous amount on every screen that calls activeStack
    expect(activeStack(pack, full, [], '2026-12-24').find((i) => i.ingredient.id === 'I37')?.doseG).toBe(0.3);
  });

  it('a row added after the swap settles an item: taking v10 drops beta-alanine from core, keeping it holds it', () => {
    expect(ids(core, [row({ status: 'stopped' })])).not.toContain('I02 4');
    expect(ids(core, [row({ status: 'active', dose: 4 })])).toContain('I02 4');
    expect(keptChanges(pack, core, [row({ status: 'active', dose: 4 })]).map((x) => x.ingredient.id)).toEqual(['I10']);
    // a dose set before the swap (id at or below lastId) does not settle the item, and still sets the dose
    expect(ids(core, [row({ id: 3, ingredientId: 'I10', dose: 7 })])).toContain('I10 7');
    expect(keptChanges(pack, core, [row({ id: 3, ingredientId: 'I10', dose: 7 })]).map((x) => x.ingredient.id)).toContain('I10');
  });
});

describe('recording the swap', () => {
  it('records it once, when a schema-2 pack replaces an older one; a schema-1 pack or a fresh phone records nothing', async () => {
    const { noteSwap } = await import('../../src/stack/keep');
    const { getSetting, KEEP_KEY, stackChoice } = await import('../../src/data/settings');
    const { personalDb } = await import('../../src/data/personal');
    const { packV09 } = await import('./pack');
    await personalDb().settings.delete(KEEP_KEY);
    await noteSwap(packV09, ['v08']);
    expect(await getSetting(KEEP_KEY, null)).toBeNull();
    await noteSwap(pack, []);
    expect(await getSetting(KEEP_KEY, null)).toBeNull();
    const id = (await personalDb().stackConfig.add(row({ id: undefined }))) as number;
    await noteSwap(pack, ['v09']);
    const k = await getSetting<{ from: string; lastId: number } | null>(KEEP_KEY, null);
    expect(k).toMatchObject({ from: 'v09', lastId: id });
    expect(stackChoice.value.keep).toMatchObject({ from: 'v09' });
    await noteSwap(pack, ['v08']); // only once
    expect((await getSetting<{ from: string } | null>(KEEP_KEY, null))?.from).toBe('v09');
  });
});
