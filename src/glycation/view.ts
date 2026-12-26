/**
 * The Glycation Map's view of the glycation pack (Phase 14, boards 173–174; 1.10.0-alpha.73). Pure functions: the
 * workbook's texts in the app's words, the five stages with your word for each, Look here first, and what was
 * checked at each stage. Nothing here is a score, and nothing changes the Playbook's ranking.
 *
 * Nova, 24–25 December: drugs stay out of the app entirely; keep the wording changes shown on the boards; take gums
 * out of the map too (oral care is left out of the lifestyle layer); stage 5 reads the home blood pressure average;
 * Take care shows to everyone, so no safety answer is ever revealed.
 */
import { appText } from '../content/wording';
import type { GlycationMethod, GlycationPack } from './types';

/**
 * The workbook's words that the app changes, each tested to still match glycation pack v05 (a new workbook that
 * rewords one of them shows up as a failing test, not as an unchanged sentence on screen).
 */
export const APP_WORDING: ReadonlyArray<{ id: string; find: RegExp; to: string }> = [
  // drugs stay out entirely (decision 2, 24 December)
  { id: 'no-drugs-summary', find: / Drugs built to stop AGEs forming, or to block their receptor, missed their main goals in large trials\./, to: '' },
  { id: 'no-drugs-stage5', find: / RAGE blockers failed in Alzheimer's disease\./, to: '' },
  // the workbook's sheet names become the app's places
  { id: 'playbook-ranking', find: /the ranking in Lifestyle Priorities/, to: 'your Playbook' },
  { id: 'playbook-actions', find: /your top actions in Lifestyle Priorities/, to: 'your top actions in your Playbook' },
  { id: 'part-codes', find: / Read 28a and 28b apart\./, to: ' Read blood sugar and AGE exposure apart.' },
  { id: 'part-code-28a', find: / and counts as blood sugar \(28a\)/, to: ' and counts as blood sugar' },
  // what nobody has shown: the first sentence only (no figure for one sex; no note on the evidence rule)
  { id: 'nobody-first', find: /^(That lowering AGEs, by itself, prevents disease or improves an organ in people\.) .*$/s, to: '$1' },
  // gums out (25 December)
  { id: 'no-gums', find: /, sleep, stress and gum disease\./, to: ', sleep and stress.' }
];

/** One text in the app's words: the rules above, then alcohol taken out (appText). */
export function mapText(text: string | null | undefined): string {
  let t = text ?? '';
  for (const r of APP_WORDING) t = t.replace(r.find, r.to);
  return appText(t);
}

/** The rules that no longer match anything in a pack (a test keeps this empty). */
export function staleWording(pack: GlycationPack): string[] {
  const texts = [pack.pathway.intro, ...pack.pathway.short.map((x) => x.text), ...pack.pathway.stages.flatMap((s) => Object.values(s))];
  return APP_WORDING.filter((r) => !texts.some((t) => new RegExp(r.find.source, r.find.flags.replace('g', '')).test(t))).map((r) => r.id);
}

export type Word = 'Good' | 'Watch' | 'Act' | 'Clinician first' | 'No data' | 'Track only';
export const WORDS: readonly Word[] = ['Good', 'Watch', 'Act', 'Clinician first'];

/** The worst word of the scores given (the workbook's CHOOSE(MAX(...)+1, ...)); "No data" with none. */
export function worst(scores: ReadonlyArray<number | null | undefined>): Word {
  const s = scores.filter((x): x is number => typeof x === 'number');
  return s.length ? WORDS[Math.min(3, Math.max(...s))]! : 'No data';
}

/** The five stages and the drivers, with the app inputs whose worst word is the stage's (the workbook's "For you"). */
export const STAGES = [
  { n: 0, key: 'Drivers', name: 'Drivers', inputs: ['whtr', 'sleep', 'pss'], look: 'drivers (weight, sleep, stress)' },
  { n: 1, key: '1 Supply', name: 'Supply', inputs: ['a1c', 'fpg', 'tg'], look: 'stage 1 (supply)' },
  { n: 2, key: '2 Food and smoke', name: 'Food and smoke', inputs: ['smoke', 'vape', 'upf'], look: 'stage 2 (food and smoke)' },
  { n: 3, key: '3 Defence and clearance', name: 'Defence and clearance', inputs: ['egfr', 'uacr'], look: 'stage 3 (defence and clearance)' },
  { n: 4, key: '4 Build-up and renewal', name: 'Build-up and renewal', inputs: ['saf'], look: 'stage 4 (build-up)' },
  { n: 5, key: '5 Signal and organs', name: 'Signal and organs', inputs: ['crp', 'sbp'], look: 'stage 5 (signal and organs)' }
] as const;
export type Stage = (typeof STAGES)[number];

/**
 * A stage's word. Build-up reads the skin AGE reading (1.10.0-alpha.75): the workbook rates it Watch above usual,
 * Good otherwise, Track only outside 18 to 70, No data without one (src/signals/view.ts, buildUpWord), never Act.
 */
export function stageWord(st: Stage, scores: Readonly<Record<string, number | null | undefined>>, buildUp: Word = 'No data'): Word {
  if (st.n === 4) return buildUp;
  return worst(st.inputs.map((id) => scores[id]));
}

/** Look here first (the workbook's row 22): the stages at the worst word, or a line when none is weak. */
export function lookHere(words: ReadonlyArray<{ st: Stage; word: Word }>): string {
  for (const w of ['Clinician first', 'Act', 'Watch'] as const) {
    const hit = words.filter((x) => x.word === w).map((x) => x.st.look);
    if (hit.length) return `${w === 'Clinician first' ? 'See a clinician first about' : w}: ${hit.join('; ')}.`;
  }
  return words.some((x) => x.word === 'Good') ? 'No weak number among those entered.' : 'Add your numbers to see where to look first.';
}

/** A Playbook line "Moderate aerobic training (zone 2) [A+ L]" or "No tobacco [B, link only]" as name, grade and note. */
export function stepParts(line: string): { name: string; grade: string | null; note: string } {
  const m = /^(.*?)\s*\[([A-D])[^\],;]*(?:[,;]\s*([^\]]*))?\]\s*(\(adapted\))?$/.exec(line);
  if (!m) return { name: line, grade: null, note: '' };
  let note = (m[3] ?? '').replace(/^narrowly: /, 'only ');
  if (m[4]) note = note ? `${note}; adapted for you` : 'adapted for you';
  return { name: m[1]!, grade: m[2]!, note };
}

