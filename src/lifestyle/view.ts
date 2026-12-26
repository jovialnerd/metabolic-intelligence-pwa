/**
 * What the app shows of the engine's result. The engine stays a faithful copy of the workbook; app decisions apply
 * here, after ranking, so the actions left keep the workbook's order.
 *
 * - Decision 9 (Nova, 23 December 2026): the "Microbiome & oral care" domain is left out of the value map, so its
 *   actions (B1–B4 in v03) are dropped from every list.
 * - Nova, 23 December 2026: alcohol has no place in the app, so the workbook's alcohol action (A2) is dropped, the
 *   habits check does not ask about it (inputs.ts), and `appText` removes every sentence or clause about it from the
 *   workbook's texts before a screen shows them.
 */
import type { LifestylePack, LifestyleResult } from './types';

export const HIDDEN_DOMAINS = ['Microbiome & Oral/Barrier Care'];
export const HIDDEN_ACTIONS = ['A2'];

export function hiddenActions(pack: LifestylePack): Set<string> {
  return new Set(pack.actions.filter((a) => HIDDEN_DOMAINS.includes(a.domain) || HIDDEN_ACTIONS.includes(a.id)).map((a) => a.id));
}

// The text filters live with the wording rules (src/content/wording.ts), so the lifestyle converter can use them too.
import { appText, targetText } from '../content/wording';
export { appText, targetText };

export function appView(pack: LifestylePack, r: LifestyleResult): LifestyleResult {
  const hidden = hiddenActions(pack);
  const names = pack.actions.filter((a) => hidden.has(a.id)).map((a) => a.name);
  // A line is "<action name>", maybe followed by " [grade]" or " (adapted)".
  const isHidden = (line: string) => names.some((n) => line === n || line.startsWith(`${n} `));
  const keep = (lines: readonly string[]) => lines.filter((l) => !isHidden(l));
  return {
    ...r,
    actions: r.actions.filter((a) => !hidden.has(a.id)).map((a) => ({ ...a, target: targetText(a.target), care: appText(a.care), helps: appText(a.helps) })),
    top: r.top.filter((id) => !hidden.has(id)),
    aims: Object.fromEntries(Object.entries(r.aims).map(([k, v]) => [k, keep(v)])),
    categoryTop: Object.fromEntries(Object.entries(r.categoryTop).map(([k, v]) => [k, keep(v) as [string, string, string]])),
    glycation: r.glycation.map((g) => ({ ...g, steps: keep(g.steps), food: g.food === null ? null : appText(g.food) })),
    clinician: keep(r.clinician),
    blocked: keep(r.blocked)
  };
}
