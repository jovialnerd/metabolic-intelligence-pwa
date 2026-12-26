import type { DataPack, Ingredient, Limit } from '../data/pack-types';
import { LEGACY_TO_V08 } from '../legacy/map';
import type { ProtocolItem } from '../legacy/snapshot';
import { keyNutrient } from './active';
import { packRole } from '../content/verdicts';

/**
 * Protocol audit (mockup 7): the old dashboard's supplement doses checked against the
 * data pack. Groups follow the v08 verdict; dose flags compare your dose with the v08 dose
 * and with the strictest upper limit of the ingredient's key nutrient.
 */
export type AuditGroup = 'keep' | 'conditional' | 'optional' | 'drop' | 'insufficient';

export interface AuditItem {
  item: ProtocolItem;
  ingredient: Ingredient | null;
  group: AuditGroup;
}

export interface DoseFlag {
  item: ProtocolItem;
  ingredient: Ingredient;
  yours: string;
  v08: string;
  level: 'red' | 'amber';
  why: string;
}

/**
 * The group follows the stack the workbook builds (core: keep; full: conditional). Out of a stack: Drop and Not supported
 * are "drop", too few sources "insufficient", and an item whose evidence passes for a goal (schema 2's Optional,
 * Recommended or Supportive food) "optional".
 */
export function groupOf(i: Ingredient | null): AuditGroup {
  if (!i) return 'insufficient';
  const role = packRole(i);
  if (role === 'Core') return 'keep';
  if (role === 'Full') return 'conditional';
  if (i.verdict === 'Drop' || i.verdict === 'Not supported') return 'drop';
  if (i.verdict === 'Insufficient evidence') return 'insufficient';
  return 'optional';
}

export function auditItems(pack: DataPack, protocol: ProtocolItem[]): AuditItem[] {
  const byId = new Map(pack.ingredients.map((i) => [i.id, i]));
  return protocol.map((item) => {
    const ingredient = byId.get(LEGACY_TO_V08[item.inputId] ?? '') ?? null;
    return { item, ingredient, group: groupOf(ingredient) };
  });
}

/** v08 ingredients the evidence keeps that the old protocol does not have. */
export function missingKeeps(pack: DataPack, protocol: ProtocolItem[]): Ingredient[] {
  const have = new Set(protocol.map((p) => LEGACY_TO_V08[p.inputId]));
  return pack.ingredients.filter((i) => groupOf(i) === 'keep' && !have.has(i.id));
}

const MINERALS = new Set(['magnesium', 'zinc', 'selenium', 'chromium', 'iron', 'calcium', 'copper', 'manganese', 'iodine']);

const fmt = (n: number) => (n >= 100 ? Math.round(n).toLocaleString() : String(Number(n.toFixed(1))));

/** The amount of the key nutrient in your dose, read two ways for minerals (product weight, or elemental). */
function nutrientAmounts(pack: DataPack, ingredient: Ingredient, item: ProtocolItem, limit: Limit): { product: number; elemental?: number } | null {
  const perGram = pack.composition[ingredient.id]?.[limit.nutrientId];
  if (perGram === undefined) return null;
  if (item.unit === 'IU') {
    // Vitamin D: 1 µg = 40 IU.
    return /vitamin.?d/i.test(limit.label) ? { product: item.dose / 40 } : null;
  }
  if (item.unit !== 'mg') return null;
  const product = (item.dose / 1000) * perGram;
  // Only a mineral supplement (e.g. "Magnesium Glycinate", "Zinc Picolinate") can be read as an elemental dose;
  // a food powder whose key nutrient happens to be a mineral (beetroot → magnesium) cannot.
  const element = limit.label.toLowerCase().split(/[\s(,]/)[0] ?? '';
  const isMineralSupplement = MINERALS.has(element) && ingredient.name.toLowerCase().includes(element);
  if (!isMineralSupplement) return { product };
  // The dashboard did not say whether "30 mg" is the salt or the element: convert the dose into the limit's unit as if elemental.
  const unit = (limit.unit ?? '').toLowerCase();
  const elemental = unit === 'µg' || unit === 'mcg' ? item.dose * 1000 : unit === 'g' ? item.dose / 1000 : item.dose;
  return { product, elemental };
}

export function doseFlags(pack: DataPack, items: AuditItem[]): DoseFlag[] {
  const flags: DoseFlag[] = [];
  for (const a of items) {
    const ing = a.ingredient;
    if (!ing || ing.doseG === null) continue;
    const yours = `${fmt(a.item.dose)} ${a.item.unit === 'as entered' ? '' : a.item.unit}`.trim();
    const v08 = `${fmt(ing.doseG >= 1 ? ing.doseG : ing.doseG * 1000)} ${ing.doseG >= 1 ? 'g' : 'mg'}`;
    if (a.group === 'insufficient' || a.group === 'drop') {
      if (ing.safety && /liver|injur|toxic|bleed/i.test(ing.safety)) flags.push({ item: a.item, ingredient: ing, yours, v08: 'not supported', level: 'red', why: ing.safety });
      continue;
    }
    const limit = keyNutrient(pack, ing.id);
    const amounts = limit ? nutrientAmounts(pack, ing, a.item, limit) : null;
    const ul = limit?.strictestUl ?? null;
    let v08Nutrient = v08;
    if (limit && amounts) {
      const amt = (pack.composition[ing.id]?.[limit.nutrientId] ?? 0) * ing.doseG;
      v08Nutrient = a.item.unit === 'IU' ? `${fmt(amt * 40)} IU` : `≈${fmt(amt)} ${limit.unit ?? ''} ${limit.label.split(/[\s(,]/)[0]}`;
    }
    if (limit && amounts && ul) {
      const unit = limit.unit ?? '';
      if (amounts.product > ul) {
        flags.push({ item: a.item, ingredient: ing, yours, v08: v08Nutrient, level: 'red', why: `${fmt(amounts.product)} ${unit} ${limit.label} a day is above the ${fmt(ul)} ${unit} upper limit.` });
        continue;
      }
      if (amounts.elemental !== undefined && amounts.elemental > ul) {
        flags.push({ item: a.item, ingredient: ing, yours, v08: v08Nutrient, level: 'red', why: `If ${yours} is elemental ${limit.label.toLowerCase()}, it is above the ${fmt(ul)} ${unit} upper limit${limit.ulAppliesTo === 'Supplements' ? ' for supplements' : ''}; check the label.` });
        continue;
      }
    }
    const v08mg = ing.doseG * 1000;
    if (a.item.unit === 'mg' && a.item.dose > v08mg * 1.25) {
      flags.push({ item: a.item, ingredient: ing, yours, v08, level: a.item.dose > v08mg * 2 ? 'red' : 'amber', why: ing.safety ?? ing.doseBasis ?? 'Above the v08 dose.' });
    }
  }
  return flags.sort((x, y) => (x.level === y.level ? 0 : x.level === 'red' ? -1 : 1));
}
