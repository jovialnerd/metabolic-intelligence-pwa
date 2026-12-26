import { getSetting, setSetting, touch } from '../data/settings';
import { ACTION_LOG_KEY, recordDay, type ActionDayLog, type ActionLog } from './action-log';

/** Writes one at a time, so two quick taps never drop each other's change. */
let chain: Promise<unknown> = Promise.resolve();
const queue = <T,>(f: () => Promise<T>): Promise<T> => {
  const p = chain.then(f, f);
  chain = p.catch(() => undefined);
  return p;
};

export const readActionLog = (): Promise<ActionLog> => getSetting<ActionLog>(ACTION_LOG_KEY, {});

/** Today's actions as shown and tapped (Three for Today calls this as you tap). */
export function writeActionDay(entry: ActionDayLog, today: string): Promise<void> {
  return queue(async () => {
    const log = await readActionLog();
    const old = log[entry.day];
    if (old && JSON.stringify({ ...old, repaired: undefined }) === JSON.stringify({ ...entry, repaired: undefined })) return;
    await setSetting(ACTION_LOG_KEY, recordDay(log, entry, today));
  });
}

/** "It counts": a missed day of this week made up today with its 10-minute walk. */
export function markRepaired(day: string, today: string): Promise<void> {
  return queue(async () => {
    const log = await readActionLog();
    const e = log[day];
    if (!e) return;
    await setSetting(ACTION_LOG_KEY, { ...log, [day]: { ...e, repaired: today } });
    touch();
  });
}
