/// <reference lib="webworker" />
import { clientsClaim, setCacheNameDetails } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare let self: ServiceWorkerGlobalScope;

// Staging builds use their own cache names, like their own database names.
setCacheNameDetails({ prefix: import.meta.env.MODE === 'staging' ? 'mi-staging' : 'mi' });

// Precache the app shell, fonts, icons and the data pack listed in the build manifest.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Every navigation inside the app is answered by the cached index.html, so the
// app opens with no network. version.json is never cached (see vite.config.ts).
// The production worker leaves /staging/ alone, so the staging copy always loads itself.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), {
    denylist: import.meta.env.MODE === 'staging' ? [] : [/^\/staging\//]
  })
);

// A new version waits until the user taps "Update" in the app.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') void self.skipWaiting();
});

clientsClaim();
