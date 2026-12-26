import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type MarkerLog, type PersonalDB } from '../../src/data/db';
import { isRealDay, quoteDay } from '../../src/import/morning';
import { planImport } from '../../src/import/pipeline';
import { openSource } from '../../src/import/source';
import { labs } from '../../src/import/sources/labs';
import { morning } from '../../src/import/sources/morning';
import { stack } from '../../src/import/sources/stack';
import { dexa, nutrition } from '../../src/import/sources/wide';
import type { ParsedImport } from '../../src/import/types';
import { bioAgeEntries } from '../../src/markers/bioage';
import { formatDay } from '../../src/markers/dates';
import { METRICS } from '../../src/metrics/registry';

/**
 * 1.10.0-alpha.24: a DEXA CSV with its scan date written year-day-month (2026-15-12) was taken in, and Today's
 * Bio-age card showed "scan 12 undefined 2026" and a DEXA age of NaN. Dates are now checked as real days.
 */

const csv = (text: string, name: string) => openSource(new Blob([text]), name);

describe('a real day', () => {
  it('needs a month from 1 to 12 and a day that month has', () => {
    for (const d of ['2026-12-15', '2024-02-29', '2026-01-31', '2026-04-30']) expect(isRealDay(d)).toBe(true);
    for (const d of ['2026-15-12', '2026-00-10', '2026-13-01', '2026-02-29', '2026-04-31', '2026-12-00', '2026-12-5', '15/12/2026', '']) expect(isRealDay(d)).toBe(false);
  });

  it('suggests the date when the day and month look swapped', () => {
    expect(quoteDay('2026-15-12')).toBe('"2026-15-12", no month 15: 2026-12-15?');
    expect(quoteDay('2026-02-30')).toBe('"2026-02-30", not a real date');
    expect(quoteDay('15/12/2026')).toBe('"15/12/2026"');
    expect(quoteDay('')).toBe('(blank)');
  });
});

describe('every CSV importer leaves out a row whose date is not a real day', () => {
  it('dexa.csv: the scan with a swapped date is left out, and the message says which date it likely is', async () => {
    const p = await dexa.parse(await csv('scan_date,bmd_spine,t_score,alm_kg\n2026-15-12,1.18,-0.3,32.1\n2026-11-20,1.17,-0.4,32.0\n', 'dexa.csv'));
    expect(p.observations.map((o) => o.date)).toEqual(['2026-11-20', '2026-11-20', '2026-11-20']);
    expect(p.warnings).toEqual(['1 row left out: the date must be a real date written YYYY-MM-DD (found "2026-15-12", no month 15: 2026-12-15?).']);
  });

  it('nutrition.csv, labs.csv, polar_daily.csv and stack.csv too', async () => {
    const n = await nutrition.parse(await csv('date,kcal\n2026-02-30,2400\n', 'nutrition.csv'));
    expect(n.observations).toHaveLength(0);
    expect(n.warnings.join(' ')).toMatch(/"2026-02-30", not a real date/);
    const l = await labs.parse(await csv('draw_date,marker,value,unit,lab\n2026-13-01,Glucose,5.1,mmol/L,LifeLabs\n', 'labs.csv'));
    expect(l.observations).toHaveLength(0);
    expect(l.skipped.map((s) => s.why).join(' ')).toMatch(/the date must be a real date written YYYY-MM-DD/);
    const m = await morning.parse(await csv('date,hrv_ms,resting_hr_bpm\n2026-31-12,55,50\n', 'polar_daily.csv'));
    expect(m.checkIns ?? []).toHaveLength(0);
    expect(m.warnings.join(' ')).toMatch(/"2026-31-12", no month 31: 2026-12-31\?/);
    const s = await stack.parse(await csv('effective_date,ingredient,dose,unit,status\n2026-14-12,Creatine monohydrate,5,g,active\n', 'stack.csv'));
    expect(s.stack ?? []).toHaveLength(0);
    expect([...s.warnings, ...s.skipped.map((x) => x.why)].join(' ')).toMatch(/no month 14: 2026-12-14\?/);
  });
});

describe('the import pipeline, for every source', () => {
  let db: PersonalDB | undefined;
  afterEach(async () => {
    if (db) {
      db.close();
      await Dexie.delete(db.name);
      db = undefined;
    }
  });

  it('stores no value whose date is not a real day, and says so', async () => {
    db = openPersonalDb('real-dates');
    const parsed: ParsedImport = {
      source: 'dexa',
      sourceLabel: 'DEXA scan CSV',
      fileName: 'x.csv',
      rowsRead: 2,
      observations: [
        { metric: 'dexa_alm', date: '2026-15-12', value: 32, unit: 'kg', source: 'dexa', tier: 'S' },
        { metric: 'dexa_alm', date: '2026-11-20', value: 31, unit: 'kg', source: 'dexa', tier: 'S' }
      ],
      sessions: [],
      skipped: [],
      warnings: []
    };
    const plan = await planImport(db, parsed);
    expect(plan.add.map((o) => o.date)).toEqual(['2026-11-20']);
    expect(plan.skipped).toEqual([{ what: '1 value', count: 1, why: 'the date is not a real date ("2026-15-12", no month 15: 2026-12-15?)' }]);
  });
});

describe('a bad date stored before the check', () => {
  const row = (metric: string, date: string, value: number): MarkerLog => ({ metric, date, value, unit: METRICS[metric]!.unit, source: 'dexa', tier: METRICS[metric]!.tier });
  const scan = (day: string) => [
    row('dexa_bmd_spine', day, 1.1), row('dexa_bmd_hip', day, 0.95), row('dexa_t_score', day, -0.5), row('dexa_z_score', day, 0.3),
    row('dexa_tbs', day, 1.3), row('dexa_alm', day, 24.5), row('dexa_lean_sym', day, 96), row('dexa_vat', day, 0.8),
    row('dexa_ag_ratio', day, 0.9), row('dexa_fmi', day, 5), row('height', day, 1.75)
  ];
  const man = { sex: 'male' as const, birthDate: '1968-06-01' };

  it('shows as written, not "12 undefined 2026"', () => {
    expect(formatDay('2026-15-12')).toBe('2026-15-12');
    expect(formatDay('2026-12-15')).toBe('15 Dec 2026');
  });

  it('does not hide the real scan: Bio-age uses the 3 Nov scan, as the phone should have (no NaN)', () => {
    // The phone on 15 Dec: a scan stored as 2026-15-12 sorted after the real one of 2026-11-03 and was taken as the
    // latest, with no age on its date.
    const e = bioAgeEntries([...scan('2026-15-12'), ...scan('2026-11-03')], { birthDate: '1990-05-04' }, '2026-12-16');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ id: 'dexa', date: '2026-11-03', kind: 'scan' });
    expect(Number.isFinite(e[0]!.age) && Number.isFinite(e[0]!.delta)).toBe(true);
  });

  it('gives no Bio-age entry rather than NaN', () => {
    expect(bioAgeEntries(scan('2026-15-12'), man, '2026-12-16')).toEqual([]);
    const ok = bioAgeEntries(scan('2026-06-01'), man, '2026-12-16');
    expect(ok).toHaveLength(1);
    expect(Number.isFinite(ok[0]!.age) && Number.isFinite(ok[0]!.delta)).toBe(true);
  });
});
