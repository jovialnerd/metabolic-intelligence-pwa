import { signal } from '@preact/signals';
import { getSetting, setSetting } from '../data/settings';

/**
 * A short tick when a swipe lands on another day, week or month (1.10.0-alpha.53). Android's Chrome, and so the
 * Android app, can vibrate; iPhone browsers cannot, and there it does nothing. On by default; Settings › Your App turns
 * it off. Kept on this device.
 */
export const HAPTICS_KEY = 'motion.haptics';
export const haptics = signal(true);

let loaded = false;
export function loadHaptics(): void {
  if (loaded) return;
  loaded = true;
  void getSetting<boolean>(HAPTICS_KEY, true).then((v) => (haptics.value = v));
}

export function setHaptics(on: boolean): void {
  haptics.value = on;
  void setSetting(HAPTICS_KEY, on);
}

/** Whether this browser can vibrate at all. */
export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function tick(): void {
  if (!haptics.value || !canVibrate()) return;
  try {
    navigator.vibrate(8);
  } catch {
    // a browser may refuse before the first tap on the page; nothing to do
  }
}
