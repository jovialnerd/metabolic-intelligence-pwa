/**
 * The app's wording rules in one list (strategy document, "Wording"; 1.10.0-alpha.63): no diagnosis words said to
 * you, no promised outcomes, no 0–100 scores, and nothing that sets advice by sex. The lifestyle converter checks the
 * workbook's own text against this list and stops the build on a hit (tools/build-lifestyle.mjs), as it stops on a
 * formula error; the unit tests check what the screens show against it.
 *
 * - `advice`: the rule applies to texts that tell you what to do (targets). Evidence texts describe the people a
 *   study enrolled ("a trial in older women"), which is not advice by sex, so the sex rule leaves them alone.
 * - `warn`: reported, never stopping the build. "Causes" in a study finding or a safety note ("cold shock causes
 *   gasping") is not a claim about your own data; the app's own pattern texts are tested to never say it.
 */
export interface WordingRule {
  id: 'diagnosis' | 'promise' | 'score' | 'sex' | 'caused';
  what: string;
  pattern: RegExp;
  scope: 'all' | 'advice';
  warn?: boolean;
}

export const WORDING_RULES: WordingRule[] = [
  {
    id: 'diagnosis',
    what: 'tells you that you have a condition',
    pattern: /(?<!\bif )\byou (?:have|are) (?:been diagnosed|diabetic|pre-?diabetic|hypertensive|obese|depressed|anaemic|anemic)\b|\byour diagnosis\b/i,
    scope: 'all'
  },
  { id: 'promise', what: 'promises an outcome', pattern: /\bwill (?:improve|reduce|lower|raise|increase|prevent|cure|reverse|fix|boost|extend)\b|\bguarantee[sd]?\b|\bcures?\b/i, scope: 'all' },
  { id: 'score', what: 'a 0–100 score', pattern: /\b0\s*[–-]\s*100\b|\bout of 100\b|\b\d{1,3}\s*\/\s*100\b/i, scope: 'all' },
  { id: 'sex', what: 'sets advice by sex', pattern: /\b(?:men|women|male|female|males|females|man|woman|boys|girls)\b/i, scope: 'advice' },
  { id: 'caused', what: 'a causal word', pattern: /\bcaus(?:ed|es|ing)\b/i, scope: 'all', warn: true }
];

export interface WordingHit {
  rule: WordingRule['id'];
  what: string;
  /** The words that matched, and a little around them. */
  near: string;
  warn: boolean;
}

/** Every rule a text breaks. `advice`: the text tells you what to do (a target), so the advice-only rules apply. */
export function wordingHits(text: string | null | undefined, advice = false): WordingHit[] {
  if (!text) return [];
  const out: WordingHit[] = [];
  for (const r of WORDING_RULES) {
    if (r.scope === 'advice' && !advice) continue;
    const m = r.pattern.exec(text);
    if (m) out.push({ rule: r.id, what: r.what, near: text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).trim(), warn: !!r.warn });
  }
  return out;
}

/** The words that set advice by sex, for the screens' target filter (src/lifestyle/view.ts). */
export const SEX_WORDS = WORDING_RULES.find((r) => r.id === 'sex')!.pattern;

// ---------- Text filters (moved from src/lifestyle/view.ts in 1.10.0-alpha.72; unchanged) ----------

const ALCOHOL = /\balcohol\w*|\bwine\b|\bbeers?\b|\bspirits\b|\bstandard drinks?\b/i;

/**
 * A text with every part that matches `re` taken out: a clause between commas or semicolons when the rest of the
 * sentence stands, else the whole sentence. An empty string when nothing is left.
 */
function without(text: string | null | undefined, re: RegExp): string {
  if (!text) return '';
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept: string[] = [];
  for (const s of sentences) {
    if (!re.test(s)) {
      kept.push(s);
      continue;
    }
    const parts = s.split(/(?<=[,;])\s+/);
    const rest = parts.filter((p) => !re.test(p));
    // Keep the sentence only if what is left still starts it and ends it.
    if (rest.length && rest.length < parts.length && !re.test(parts[0]!)) {
      let t = rest.join(' ').replace(/[,;]\s*$/, '');
      if (!/[.!?]$/.test(t)) t += '.';
      kept.push(t);
    }
  }
  return kept.join(' ').trim();
}

/** A workbook text with every part about alcohol taken out (Nova, 23 December). */
export const appText = (text: string | null | undefined): string => without(text, ALCOHOL);

/**
 * A target as the screens show it (1.10.0-alpha.63): alcohol taken out, and the parts that set the amount by sex
 * ("US: 38 g male, 25 g female"), as the app's content is the same for everyone. The workbook itself is unchanged; the
 * lifestyle converter now stops on these, so workbook v04 can drop them.
 */
export const targetText = (text: string | null | undefined): string => without(appText(text), SEX_WORDS);
