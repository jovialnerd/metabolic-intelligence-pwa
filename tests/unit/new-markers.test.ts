import { describe, expect, it } from 'vitest';
import sciencePack from '../../src/content/science-v1.json';
import { rangeFor, rangePlace, type Science } from '../../src/content/science';
import type { MarkerLog } from '../../src/data/db';
import { labs, labsTemplateCsv } from '../../src/import/sources/labs';
import { openSource } from '../../src/import/source';
import { addHref } from '../../src/markers/add-href';
import { headline, MARKER_METRICS, measuredCount, NEEDS_NOTE, slots, STATUS_LABEL, STATUS_LONG } from '../../src/markers/categories';
import { fromCanonical, METRICS, toCanonical } from '../../src/metrics/registry';
import { needsRanges, watchList } from '../../src/today/watch';
import { pack, packV09 } from './pack';

/**
 * 1.10.0-alpha.57: a marker for each of the seven categories that had none (4, 9, 10, 17, 30, 31, 33), the ranges that
 * raise a warning for the two home readings, and the "needs" categories' wording once their test is measured.
 */
const s = sciencePack as unknown as Science;
const cat = (id: number) => pack.categories.find((c) => c.id === id)!;
const cat09 = (id: number) => packV09.categories.find((c) => c.id === id)!;
const row = (metric: string, value: number, x: Partial<MarkerLog> = {}): MarkerLog => ({ metric, date: '2026-12-10', value, unit: '', source: 'lab', tier: METRICS[metric]?.tier ?? 'R', ...x } as MarkerLog);
const lat = (...rows: MarkerLog[]) => new Map(rows.map((r) => [r.metric, r]));
const where = (m: string) => Object.entries(MARKER_METRICS).filter(([, v]) => v.flat().includes(m)).map(([k]) => Number(k)).sort((a, b) => a - b);

const NEW: [string, number, 'R' | 'S' | 'F', number[]][] = [
  ['calprotectin', 4, 'R', [4]],
  ['nad_blood', 9, 'S', [9]],
  ['il6', 10, 'S', [3, 10, 31]],
  ['spo2', 17, 'F', [17]],
  ['bicarbonate', 17, 'R', [17]],
  ['gsh_gssg', 30, 'S', [30]],
  ['gdf15', 31, 'S', [31]],
  ['visual_acuity', 33, 'F', [33]],
  ['iop', 33, 'R', [33]]
];