const GUMS = /\bgums?\b/i;
/** The methods the map shows: no drugs (the pack has none), no gums, none whose name is about alcohol. */
export function shownMethods(pack: GlycationPack): GlycationMethod[] {
  return pack.methods.filter((m) => !GUMS.test(m.method) && mapText(m.method) !== '');
}

export const HELD_UP = ['Supported', 'Promising', 'Mixed'] as const;
const ORDER: Record<string, number> = { Supported: 0, Promising: 1, Mixed: 2, 'No clear effect': 3, 'Too few sources': 4, 'No independent study': 5 };
const byEvidence = (a: GlycationMethod, b: GlycationMethod) => (ORDER[a.verdict] ?? 9) - (ORDER[b.verdict] ?? 9) || (b.sources ?? 0) - (a.sources ?? 0);

/** A stage's tally: how many steps were checked and how many held up ("3 supported, 1 promising, 2 mixed"). */
export function tally(pack: GlycationPack, st: Stage): { checked: number; held: string } {
  const ms = shownMethods(pack).filter((m) => m.stage === st.key);
  const c = (v: string) => ms.filter((m) => m.verdict === v).length;
  const held = HELD_UP.filter((v) => c(v)).map((v) => `${c(v)} ${v.toLowerCase()}`).join(', ');
  return { checked: ms.length, held: held || 'none supported' };
}

export const GROUPS = [
  { title: 'Habits and exposure', domains: ['Lifestyle', 'Exposure'] },
  { title: 'Cooking', domains: ['Food preparation'] },
  { title: 'Food choice', domains: ['Food nature', 'Food and superfood'] }
] as const;

/** What acts at a stage, by group: what held up first; the rest counted by verdict. Supplements apart. */
export function stageGroups(pack: GlycationPack, st: Stage) {
  const ms = shownMethods(pack).filter((m) => m.stage === st.key);
  const groups = GROUPS.map((g) => {
    const xs = ms.filter((m) => (g.domains as readonly string[]).includes(m.domain)).sort(byEvidence);
    const held = xs.filter((m) => (HELD_UP as readonly string[]).includes(m.verdict));
    const rest = xs.filter((m) => !held.includes(m));
    const counts = Object.keys(ORDER).map((v) => [v, rest.filter((m) => m.verdict === v).length] as const).filter(([, n]) => n);
    return { title: g.title, held, rest, restText: counts.map(([v, n]) => `${n} ${v.toLowerCase()}`).join(', ') };
  }).filter((g) => g.held.length || g.rest.length);
  const supplements = ms.filter((m) => m.domain === 'Supplement').sort(byEvidence);
  return { groups, supplements };
}

/** The pack's line for a label of the short answer, in the app's words. */
export const shortText = (pack: GlycationPack, label: string): string => mapText(pack.pathway.short.find((x) => x.label === label)?.text);

/** A stage's own words without the workbook's 1a/1b codes; `lead` keeps the first two sentences. */
export function stageWhat(text: string, lead = false): string {
  const t = mapText(text).replace(/\b[1-5][a-d] /g, '');
  if (!lead) return t;
  return t.replace(/ ?HbA1c is .*$/, '').split(/(?<=\.)\s/).slice(0, 2).join(' ');
}

/** The supplements line at a stage: the workbook's own first line, or that nothing was found. */
export function supplementLine(items: string): string {
  const first = mapText(items.split('\n')[0]);
  return first.startsWith('Nothing here is proven') ? first : 'Nothing found for this stage.';
}
