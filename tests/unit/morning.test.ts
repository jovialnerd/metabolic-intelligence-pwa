import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { buildMorning, morningTemplateCsv, TEMPLATE_NAME } from '../../src/import/morning';
import { formatMorning, loadMorning } from '../../src/import/morning-store';
import { commitImport, planImport, undoImport } from '../../src/import/pipeline';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { morning } from '../../src/import/sources/morning';
import { polar } from '../../src/import/sources/polar';
import { withings } from '../../src/import/sources/withings';
import type { Observation, ParsedImport } from '../../src/import/types';
import { WITHINGS_FILES } from './import-fixtures';

const opened: PersonalDB[] = [];
let k = 0;
function db(): PersonalDB {
  const d = openPersonalDb(`morning-${k++}`);
  opened.push(d);
  return d;
}
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
});

const csv = (text: string, name = 'polar_daily.csv') => openSource(new Blob([text]), name);
const HEADER = morningTemplateCsv().split('\n')[0]!;
const find = (obs: Observation[], metric: string, date: string) => obs.find((o) => o.metric === metric && o.date === date);

describe('morning CSV template', () => {
  it('has ISO dates, units in the headers and one example row', () => {
    expect(TEMPLATE_NAME).toBe('polar_daily.csv');
    expect(HEADER).toBe('date,hrv_rmssd_ms,hr_night_bpm,breathing_rate_per_min,ans_charge,nightly_recharge_1to6,sleep_h,sleep_score,soreness_1to5,joints_1to5,energy_1to5,stress_1to5,note');
    expect(morningTemplateCsv().trim().split('\n')).toHaveLength(2);
  });
  it('is recognised as a morning CSV and by no other source; other sources’ files are not', async () => {
    const t = await csv(morningTemplateCsv());
    expect(recognise(t)?.adapter.id).toBe('morning');
    expect(withings.recognise(t)).toBe(0);
    expect(polar.recognise(t)).toBe(0);
    expect(morning.recognise(await openSource(new Blob([WITHINGS_FILES['weight.csv']!]), 'weight.csv'))).toBe(0);
    expect(morning.recognise(await openSource(new Blob([WITHINGS_FILES['pwv.csv']!]), 'pwv.csv'))).toBe(0);
  });
  it('skips the template’s example row if it is left in', async () => {
    const p = await morning.parse(await csv(morningTemplateCsv() + '2026-12-09,53,55,,,5,,,2,1,4,,\n'));
    expect(p.rowsRead).toBe(1);
    expect(p.skipped[0]?.what).toBe('1 example row');
    expect(p.observations.every((o) => o.date === '2026-12-09')).toBe(true);
  });
});

describe('morning CSV import', () => {
  it('maps the columns, stores Polar’s numbers as Polar’s, and keeps blanks blank', async () => {
    const text = `${HEADER}\n2026-12-08,53,55,14.2,4.0,5,7.60,82,2,3,4,2,"Left knee, a bit stiff"\n2026-12-09,,57,,,,,,,,3,,\n`;
    const p = await morning.parse(await csv(text));
    expect(find(p.observations, 'hrv_rmssd_night', '2026-12-08')).toMatchObject({ value: 53, source: 'polar', unit: 'ms' });
    expect(find(p.observations, 'sleep_duration', '2026-12-08')?.value).toBeCloseTo(27360, 6);
    expect(find(p.observations, 'nightly_recharge_status', '2026-12-08')?.value).toBe(5);
    expect(find(p.observations, 'soreness', '2026-12-08')).toMatchObject({ value: 2, source: 'self' });
    expect(find(p.observations, 'joints', '2026-12-08')?.value).toBe(3);
    expect(find(p.observations, 'energy', '2026-12-08')?.value).toBe(4);
    expect(find(p.observations, 'stress', '2026-12-08')).toMatchObject({ value: 2, source: 'self' }); // 1.10.0-alpha.36
    expect(p.checkIns).toEqual([
      { date: '2026-12-08', source: 'self', note: 'Left knee, a bit stiff' },
      { date: '2026-12-09', source: 'self' }
    ]);
    expect(p.observations.filter((o) => o.date === '2026-12-09').map((o) => o.metric).sort()).toEqual(['energy', 'hr_night']);
  });
  it('still reads the readiness column of v0.2 files', async () => {
    const p = await morning.parse(await csv('date,hrv_rmssd_ms,readiness_1to5\n2026-12-08,50,4\n'));
    expect(find(p.observations, 'readiness', '2026-12-08')?.value).toBe(4);
  });
  it('accepts sleep in minutes', async () => {
    const p = await morning.parse(await csv('date,sleep_min,hrv_ms\n2026-12-08,456,50\n'));
    expect(find(p.observations, 'sleep_duration', '2026-12-08')?.value).toBe(27360);
  });
  it('refuses dates that are not YYYY-MM-DD instead of guessing, and reports bad values and unknown columns', async () => {
    const p = await morning.parse(await csv('date,hrv_rmssd_ms,mood\n12/09/2026,50,good\n2026-12-08,5o,ok\n'));
    expect(p.rowsRead).toBe(1);
    expect(p.warnings.join(' ')).toMatch(/YYYY-MM-DD.*"12\/09\/2026"/);
    expect(p.warnings.join(' ')).toMatch(/"5o" is not a number/);
    expect(p.warnings.join(' ')).toMatch(/Columns ignored: mood/);
  });
});

