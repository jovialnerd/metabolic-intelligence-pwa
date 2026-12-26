import { blocksOf, backAfter } from './payoff';
import { onPlan, type ActionLog } from './action-log';
import { shift } from './baseline';
import { hm, type DayStatus } from './status';

/**
 * The "last time" line under Three for Today (1.10.0-alpha.40; board 103), from your own action log: what came after
 * the last time a morning like this one, with a count. "Came before", never "because"; nothing until there is a
 * last time.
 */
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export function lastTimeLine(log: ActionLog, status: DayStatus, today: string, sleep: ReadonlyMap<string, number>): string | null {
  if (status === 'recover') {
    const blocks = blocksOf(log, today).filter((b) => daysBetween(b.last, today) > 1);
    const last = blocks[blocks.length - 1];
    if (!last) return null;
    const back = [1, 2, 3].map((k) => shift(last.last, k)).find((d) => d < today && log[d]?.status && log[d]!.status !== 'recover');
    const n = blocks.filter((b) => backAfter(log, b.last, today)).length;
    const month = MONTH[Number(last.first.slice(5, 7)) - 1];
    const head = back
      ? `Last time: after ${last.days} recovery day${last.days === 1 ? '' : 's'} in ${month}, you were back to ${log[back]!.status === 'primed' ? 'Primed' : 'Steady'} on day ${daysBetween(last.first, back) + 1}.`
      : `Last time: ${last.days} recovery day${last.days === 1 ? '' : 's'} in ${month}.`;
    return `${head} That came before in ${n} of your last ${blocks.length} recovery block${blocks.length === 1 ? '' : 's'}.`;
  }
  if (status === 'steady') {
    const evenings = Object.keys(log).filter((d) => d < today && log[d]!.done.includes('sleep') && log[shift(d, 1)]?.status);
    if (evenings.length < 5) return null;
    const good = evenings.filter((d) => log[shift(d, 1)]!.status !== 'recover').length;
    return `After evenings you ticked Lights out, the next morning was Steady or Primed on ${good} of ${evenings.length}.`;
  }
  const primed = Object.keys(log).filter((d) => d < today && log[d]!.status === 'primed').sort().slice(-3);
  if (primed.length < 2) return null;
  const nights = primed.map((d) => sleep.get(d));
  if (nights.every((v) => v !== undefined && v >= 7 * 3600)) {
    const floor = Math.floor(Math.min(...(nights as number[])) / 900) * 900;
    return `Your last ${primed.length} Primed days followed nights of ${hm(floor)} or more.`;
  }
  const easy = primed.filter((d) => { const e = log[shift(d, -1)]; return !!e && (e.done.some((x) => x === 'train-easy' || x === 'train-rest' || x === 'train-restday') || (!!e.status && e.status === 'recover' && onPlan(e))); });
  return easy.length === primed.length ? `Your last ${primed.length} Primed days followed an easy or rest day.` : null;
}
