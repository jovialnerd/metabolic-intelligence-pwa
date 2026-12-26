import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import Ajv from 'ajv/dist/2020.js';
import { pack, packText, packV09, pointer, schema } from './pack';

describe('data pack file', () => {
  it('matches the pointer and its checksum', () => {
    expect(pack.pack).toBe(pointer.pack);
    expect(createHash('sha256').update(packText).digest('hex')).toBe(pointer.sha256);
  });

  it('passes the JSON schema', () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const ok = ajv.validate(schema, pack);
    expect(ajv.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it('has the counts it declares', () => {
    expect(pack.ingredients.length).toBe(pack.counts.ingredients);
    expect(pack.nutrients.length).toBe(pack.counts.nutrients);
    expect(pack.categories.length).toBe(pack.counts.categories);
    expect(pack.rows.length).toBe(pack.counts.rows);
    expect(pack.ledger.length).toBe(pack.counts.ledger);
    expect(pack.ledger.filter((l) => l.qualifies).length).toBe(pack.counts.ledgerQualifying);
  });

  it('only references ingredients, categories and nutrients that exist', () => {
    const ing = new Set(pack.ingredients.map((i) => i.id));
    const cat = new Set(pack.categories.map((c) => c.id));
    const nut = new Set(pack.nutrients.map((n) => n.id));
    for (const r of pack.rows) {
      expect(ing.has(r.ingredientId)).toBe(true);
      expect(cat.has(r.categoryId)).toBe(true);
    }
    for (const l of pack.ledger) expect(ing.has(l.ingredientId)).toBe(true);
    for (const [id, row] of Object.entries(pack.composition)) {
      expect(ing.has(id)).toBe(true);
      for (const n of Object.keys(row)) expect(nut.has(n)).toBe(true);
    }
    for (const lim of pack.limits) for (const n of lim.components ?? []) expect(nut.has(n)).toBe(true);
  });

  it('keeps every stack ingredient within the ≥5 qualifying-sources rule', () => {
    for (const i of pack.ingredients.filter((x) => x.stack.full)) expect(i.qualifyingSources ?? 0).toBeGreaterThanOrEqual(5);
  });

  it('schema 2: every item has a type and a stack role that matches its flags; every verdict but too-few-sources has ≥5', () => {
    if (pack.schema !== 2) return;
    expect(pack.counts.types).toEqual({ Food: 95, 'Food powder': 13, Practice: 3, Supplement: 64 });
    for (const i of pack.ingredients) {
      expect(i.type).toBeDefined();
      expect(i.stack.core).toBe(i.stackRole === 'Core');
      expect(i.stack.full).toBe(i.stackRole === 'Core' || i.stackRole === 'Full');
      if (i.verdict !== 'Insufficient evidence') expect(i.qualifyingSources ?? 0).toBeGreaterThanOrEqual(5);
    }
    // every v09 ingredient ID names the same item, so stack rows keep pointing at what they meant
    for (const old of packV09.ingredients) expect(pack.ingredients.find((i) => i.id === old.id)?.v04Names ?? '').toContain(old.name);
    expect(pack.pairings!.length).toBe(119);
    for (const r of pack.pairings!) if (r.ingredientId) expect(pack.ingredients.some((i) => i.id === r.ingredientId)).toBe(true);
    expect(pack.categories.every((c) => c.markers.every((m) => m.validity))).toBe(true);
  });

  it('applies the NSF gate: gated stacks hold only NSF "Yes" or food-exempt items', () => {
    for (const i of pack.ingredients.filter((x) => x.stack.fullGated)) expect(['Yes', 'Exempt (food)']).toContain(i.nsf);
  });
});