describe('the seven categories that had no marker', () => {
  it('each new metric is registered with its category and tier, and sits under the marker the data pack names', () => {
    for (const [id, category, tier, cats] of NEW) {
      expect(METRICS[id], id).toMatchObject({ category, tier, list: true });
      expect(where(id), id).toEqual(cats);
    }
    // pack v09's positions (MARKER_METRICS)
    expect(cat09(4).markers[0]!.name).toMatch(/calprotectin/i);
    expect(cat09(9).markers[0]!.name).toMatch(/NAD\+/);
    expect(cat09(10).markers[0]!.name).toMatch(/IL-6/);
    expect(cat09(17).markers[0]!.name).toMatch(/SpO₂/);
    expect(cat09(17).markers[2]!.name).toMatch(/bicarbonate/i);
    expect(cat09(30).markers[0]!.name).toMatch(/GSH\/GSSG/);
    expect(cat09(31).markers[0]!.name).toMatch(/GDF-15/);
    expect(cat09(33).markers[0]!.name).toMatch(/acuity/i);
    expect(cat09(33).markers[1]!.name).toMatch(/intraocular pressure/i);
    // pack v10 maps by name (MARKER_METRICS_BY_NAME); whole-blood NAD+ left the workbook
    const at = (c: number, m: string) => slots(cat(c)).find((x) => x.metrics.includes(m))?.name ?? null;
    expect(at(4, 'calprotectin')).toMatch(/calprotectin/i);
    expect(at(9, 'nad_blood')).toBeNull();
    expect(at(10, 'il6')).toBe('IL-6');
    expect(at(17, 'spo2')).toMatch(/SpO₂/);
    expect(at(17, 'bicarbonate')).toMatch(/bicarbonate/i);
    expect(at(30, 'gsh_gssg')).toMatch(/GSH, GSSG/);
    expect(at(31, 'gdf15')).toBe('GDF-15');
    expect(at(33, 'visual_acuity')).toMatch(/acuity/i);
    expect(at(33, 'iop')).toMatch(/intraocular pressure/i);
  });

  it('a reading lights each of the seven; 6 and 35 still have no marker the app can store', () => {
    for (const [id, category] of NEW) expect(measuredCount(cat09(category), lat(row(id, 1))).measured, id).toBeGreaterThan(0);
    for (const id of [6, 35]) expect(MARKER_METRICS[id]!.flat(), String(id)).toEqual([]);
    const none = packV09.categories.filter((c) => !(MARKER_METRICS[c.id] ?? []).flat().length && c.id !== 24).map((c) => c.id);
    expect(none).toEqual([6, 35]);
    // pack v10: every one but NAD+ still lights its category; 9 joins 6 and 35 with no marker the app can store
    for (const [id, category] of NEW) expect(measuredCount(cat(category), lat(row(id, 1))).measured, id).toBe(id === 'nad_blood' ? 0 : 1);
    const none10 = pack.categories.filter((c) => !slots(c).some((x) => x.metrics.length) && c.id !== 24).map((c) => c.id);
    expect(none10).toEqual([6, 9, 35]);
  });

  it('takes the other names of the same unit as they are, both ways (1 pg/mL = 1 ng/L, 1 µg/g = 1 mg/kg, 1 µM = 1 µmol/L, mEq/L = mmol/L for bicarbonate)', () => {
    for (const [id, unit] of [['il6', 'ng/L'], ['gdf15', 'ng/L'], ['calprotectin', 'mg/kg'], ['nad_blood', 'µM'], ['bicarbonate', 'mEq/L']] as const) {
      expect(toCanonical(id, 12.5, unit), id).toBe(12.5);
      expect(fromCanonical(id, 12.5, unit), id).toBe(12.5);
    }
    expect(() => toCanonical('visual_acuity', 20, '20/20')).toThrow();
  });

  it('labs.csv takes the new markers by id or alias, and its template lists them', async () => {
    const csv = [
      'draw_date,lab,marker,value,unit,ref_low,ref_high,fasting',
      '2026-12-10,LAB,faecal_calprotectin,28,mg/kg,,50,',
      '2026-12-10,LAB,hco3,26,mEq/L,22,29,',
      '2026-12-10,LAB,interleukin_6,1.2,ng/L,,7,',
      '2026-12-10,LAB,gdf15,820,pg/mL,,,',
      '2026-12-10,LAB,nad,36,µM,,,',
      '2026-12-10,LAB,gsh_gssg,180,,,,',
      '2026-11-20,EYE CLINIC,intraocular_pressure,15,mmHg,10,21,',
      '2026-12-19,FIELD TESTS,spo2,97,%,,,',
      '2026-12-19,FIELD TESTS,visual_acuity,0,logMAR,,,'
    ].join('\n');
    const r = await labs.parse(await openSource(new Blob([csv]), 'labs.csv'));
    expect(r.skipped).toEqual([]);
    expect(r.observations.map((o) => [o.metric, o.value, o.tier])).toEqual([
      ['calprotectin', 28, 'R'], ['bicarbonate', 26, 'R'], ['il6', 1.2, 'S'], ['gdf15', 820, 'S'], ['nad_blood', 36, 'S'],
      ['gsh_gssg', 180, 'S'], ['iop', 15, 'R'], ['spo2', 97, 'F'], ['visual_acuity', 0, 'F']
    ]);
    expect(r.observations.find((o) => o.metric === 'calprotectin')).toMatchObject({ refHigh: 50, originalUnit: 'mg/kg' });
    // the template lists the lab markers; field tests are typed on Train or imported in the same layout, as before
    const t = labsTemplateCsv();
    for (const [id, , tier] of NEW) if (tier !== 'F') expect(t, id).toContain(`,,${id},`);
  });

  it('sends each to a form where it can be typed: the lab panel, or Train’s field tests for the two home readings', () => {
    for (const [id, , tier] of NEW) expect(addHref(id, tier), id).toBe(tier === 'F' ? '#/train/rfd' : '#/markers/lab');
  });
});

