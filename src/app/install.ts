import { signal } from '@preact/signals';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Running as an installed app (Home Screen on iPhone, installed PWA on Android). */
export const isStandalone = signal(
  window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
);

/** iPhone and iPad: installing is manual (Share › Add to Home Screen). */
export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Android Chrome offers a prompt the app can show from a button. */
export const canPromptInstall = signal(false);
let deferred: BeforeInstallPromptEvent | null = null;

export function startInstallWatch(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    canPromptInstall.value = true;
  });
  window.addEventListener('appinstalled', () => {
    canPromptInstall.value = false;
    isStandalone.value = true;
  });
}

export async function promptInstall(): Promise<void> {
  if (!deferred) return;
  await deferred.prompt();
  await deferred.userChoice;
  deferred = null;
  canPromptInstall.value = false;
}
