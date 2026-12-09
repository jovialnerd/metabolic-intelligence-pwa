import { signal } from '@preact/signals';
import { Workbox } from 'workbox-window';

/** True when a new version is installed and waiting for the user to accept it. */
export const updateWaiting = signal(false);
/** True once the app has been cached and can open with no network. */
export const offlineReady = signal(false);

let wb: Workbox | null = null;

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  // updateViaCache: 'none' makes the browser fetch sw.js past every HTTP cache,
  // so updates arrive even if the server sends long cache headers.
  wb = new Workbox(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' });
  wb.addEventListener('waiting', () => {
    updateWaiting.value = true;
  });
  wb.addEventListener('controlling', (event) => {
    // On a first visit clientsClaim() also fires this; nothing changed then, and a reload
    // would throw away whatever the user had started (an import, a form). Reload only
    // when an update the user accepted takes over.
    if (event.isUpdate) window.location.reload();
  });
  wb.addEventListener('activated', (event) => {
    if (!event.isUpdate) offlineReady.value = true;
  });
  void wb.register().then(() => {
    if (navigator.serviceWorker.controller) offlineReady.value = true;
  });
  // Check for a new version when the app comes back to the foreground.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void wb?.update();
  });
}

export function acceptUpdate(): void {
  wb?.messageSkipWaiting();
}
