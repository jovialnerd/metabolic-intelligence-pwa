/// <reference types="vite/client" />

/** App version from package.json, injected at build time. */
declare const __APP_VERSION__: string;

/** Data pack pointer from public/data/pack.json, injected at build time. */
declare const __PACK__: import('./data/pack-types').PackPointer;
