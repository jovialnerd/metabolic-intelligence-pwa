import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { commitImport, planImport, undoImport } from '../../src/import/pipeline';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { labs, labsTemplateCsv } from '../../src/import/sources/labs';
import { dexa, nutrition } from '../../src/import/sources/wide';

const opened: PersonalDB[] = [];
let n = 0;
afterEach(async () => {
  for (const d of opened.splice(0)) { d.close(); await Dexie.delete(d.name); }
});
const db = () => { const d = openPersonalDb(`labs-${n++}`); opened.push(d); return d; };
const csv = (text: string, name: string) => openSource(new Blob([text]), name);

const LABS = `draw_date,lab,marker,value,unit,ref_low,ref_high,fasting
2026-01-01,EXAMPLE,albumin,43,g/L,35,50,yes
2026-12-08,LifeLabs,albumin,4.3,g/dL,3.5,5.0,yes
2026-12-08,LifeLabs,hs-CRP,0.9,mg/L,,3.0,yes
2026-12-08,LifeLabs,glucose,92,mg/dL,70,99,yes
2026-12-08,LifeLabs,HbA1c,36,mmol/mol,,,yes
2026-12-08,LifeLabs,BUN,15,mg/dL BUN,,,yes
2026-12-08,LifeLabs,creatinine,1.05,mg/dL,0.7,1.3,
2026-12-08,LifeLabs,Lp(a),75,nmol/L,,,
2026-12-08,LifeLabs,ldl,2.6,mmol/L,,,
,,uric_acid,,µmol/L,,,
2026-12-08,LifeLabs,shoe size,44,,,,
2026-12-08,LifeLabs,lpa_nmol,30,mg/dL,,,
08/12/2026,LifeLabs,hdl,1.5,mmol/L,,,
2026-12-08,LifeLabs,tsh,"1,2",mU/L,,,
`;

describe('labs.csv', () => {
  it('is recognised by its header and by nothing else', async () => {
    const src = await csv(LABS, 'labs.csv');
    expect(recognise(src)?.adapter.id).toBe('lab');
    expect(recognise(await csv(labsTemplateCsv(), 'labs.csv'))?.adapter.id).toBe('lab');
  });
  it('converts units, keeps what was typed, the lab and its range; skips the example and blank rows', async () => {
    const p = await labs.parse(await csv(LABS, 'labs.csv'));
    const by = Object.fromEntries(p.observations.map((o) => [o.metric, o]));
    expect(p.observations.map((o) => o.metric)).toEqual(['albumin', 'crp', 'glucose', 'hba1c', 'urea', 'creatinine', 'lpa_nmol', 'ldl']);
    expect(by.albumin).toMatchObject({ value: 43, unit: 'g/L', originalValue: '4.3', originalUnit: 'g/dL', refLow: 35, refHigh: 50, lab: 'LifeLabs', fasting: true, tier: 'R', source: 'lab', date: '2026-12-08' });
    expect(by.crp).toMatchObject({ value: 0.9, refHigh: 3 });
    expect(by.glucose!.value).toBeCloseTo(5.107, 3);
    expect(by.hba1c!.value).toBeCloseTo(5.445, 3);
    expect(by.urea!.value).toBeCloseTo(5.3545, 3);
    expect(by.creatinine).toMatchObject({ value: expect.closeTo(92.82, 1), refLow: expect.closeTo(61.88, 1) });
    expect(by.creatinine!.fasting).toBeUndefined();
  });
  it('says why each left-out row was left out', async () => {
    const p = await labs.parse(await csv(LABS, 'labs.csv'));
    const why = p.skipped.map((s) => `${s.why}: ${s.what}`).join('\n');
    expect(why).toMatch(/not a marker this app knows: 1 row \(shoe size\)/);
    expect(why).toMatch(/unit is not one the marker accepts: 1 row \(Lp\(a\) in "mg\/dL"/);
    expect(why).toMatch(/YYYY-MM-DD: 1 row \(HDL-C "08\/12\/2026"\)/);
    expect(why).toMatch(/not a number.*TSH "1,2"/);
  });
  it('a second import adds nothing, and Undo removes the batch', async () => {
    const d = db();
    const first = await commitImport(d, await planImport(d, await labs.parse(await csv(LABS, 'labs.csv'))));
    expect(first.added).toBe(8);
    const again = await planImport(d, await labs.parse(await csv(LABS, 'labs.csv')));
    expect(again.add).toHaveLength(0);
    expect(again.duplicates).toBe(8);
    await undoImport(d, first.batchId);
    expect(await d.markerLogs.count()).toBe(0);
  });
});

describe('dexa.csv and nutrition.csv', () => {
  it('templates are recognised, and their example rows are skipped', async () => {
    for (const a of [dexa, nutrition]) {
      const src = await csv(a.templateCsv(), a.templateName);
      expect(recognise(src)?.adapter.id).toBe(a.id);
      expect((await a.parse(src)).observations).toHaveLength(0);
    }
  });
  it('dexa: one row per scan, tier S, not an estimate', async () => {
    const p = await dexa.parse(await csv('scan_date,bmd_spine,t_score,alm_kg,vat_kg\n2026-11-20,1.18,-0.3,32.1,\n', 'dexa.csv'));
    expect(p.observations).toEqual([
      expect.objectContaining({ metric: 'dexa_bmd_spine', value: 1.18, tier: 'S', source: 'dexa', date: '2026-11-20' }),
      expect.objectContaining({ metric: 'dexa_t_score', value: -0.3 }),
      expect.objectContaining({ metric: 'dexa_alm', value: 32.1 })
    ]);
    expect(p.observations.some((o) => o.estimate)).toBe(false);
  });
  it('nutrition: daily food totals, fibre or fiber, unknown columns named', async () => {
    const p = await nutrition.parse(await csv('date,kcal,protein_g,fiber_g,se_ug,water_ml\n2026-12-01,2400,150,38,95,2000\n2026-12-02,,140,,,\n', 'nutrition.csv'));
    expect(p.observations.map((o) => `${o.date} ${o.metric} ${o.value}`)).toEqual([
      '2026-12-01 diet_kcal 2400', '2026-12-01 diet_protein 150', '2026-12-01 diet_fibre 38', '2026-12-01 diet_selenium 95', '2026-12-02 diet_protein 140'
    ]);
    expect(p.warnings.join(' ')).toMatch(/ignored: water_ml/);
  });
});
