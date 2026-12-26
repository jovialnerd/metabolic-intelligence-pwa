import type { DataPack, Ingredient } from '../data/pack-types';
import type { JsValue } from './js-literal';
import type { LegacySnapshot } from './snapshot';

/**
 * The Metabolic Intelligence dashboard's three day plans (TRAINING_DAY, MATCH_DAY, REST_DAY),
 * read from an imported snapshot: each row's time slot, its usual meal and its supplement
 * bullets. Pure functions: nothing here runs the dashboard's scripts or stores anything.
 *
 * Bullets are matched to v08 ingredients; the day-plan engine shows only those that your
 * stack does not already cover, tagged as dashboard items.
 */

export type PlanDay = 'training' | 'match' | 'rest';
export type DashSlotKind = 'wake' | 'breakfast' | 'pre' | 'final' | 'activity' | 'post' | 'afternoon' | 'lunch' | 'dinner' | 'winddown';

export interface DashItem {
  /** Stable key for ticks and de-duplication, e.g. "nmn", "mg-l-threonate". */
  key: string;
  name: string;
  /** Dose as written, tidied: "300 mg", "8–10 g", "" when the bullet gives none. */
  dose: string;
  /** A short practical note from the bullet (timing, condition), or "". Mechanism claims are left out. */
  note: string;
  optional: boolean;
  /** The bullet as written. */
  raw: string;
  /** Matched v08 ingredient id, if any. */
  ingredientId?: string;
}

export interface DashSlot {
  kind: DashSlotKind;
  /** HH:MM as written in the dashboard (the start of a range), or null. */
  clock: string | null;
  label: string;
  /** The usual meal, tidied to one line, or "". */
  meal: string;
  items: DashItem[];
}

export type DashPlans = Partial<Record<PlanDay, DashSlot[]>>;

export const DASH_CONST: Record<PlanDay, string> = { training: 'TRAINING_DAY', match: 'MATCH_DAY', rest: 'REST_DAY' };

/** The slot a dashboard row's label names. Totals rows and unknown labels give null. */
export function slotKind(label: string): DashSlotKind | null {
  const l = label.toUpperCase().trim();
  if (!l || /TOTALS?/.test(l)) return null;
  if (/SLEEP/.test(l)) return 'winddown';
  if (/WAK/.test(l)) return 'wake';
  if (/BREAK\s*-?\s*FAST/.test(l)) return 'breakfast';
  if (/1\s*HR\s*PRE|FINAL/.test(l)) return 'final';
  if (/^PRE[-\s]?(WORKOUT|WO|MATCH|TRAINING|SESSION)/.test(l)) return 'pre';
  if (/^POST/.test(l)) return 'post';
  if (/AFTERNOON/.test(l)) return 'afternoon';
  if (/LUNCH/.test(l)) return 'lunch';
  if (/DINNER|SUPPER/.test(l)) return 'dinner';
  if (/^(TRAINING|MATCH|SESSION|PLAY)$/.test(l)) return 'activity';
  return null;
}

/** "6:30 AM" → "06:30", "3:30 PM" → "15:30", "10:00-12:00" → "10:00", "12:00 PM" → "12:00". */
export function parseClock(s: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const ap = m[3]?.toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  if (h > 23) return null;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

const KEEP_CAPS = new Set(['NAC', 'EGCG', 'GSE', 'ALA', 'TMG', 'NMN', 'ALCAR', 'BCAA', 'UC-II', 'EPA', 'DHA', 'EVOO', 'MK-7', 'CAAKG', 'AM', 'PM', 'HR']);

/** ALL-CAPS words (not a known abbreviation) to lower case; the first letter of the text upper case. */
function tidyCase(s: string, sentence = true): string {
  const out = s.replace(/\b[A-Z][A-Z]+(?:-[A-Z]+)*\b(?![a-z-])/g, (w) => (KEEP_CAPS.has(w) ? w : w.toLowerCase()));
  return sentence ? out.charAt(0).toUpperCase() + out.slice(1) : out;
}

/** The usual meal: the first block of lines, decorations and notes dropped. */
export function parseMeal(n: string): string {
  const lines = n.split('\n');
  const keep: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (keep.length) break;
      continue;
    }
    if (/^[⚠★🔄⛔]/u.test(line)) continue;
    const dash = /^—\s*(.+?)\s*—$/.exec(line);
    const text = dash ? dash[1]!.toLowerCase() : line.replace(/\s*[▼▲]\s*/g, ' ').trim();
    // A "— FASTED —" heading reads as its own clause: "Fasted; hydration only".
    const prevHeading = keep.length === 1 && /^—/.test(lines.find((l) => l.trim())!.trim());
    keep.push(prevHeading && !text.startsWith('(') ? `; ${text}` : text);
  }
  return tidyCase(keep.join(' ').replace(/\s+;/g, ';').replace(/;\s*(\w)/, (_m, c: string) => `; ${c.toLowerCase()}`).replace(/\s+/g, ' ').replace(/\s+([,)])/g, '$1').trim());
}

