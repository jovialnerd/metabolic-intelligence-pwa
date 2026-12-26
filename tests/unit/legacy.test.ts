import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { commitImport, planImport, undoImport } from '../../src/import/pipeline';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { dashboard, readInputs } from '../../src/import/sources/dashboard';
import { LiteralError, parseLiteral, readConst } from '../../src/legacy/js-literal';
import { latestSnapshot } from '../../src/legacy/snapshot';
import { auditItems, doseFlags, missingKeeps } from '../../src/stack/audit';
import { pack } from './pack';
import { BIOAGE_HTML as BIOAGE } from './import-fixtures';

const opened: PersonalDB[] = [];
let k = 0;
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
});

describe('literal parser', () => {
  it('reads objects, arrays, strings, numbers, comments and trailing commas', () => {
    expect(parseLiteral(`{a:1, 'b':"two", c:[true,false,null,-2.5e1,], /* x */ d:{e:'\\u00e9\\n'}, // end\n}`).value).toEqual({ a: 1, b: 'two', c: [true, false, null, -25], d: { e: 'é\n' } });
    expect(parseLiteral('`plain template`').value).toBe('plain template');
  });
  it('refuses anything that would need running code', () => {
    expect(() => parseLiteral('[getVal("x")]')).toThrow(LiteralError);
    expect(() => parseLiteral('`${x}`')).toThrow(LiteralError);
    expect(() => parseLiteral('{a: b}')).toThrow(LiteralError);
    expect(readConst('const inputs = { pwv: getVal("in_pwv") };', 'inputs').error).toMatch(/not a literal/);
  });
});

describe('old dashboard import', () => {
  it('recognises the BioAge page by its title and reads inputs, defaults and the protocol', async () => {
    const src = await openSource(new Blob([BIOAGE]), 'Personalized_BioAge_CellHomeostasis.html');
    expect(recognise(src)?.adapter.id).toBe('dashboard');
    expect(readInputs(BIOAGE).in_albumin).toEqual({ value: '4.5', default: '4.5' });
    const p = await dashboard.parse(src);
    const s = p.snapshots![0]!;
    expect(s.kind).toBe('bioage');
    expect(s.protocol.map((x) => [x.name, x.dose, x.unit])).toEqual([
      ['Magnesium', 400, 'mg'],
      ['Zinc Picolinate', 30, 'mg'],
      ['Vitamin D3', 5000, 'IU'],
      ['Creatine', 5000, 'mg'],
      ['EGCG', 500, 'mg'],
      ['Turmeric Powder', 3000, 'mg']
    ]);
    expect((s.consts.AGING_DATA as { at33: string }[])[0]!.at33).toBe('near-peak "high"');
    expect(p.warnings).toEqual([]);
  });
  it('is stored as a snapshot, a second identical import adds nothing, and Undo removes it', async () => {
    const db = openPersonalDb(`legacy-${k++}`);
    opened.push(db);
    const parsed = await dashboard.parse(await openSource(new Blob([BIOAGE]), 'b.html'));
    const first = await commitImport(db, await planImport(db, parsed));
    expect((await latestSnapshot(db, 'bioage'))?.protocol).toHaveLength(6);
    const again = await planImport(db, await dashboard.parse(await openSource(new Blob([BIOAGE]), 'b.html')));
    expect(again.addSnapshots).toHaveLength(0);
    expect(again.add).toHaveLength(0);
    // the snapshot and each of its dated-on-import values are already stored
    expect(again.duplicates).toBe(1 + parsed.observations.length);
    await undoImport(db, first.batchId);
    expect(await latestSnapshot(db, 'bioage')).toBeNull();
    expect(await db.markerLogs.count()).toBe(0);
  });
});

describe('protocol audit', () => {
  it('groups by the v08 verdict and flags doses above the v08 dose or an upper limit', async () => {
    const s = (await dashboard.parse(await openSource(new Blob([BIOAGE]), 'b.html'))).snapshots![0]!;
    const items = auditItems(pack, s.protocol);
    // pack v10: one item's evidence now passes for a goal (Optional); the v09 Drop (turmeric powder) has too few sources
    expect(items.map((i) => i.group)).toEqual(['keep', 'conditional', 'keep', 'keep', 'optional', 'insufficient']);
    const flags = doseFlags(pack, items);
    const by = Object.fromEntries(flags.map((f) => [f.item.name, f]));
    expect(by.Magnesium?.level).toBe('red');
    expect(by.Magnesium?.why).toMatch(/If 400 mg is elemental magnesium, it is above the 250 mg upper limit for supplements/);
    expect(by['Zinc Picolinate']?.why).toMatch(/above the 25 mg/);
    expect(by['Vitamin D3']?.why).toMatch(/125 µg Vitamin D a day is above the 100 µg upper limit/);
    expect(by['Vitamin D3']?.v08).toBe('600 IU');
    // the pack's own dose of magnesium glycinate, as elemental magnesium (v08 1.5 g ≈ 212 mg; v09 0.5 g ≈ 70.5 mg)
    const mgPack = pack.ingredients.find((i) => i.id === 'I07')!.doseG! * pack.composition['I07']!['magnesium']!;
    expect(by.Magnesium?.v08).toBe(`≈${Number(mgPack.toFixed(1))} mg Magnesium`);
    expect(by.EGCG?.v08).toBe('300 mg'); // pack v10: EGCG is Optional at 0.3 g a day
    expect(by.Creatine).toBeUndefined();
    expect(missingKeeps(pack, s.protocol).map((i) => i.id)).toContain('I05');
  });
});
