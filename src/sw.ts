/// <reference lib="webworker" />
import { clientsClaim, setCacheNameDetails } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare let self: ServiceWorkerGlobalScope;

// Staging builds use their own cache names, like their own database names.
const PREFIX = import.meta.env.MODE === 'staging' ? 'mi-staging' : 'mi';
setCacheNameDetails({ prefix: PREFIX });

// Skin check: MediaPipe's loader and WebAssembly runtime (hashed assets) and the face model are
// large and used by one screen, so they are kept on first use instead of precached. Cache first;
// a new hashed runtime replaces the old one, and a new model ships under a new cache name.
const SKIN_CACHE = `${PREFIX}-skin-v1`;
const SKIN_FILE = /\/(assets\/vision_wasm_internal-[^/]+\.(?:js|wasm)|models\/[^/]+\.task)$/;
const kindOf = (path: string) => (path.endsWith('.task') ? path : path.slice(path.lastIndexOf('.')));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !SKIN_FILE.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(SKIN_CACHE);
    const hit = await cache.match(event.request, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(event.request);
    if (res.ok) {
      for (const old of await cache.keys()) {
        const p = new URL(old.url).pathname;
        if (p !== url.pathname && kindOf(p) === kindOf(url.pathname) && !p.endsWith('.task')) await cache.delete(old);
      }
      await cache.put(event.request, res.clone());
    }
    return res;
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith(`${PREFIX}-skin-`) && k !== SKIN_CACHE).map((k) => caches.delete(k))
  )));
});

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