const DOSE = /(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(mg|mcg|µg|g|IU)(?![A-Za-z])/i;
const PRACTICAL = /fasted|empty stomach|\b(1st|2nd|3rd)\s+(dose|of|if)\b|full dose|optional|\bif\b|\bwith\b|heat|split|evening|before|after|rest day only|^daily/i;

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function tidyName(s: string): string {
  const name = s
    .replace(/^optional:\s*/i, '')
    .replace(/[★:]+\s*$/u, '')
    .replace(/\s+/g, ' ')
    .trim();
  return tidyCase(name);
}

/**
 * A short practical note from the text after the dose: the clauses about timing or a
 * condition ("2nd dose", "if not taken PM", "with fat"). Mechanism and outcome claims are
 * left out: the plan says when, the evidence grade comes from v08.
 */
function practicalNote(rest: string): string {
  const groups = [...rest.matchAll(/\(([^)]*)\)?/g)].map((m) => m[1]!);
  const bare = rest.replace(/\([^)]*\)?/g, ' ').replace(/[★⚡✓]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (bare && bare.length <= 24) groups.unshift(bare);
  for (const g of groups) {
    const keep = g
      .split(/\s*[;,—]\s*/)
      .map((c) => c.replace(/[★]/gu, '').replace(/\s+/g, ' ').trim())
      .filter((c) => c && c.length <= 60 && PRACTICAL.test(c));
    if (keep.length) return tidyCase(keep.join('; ').slice(0, 80));
  }
  return '';
}

