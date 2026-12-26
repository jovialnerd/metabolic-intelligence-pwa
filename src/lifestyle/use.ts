import { useEffect, useState } from 'preact/hooks';
import { dataVersion, shared } from '../data/settings';
import { localDay } from '../ui/day';
import { runEngine } from './engine';
import { buildProfileInputs, SAFETY_KEYS, type AdapterResult } from './inputs';
import { loadLifestyle } from './load';
import { playbook, type Playbook } from './playbook';
import { readAdapterData } from './read';
import type { LifestyleAnswer, LifestylePack, LifestyleResult } from './types';
import { appView } from './view';

export { hasLifestyle } from './has';

export type PlaybookState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error'; message: string }
  | { status: 'safety'; answers: LifestyleAnswer[] }
  | { status: 'ready'; pack: LifestylePack; book: Playbook; inputs: AdapterResult; answers: LifestyleAnswer[]; result: LifestyleResult };

/** The six safety questions all answered at least once (board 141: before the first Playbook). */
export const safetyDone = (answers: readonly LifestyleAnswer[]): boolean => Object.keys(SAFETY_KEYS).every((k) => answers.some((a) => a.key === k));

async function computePlaybook(today: string): Promise<Exclude<PlaybookState, { status: 'loading' }>> {
  const ls = await loadLifestyle();
  if (ls.status !== 'ready') return ls.status === 'none' ? { status: 'none' } : { status: 'error', message: ls.message };
  const data = await readAdapterData(today);
  if (!safetyDone(data.answers)) return { status: 'safety', answers: data.answers };
  const inputs = buildProfileInputs(ls.pack, data);
  const r = appView(ls.pack, runEngine(ls.pack, inputs.inputs));
  return { status: 'ready', pack: ls.pack, book: playbook(ls.pack, r, inputs, today), inputs, answers: data.answers, result: r };
}

/**
 * The engine on this phone's data, once per data version and day: Today, Plan, Train and Map share one run
 * (1.10.0-alpha.62). Nothing leaves the phone.
 */
export function loadPlaybook(): Promise<Exclude<PlaybookState, { status: 'loading' }>> {
  const today = localDay();
  return shared(`lifestyle.playbook.${today}`, () => computePlaybook(today).catch((e: unknown) => ({ status: 'error' as const, message: e instanceof Error ? e.message : String(e) })));
}

/** The Playbook for the screens; again whenever personal data changes. */
export function usePlaybook(): PlaybookState {
  const [s, set] = useState<PlaybookState>({ status: 'loading' });
  const v = dataVersion.value;
  useEffect(() => {
    let live = true;
    void loadPlaybook().then((x) => live && set(x));
    return () => {
      live = false;
    };
  }, [v]);
  return s;
}
