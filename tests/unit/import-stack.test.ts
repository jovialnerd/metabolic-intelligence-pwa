import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { commitImport, planImport, undoImport } from '../../src/import/pipeline';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { stack, stackTemplateCsv, windowId } from '../../src/import/sources/stack';
import { labsTemplateCsv } from '../../src/import/sources/labs';
import { dexa, nutrition } from '../../src/import/sources/wide';
import { morningTemplateCsv } from '../../src/import/morning';
import { activeStack } from '../../src/stack/active';
import { stackContext } from '../../src/stack/import-context';
import { pack } from './pack';

const opened: PersonalDB[] = [];
let n = 0;
afterEach(async () => {
  for (const d of opened.splice(0)) { d.close(); await Dexie.delete(d.name); }
});
const db = () => { const d = openPersonalDb(`stack-${n++}`); opened.push(d); return d; };
const csv = (text: string, name = 'stack.csv') => openSource(new Blob([text]), name);
const FULL = { mode: 'full' as const, gate: false };
const ctx = { stack: stackContext(pack, FULL) };

const STACK = `effective_date,ingredient,dose,unit,window,status,product,reason
EXAMPLE (one row per change),Magnesium Glycinate,300,mg,winddown,active,,
2026-11-01,Magnesium Glycinate,300,mg,Wind-down,active,Thorne Mg Bisglycinate,UL flag
2026-11-01,i01,3,g,,active,,
2026-11-15,Beta-Alanine,,,,stopped,,
2026-11-20,Vitamin C,250,mg,breakfast,,,
2026-11-20,Unobtainium,5,g,,,,
2026-11-21,Creatine Monohydrate,5,kg,,,,
11/22/2026,Creatine Monohydrate,5,g,,,,
2026-11-23,Creatine Monohydrate,5,g,brunch,,,
`;

describe('stack.csv', () => {
  it('is recognised by its header, the template too, and no other template is taken for it', async () => {
    expect(recognise(await csv(STACK))?.adapter.id).toBe('stack');
    expect(recognise(await csv(stackTemplateCsv()))?.adapter.id).toBe('stack');
    for (const [text, name] of [[labsTemplateCsv(), 'labs.csv'], [dexa.templateCsv(), 'dexa.csv'], [nutrition.templateCsv(), 'nutrition.csv'], [morningTemplateCsv(), 'polar_daily.csv']] as const) {
      expect(recognise(await csv(text, name))?.adapter.id).not.toBe('stack');
    }
  });

  it('reads doses in g, mg and µg as grams; window by id or label; skips the example and says why rows were left out', async () => {
    const p = await stack.parse(await csv(STACK));
    expect(p.stack).toHaveLength(5);
    expect(p.stack![0]).toEqual({ effectiveDate: '2026-11-01', ingredient: 'Magnesium Glycinate', doseG: 0.3, window: 'winddown', status: 'active', product: 'Thorne Mg Bisglycinate', reason: 'UL flag' });
    expect(p.stack![2]).toEqual({ effectiveDate: '2026-11-15', ingredient: 'Beta-Alanine', doseG: 0, status: 'stopped' });
    expect(p.stack![3]!.doseG).toBeCloseTo(0.25, 9);
    expect(p.warnings[0]).toMatch(/^3 rows left out: .*unit "kg".*YYYY-MM-DD.*window "brunch"/);
    expect(windowId('Pre-training')).toBe('pre');
    expect(windowId('dinner')).toBe('dinner');
    expect(windowId('elevenses')).toBeUndefined();
  });

  it('matches the data pack by id or name, and leaves out names it does not have', async () => {
    const d = db();
    const plan = await planImport(d, await stack.parse(await csv(STACK)), ctx);
    expect(plan.addStack.map((s) => s.ingredientId)).toEqual(['I07', 'I01', 'I02', 'I08']);
    expect(plan.addStack[0]).toMatchObject({ dose: 0.3, unit: 'g', window: 'winddown', product: 'Thorne Mg Bisglycinate', nsf: expect.any(String) });
    expect(plan.addStack[1]!.window).toBeTruthy(); // the data pack's own window
    expect(plan.skipped[0]).toMatchObject({ count: 1, why: expect.stringContaining(`not in data pack ${pack.pack}: Unobtainium`) });
  });

  it('without the data pack, nothing is guessed', async () => {
    const plan = await planImport(db(), await stack.parse(await csv(STACK)));
    expect(plan.addStack).toHaveLength(0);
    expect(plan.skipped[0]!.why).toMatch(/data pack is not loaded/);
  });

  it('writes dated changes the Stack uses; a second import adds nothing; a changed dose and a tenfold dose are held; Undo removes the batch', async () => {
    const d = db();
    const first = await planImport(d, await stack.parse(await csv(STACK)), ctx);
    const r = await commitImport(d, first);
    expect(r.stackAdded).toBe(4);
    const rows = await d.stackConfig.toArray();
    const mg = activeStack(pack, FULL, rows, '2026-12-01').find((i) => i.ingredient.id === 'I07');
    expect(mg?.doseG).toBeCloseTo(0.3, 9);
    expect(activeStack(pack, FULL, rows, '2026-12-01').some((i) => i.ingredient.id === 'I02')).toBe(false); // stopped
    expect(activeStack(pack, FULL, rows, '2026-10-01').find((i) => i.ingredient.id === 'I07')?.doseG).toBe(pack.ingredients.find((i) => i.id === 'I07')!.doseG); // before the change: the pack's dose

    const again = await planImport(d, await stack.parse(await csv(STACK)), ctx);
    expect(again.addStack).toHaveLength(0);
    expect(again.held).toHaveLength(0);
    expect(again.duplicates).toBe(4);

    const edited = STACK.replace('2026-11-01,Magnesium Glycinate,300,mg', '2026-11-01,Magnesium Glycinate,200,mg') + '2026-12-01,Omega-3 Fish Oil,20,g,,,,\n';
    const third = await planImport(d, await stack.parse(await csv(edited)), ctx);
    expect(third.held.map((h) => h.kind)).toEqual(['changed', 'out_of_range']);
    expect(third.held[0]!.reason).toBe('Stored 300 mg (winddown), file has 200 mg (winddown).');
    expect(third.held[1]!.reason).toMatch(new RegExp(`more than 10 times the ${pack.pack} dose`));
    const kept = await commitImport(d, third, new Set([third.held[0]!.key]));
    expect(kept.stackAdded).toBe(1);
    expect(activeStack(pack, FULL, await d.stackConfig.toArray(), '2026-12-01').find((i) => i.ingredient.id === 'I07')?.doseG).toBeCloseTo(0.2, 9);

    await undoImport(d, kept.batchId);
    expect(activeStack(pack, FULL, await d.stackConfig.toArray(), '2026-12-01').find((i) => i.ingredient.id === 'I07')?.doseG).toBeCloseTo(0.3, 9);
    await undoImport(d, r.batchId);
    expect(await d.stackConfig.count()).toBe(0);
  });

  it('warns when a row names an ingredient outside the chosen stack', async () => {
    const core = { stack: stackContext(pack, { mode: 'core', gate: true }) };
    const outside = pack.ingredients.find((i) => i.doseG !== null && !i.stack.coreGated)!;
    const plan = await planImport(db(), await stack.parse(await csv(`effective_date,ingredient,dose,unit\n2026-12-01,${outside.id},${outside.doseG},g\n`)), core);
    expect(plan.addStack).toHaveLength(1);
    expect(plan.warnings.join(' ')).toContain(`Not in your stack (Core with the NSF gate)`);
  });
});