describe('ranges and warnings for the new markers', () => {
  const RANGES = s.ranges!;
  const watch = (rows: MarkerLog[]) => watchList({ rows, ranges: RANGES, today: '2026-12-21', age: 65, lang: 'en-CA' });

  it('SpO₂ at rest 94% or more (BTS 2017) and eye pressure 21 mmHg or less (Wang 2018); the lab’s range for the three lab tests', () => {
    expect(rangeFor(s, 'spo2')).toMatchObject({ low: 94, source: 'bts2017' });
    expect(rangeFor(s, 'iop')).toMatchObject({ high: 21, source: 'wang2018' });
    for (const m of ['calprotectin', 'bicarbonate', 'il6']) expect(rangeFor(s, m)?.lab, m).toBe(true);
    for (const m of ['gdf15', 'nad_blood', 'gsh_gssg', 'visual_acuity']) expect(rangeFor(s, m), m).toBeUndefined();
    expect(rangePlace(rangeFor(s, 'spo2')!, 97)).toBe('within');
    expect(rangePlace(rangeFor(s, 'spo2')!, 92)).toBe('below');
    expect(rangePlace(rangeFor(s, 'iop')!, 23)).toBe('above');
  });

  it('a low SpO₂ or a high eye pressure typed with no printed range is raised, and stays until a newer reading is back', () => {
    const low = watch([row('spo2', 92, { tier: 'F', source: 'manual' }), row('iop', 23)]);
    expect(low.items.map((x) => [x.id, x.range, x.text.split('.')[0]])).toEqual([
      ['spo2', '94 % or more (BTS 2017)', 'Below the range'],
      ['iop', 'under 21 mmHg (Wang 2018)', 'Above the range']
    ]);
    const back = watch([row('spo2', 92, { date: '2026-12-15', tier: 'F' }), row('spo2', 97, { date: '2026-12-20', tier: 'F' })]);
    expect(back.items).toEqual([]);
    expect(back.back.map((b) => b.id)).toEqual(['spo2']);
    expect(watch([row('spo2', 97, { tier: 'F' }), row('iop', 15)]).items).toEqual([]);
  });

  it('a lab test outside the lab’s printed range is raised like any other (calprotectin over 50 µg/g)', () => {
    const w = watch([row('calprotectin', 120, { refHigh: 50 })]);
    expect(w.items.map((x) => [x.id, x.range])).toEqual([['calprotectin', 'under 50 µg/g, the lab’s printed range']]);
  });

  it('loads the ranges for a home SpO₂ alone, as it does for any lab or scan', () => {
    expect(needsRanges([{ tier: 'F', metric: 'spo2' }])).toBe(true);
    expect(needsRanges([{ tier: 'F', metric: 'weight' }])).toBe(false);
    expect(needsRanges([{ tier: 'R', metric: 'ldl' }])).toBe(true);
  });
});

describe('the "needs" categories once measured', () => {
  it('say what is still missing, not that they need the test they have', () => {
    const dp = lat(row('dunedinpace', 0.82, { tier: 'S' }));
    expect(headline(cat(19), [], new Map(), 65).line).toBe('Needs a test: an epigenetic clock result');
    expect(headline(cat(19), [], dp, 65).line).toBe('1 of 12 measured; shown as the clock reports it; no reference by age');
    const igf = lat(row('igf1', 19.5));
    expect(headline(cat(21), [], new Map(), 65).line).toBe('Needs a test: IGF-1');
    expect(headline(cat(21), [], igf, 65).line).toBe('1 of 14 measured; IGF-1 against your lab’s printed range; no reference by age');
    const sleep = lat(row('sleep_duration', 26400, { tier: 'F', source: 'polar' }));
    expect(headline(cat(8), [], new Map(), 65).line).toBe('Waits for a sleep reference by age');
    expect(headline(cat(8), [], sleep, 65).line).toBe('1 of 20 measured; no sleep reference by age yet: your own trend');
    for (const n of Object.values(NEEDS_NOTE)) expect(n.measured).not.toMatch(/needs a test/i);
  });

  it('their status reads true before and after a test: no age reference yet', () => {
    expect(STATUS_LONG.needs).toBe('No age reference yet');
    expect(STATUS_LABEL.needs).toBe('No age reference');
  });
});