/** One bullet piece ("Zinc 15-30mg ★ (GLO1 cofactor)") as an item; null when it names nothing. */
export function parsePiece(piece: string): DashItem | null {
  const text = piece.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const optional = /^optional\b|\(optional/i.test(text);
  const m = DOSE.exec(text);
  let name: string;
  let dose = '';
  let rest = '';
  if (m && m.index > 0) {
    name = text.slice(0, m.index);
    const unit = m[3]!.toLowerCase() === 'iu' ? 'IU' : m[3]!.toLowerCase() === 'mcg' ? 'µg' : m[3]!.toLowerCase();
    dose = `${m[1]}${m[2] ? `–${m[2]}` : ''} ${unit}`;
    rest = text.slice(m.index + m[0].length);
    // "Omega-3 2.5g EPA + 1g DHA": keep what qualifies the dose with it.
    const qual = /^\s*((?:EPA|DHA|extract)(?:\s*\+\s*\d+(?:\.\d+)?\s*(?:mg|g)\s*(?:EPA|DHA))?)/i.exec(rest);
    if (qual) {
      dose += ` ${qual[1]!.replace(/\s*\+\s*/, ' + ').replace(/(\d)\s*(mg|g)/, '$1 $2')}`;
      rest = rest.slice(qual[0].length);
    }
  } else {
    const cut = text.search(/[(★]/u);
    name = cut > 0 ? text.slice(0, cut) : text;
    rest = cut > 0 ? text.slice(cut) : '';
  }
  name = tidyName(name);
  if (!name || name.length > 40) return null;
  // Statements, not doses: "Creatine actively trapping MGO ✓", "Easily digestible carbs".
  if (!dose && (/✓/u.test(text) || name.split(/\s+/).filter((w) => w !== '+').length > 3 || /\bcarbs?\b|\bfood\b/i.test(name))) return null;
  return { key: slug(name), name, dose, note: practicalNote(rest), optional, raw: text };
}

/** Splits "A 1g · B 2g" and "Rutin 250mg + Hesperidin 500mg" (a name after the +), not "2.5g EPA + 1g DHA". */
export function splitBullet(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/\s·\s/)) {
    const cut = part.search(/[(]/);
    const head = cut >= 0 ? part.slice(0, cut) : part;
    const tail = cut >= 0 ? part.slice(cut) : '';
    const pieces = head.split(/\s\+\s(?=[A-Za-z][A-Za-z.-]*(?:\s[A-Za-z.-]+)?\s?\d)/);
    pieces[pieces.length - 1] += tail;
    out.push(...pieces);
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** The supplement bullets of one row: "•" lines with their indented continuations, and dosed "★" lines. */
export function parseBullets(s: string): string[] {
  const bullets: string[] = [];
  let cur: string | null = null;
  const flush = () => {
    if (cur !== null) bullets.push(cur.replace(/\s+/g, ' ').trim());
    cur = null;
  };
  for (const raw of s.split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (line.startsWith('•')) {
      flush();
      cur = line.slice(1).trim();
    } else if (line.startsWith('★') && !/:\s*$/.test(line) && !/^★\s*[\w-]+:/u.test(line) && DOSE.test(line.slice(0, 40))) {
      flush();
      cur = line.replace(/^★\s*/u, '');
    } else if (cur !== null && /^\s{2,}/.test(raw) && !/^[⛔★]/u.test(line)) {
      cur += ` ${line}`;
    } else {
      flush();
    }
  }
  flush();
  return bullets;
}

export function parseItems(s: string): DashItem[] {
  const out: DashItem[] = [];
  for (const b of parseBullets(s)) {
    if (/arginine/i.test(b) && /remov|no\b/i.test(b)) continue;
    for (const piece of splitBullet(b)) {
      const it = parsePiece(piece);
      if (it && !out.some((o) => o.key === it.key)) out.push(it);
    }
  }
  return out;
}

/**
 * Dashboard names → v08 ingredient ids. Where v08 has two forms (fenugreek seed powder and
 * extract, two collagens, two cocoas) the name maps to the form a v08 stack uses.
 */
const ALIASES: [RegExp, string][] = [
  [/^creatine/, 'I01'], [/^beta-?alanine/, 'I02'], [/citrulline/, 'I03'], [/^(gse|grape-seed)/, 'I04'], [/^whey/, 'I05'],
  [/^omega-?3/, 'I06'], [/^(mg|magnesium)-glycinate/, 'I07'], [/^vit(amin)?-c$/, 'I08'], [/^sulforaphane/, 'I09'], [/beetroot/, 'I10'],
  [/^(vitamin-)?d3$|^k2$|^d3-/, 'I11'], [/^zinc/, 'I12'], [/^selenium/, 'I13'], [/^collagen/, 'I15'], [/^berberine/, 'I16'], [/^curcumin/, 'I17'],
  [/^ashwagandha/, 'I18'], [/^nmn/, 'I19'], [/^ala$|alpha-lipoic/, 'I20'], [/^nac$/, 'I21'], [/^tmg$|^betaine/, 'I22'], [/^fenugreek/, 'I23'],
  [/^spirulina/, 'I24'], [/^chlorella/, 'I25'], [/^ca-?akg/, 'I26'], [/^alcar$|^acetyl-l-carnitine/, 'I27'], [/^astaxanthin/, 'I28'],
  [/^(l-)?taurine/, 'I29'], [/^rhodiola/, 'I30'], [/^rutin|^hesperidin/, 'I31'], [/cinnamon/, 'I32'], [/^ubiquinol|^coq10/, 'I33'],
  [/^uc-ii/, 'I34'], [/^(l-)?theanine/, 'I37'], [/^hmb$/, 'I38'], [/^probiotic/, 'I40'], [/^cocoa/, 'I43'], [/^(l-)?arginine/, 'I44'],
  [/^pomegranate/, 'I45'], [/^leucine/, 'I46'], [/^resveratrol/, 'I47'], [/^pterostilbene/, 'I48'], [/^quercetin/, 'I49'], [/^fisetin/, 'I50'],
  [/^spermidine/, 'I51'], [/^egcg|^green-tea/, 'I52'], [/^moringa/, 'I53'], [/^ginkgo/, 'I54'], [/^(l-)?glutamine/, 'I55'],
  [/^benfotiamine/, 'I56'], [/^rosemary/, 'I57'], [/^camu/, 'I59'], [/^turmeric/, 'I61'], [/^maca/, 'I62'], [/^(panax-)?ginseng/, 'I63'],
  [/^acai/, 'I64'], [/^apigenin/, 'I65'], [/^clove/, 'I66'], [/^pqq/, 'I67'], [/caffeine/, 'I69'], [/^psyllium/, 'I70'], [/^glycine/, 'I71']
];

export function matchIngredient(key: string, pack: Pick<DataPack, 'ingredients'>): Ingredient | undefined {
  const hit = ALIASES.find(([re]) => re.test(key));
  return hit ? pack.ingredients.find((i) => i.id === hit[1]) : undefined;
}

function str(v: JsValue | undefined): string {
  return typeof v === 'string' ? v : '';
}

/** One plan constant (an array of rows) as slots; rows that are not a slot (totals) are left out. */
export function parsePlan(rows: JsValue | undefined, pack: Pick<DataPack, 'ingredients'>): DashSlot[] {
  if (!Array.isArray(rows)) return [];
  const out: DashSlot[] = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
    const t = str(r.t).split('\n');
    const kind = slotKind(t[1] ?? '');
    if (!kind) continue;
    const items = parseItems(str(r.s)).map((it) => {
      const ing = matchIngredient(it.key, pack);
      return ing ? { ...it, ingredientId: ing.id } : it;
    });
    out.push({ kind, clock: parseClock(t[0] ?? ''), label: tidyCase((t[1] ?? '').trim()), meal: parseMeal(str(r.n)), items });
  }
  return out;
}

/** The three plans from a Metabolic Intelligence dashboard snapshot (empty when the snapshot has none). */
export function dashPlans(snap: Pick<LegacySnapshot, 'consts'> | null, pack: Pick<DataPack, 'ingredients'>): DashPlans {
  const out: DashPlans = {};
  if (!snap) return out;
  for (const day of ['training', 'match', 'rest'] as PlanDay[]) {
    const slots = parsePlan(snap.consts[DASH_CONST[day]], pack);
    if (slots.length) out[day] = slots;
  }
  return out;
}