describe('typed morning values', () => {
  it('accepts a decimal comma in the form, not in a CSV', () => {
    const form = buildMorning('2026-12-08', [{ metric: 'breathing_rate_night', raw: '14,5', unit: '/min' }], '', { decimalComma: true });
    expect(form.observations[0]?.value).toBe(14.5);
    const file = buildMorning('2026-12-08', [{ metric: 'breathing_rate_night', raw: '14,5', unit: '/min' }], '');
    expect(file.observations).toHaveLength(0);
    expect(Object.keys(file.errors)).toEqual(['Breathing rate']);
  });

  it('a later Polar export of the same night is recognised as the same readings', async () => {
    const d = db();
    const typed = buildMorning(
      '2026-12-08',
      [
        { metric: 'hr_night', raw: '55', unit: 'bpm' },
        { metric: 'breathing_rate_night', raw: '14.2', unit: '/min' },
        { metric: 'ans_charge', raw: '4.0', unit: 'score' },
        { metric: 'sleep_duration', raw: String(7 * 60 + 52), unit: 'min' },
        { metric: 'sleep_score', raw: '82', unit: 'score' },
        { metric: 'hrv_rmssd_night', raw: '53', unit: 'ms' }
      ],
      'fine'
    );
    const form: ParsedImport = { source: 'morning', sourceLabel: 'Morning', fileName: 'typed', rowsRead: 1, observations: typed.observations, sessions: [], checkIns: [typed.checkIn], skipped: [], warnings: [] };
    await commitImport(d, await planImport(d, form), new Set(), 'form');

    // What the Polar export gives for that night (unrounded).
    const o = (metric: string, value: number): Observation => ({ metric, date: '2026-12-08', value, unit: 'x', source: 'polar', tier: 'F' });
    const exported: ParsedImport = {
      source: 'polar',
      sourceLabel: 'Polar',
      fileName: 'Polar-data.zip',
      rowsRead: 1,
      observations: [o('hr_night', 60000 / 1090), o('breathing_rate_night', 60000 / 4220), o('ans_charge', 4.02335), o('sleep_duration', 28350), o('sleep_score', 82.4), o('hrv_rmssd_night', 53)],
      sessions: [],
      skipped: [],
      warnings: []
    };
    const plan = await planImport(d, exported);
    expect(plan.add).toHaveLength(0);
    expect(plan.held).toHaveLength(0);
    expect(plan.duplicates).toBe(6);

    // A real difference is still held.
    const typo = await planImport(d, { ...exported, observations: [o('hr_night', 58)] });
    expect(typo.held[0]).toMatchObject({ kind: 'changed', existingValue: 55 });
  });

  it('editing a morning replaces values and the note; Undo brings the earlier ones back', async () => {
    const d = db();
    const save = async (hrv: string, note: string) => {
      const b = buildMorning('2026-12-08', [{ metric: 'hrv_rmssd_night', raw: hrv, unit: 'ms' }], note);
      const plan = await planImport(d, { source: 'morning', sourceLabel: 'Morning', fileName: 'typed', rowsRead: 1, observations: b.observations, sessions: [], checkIns: [b.checkIn], skipped: [], warnings: [] });
      return commitImport(d, plan, new Set(plan.held.map((h) => h.key)), 'form');
    };
    await save('48', 'tired');
    const again = await planImport(d, { source: 'morning', sourceLabel: 'Morning', fileName: 'typed', rowsRead: 1, observations: buildMorning('2026-12-08', [{ metric: 'hrv_rmssd_night', raw: '48', unit: 'ms' }], 'tired').observations, sessions: [], checkIns: [{ date: '2026-12-08', source: 'self', note: 'tired' }], skipped: [], warnings: [] });
    expect(again.add.length + again.addCheckIns.length + again.held.length).toBe(0);

    const edit = await save('52', 'fine after coffee');
    let m = await loadMorning(d, '2026-12-08');
    expect(m.values.hrv_rmssd_night).toBe(52);
    expect(m.note).toBe('fine after coffee');
    expect((await d.imports.get(edit.batchId))?.kind).toBe('form');

    await undoImport(d, edit.batchId);
    m = await loadMorning(d, '2026-12-08');
    expect(m.values.hrv_rmssd_night).toBe(48);
    expect(m.note).toBe('tired');
  });
});

describe('formatMorning', () => {
  it('shows values the way the Polar app does', () => {
    expect(formatMorning('sleep_duration', 27360)).toBe('7 h 36 min');
    expect(formatMorning('sleep_duration', 28350)).toBe('7 h 53 min');
    expect(formatMorning('nightly_recharge_status', 5)).toBe('Good');
    expect(formatMorning('readiness', 4)).toBe('4 of 5');
    expect(formatMorning('hr_night', 60000 / 1090)).toBe('55 bpm');
    expect(formatMorning('ans_charge', 4.02335)).toBe('+4.0');
    expect(formatMorning('breathing_rate_night', 60000 / 4220)).toBe('14.2 /min');
  });
});
