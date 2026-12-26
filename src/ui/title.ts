/**
 * Card titles in title case (1.10.0-alpha.27): every card's title reads "Core Metabolic Capacities", not
 * "Core metabolic capacities". Standard (APA) title case: each word starts with a capital, except articles,
 * short conjunctions and short prepositions (a, and, of, to, in…) inside the title. A word that already has a
 * capital after its first letter (HRV, VO₂max, HbA1c, BioAge, hs-CRP) or a unit (kg, mmHg) is kept as written.
 * Titles written in the screens are already in this form; titles that come from data go through it.
 */

const MINOR = new Set(['a', 'an', 'the', 'and', 'as', 'but', 'for', 'if', 'nor', 'or', 'so', 'yet', 'at', 'by', 'in', 'of', 'off', 'on', 'per', 'to', 'up', 'via', 'vs']);
const KEEP = new Set(['ms', 'kg', 'mmHg', 'bpm', 'cm', 'min', 'h', 'g/L', 'mg/L', 'm/s', 'e.g.']);

function capWord(w: string, edge: boolean): string {
  const m = /^([^\p{L}\p{N}]*)([\p{L}\p{N}][\s\S]*)$/u.exec(w);
  if (!m) return w;
  const [, lead, core] = m as unknown as [string, string, string];
  const bare = core.replace(/[^\p{L}\p{N}/.]+$/u, '');
  if (KEEP.has(bare)) return w;
  // Mixed case or an acronym: as written.
  if (/\p{Lu}/u.test(core.slice(1))) return w;
  // A minor word stays as written: low inside the title, a capital kept (grade A).
  if (!edge && MINOR.has(bare.toLowerCase())) return w;
  return lead + core.charAt(0).toUpperCase() + core.slice(1);
}

/** "Core metabolic capacities" → "Core Metabolic Capacities". */
export function titleCase(s: string): string {
  const words = s.split(' ');
  let start = true;
  return words
    .map((w, i) => {
      const edge = start || i === words.length - 1;
      start = /[:·?!–—]$/.test(w);
      // An acronym or a mixed-case word, hyphenated or not (hs-CRP, VO₂max), or a file name (stack.csv), stays as written.
      if (/\p{L}\.\p{L}/u.test(w) || /\p{Lu}/u.test(w.replace(/^[^\p{L}\p{N}]+/u, '').slice(1))) return w;
      // Hyphenated words: each part ("Heart-Rate Zones"); a minor word between two parts stays low ("Day-to-Day").
      const parts = w.split('-');
      return parts.map((part, j) => capWord(part, j === 0 ? edge : j === parts.length - 1)).join('-');
    })
    .join(' ');
}
