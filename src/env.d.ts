/// <reference types="vite/client" />

/** App version from package.json, injected at build time. */
declare const __APP_VERSION__: string;

/** Data pack pointer from public/data/pack.json, injected at build time. */
declare const __PACK__: import('./data/pack-types').PackPointer;
/** The lifestyle pack's pointer in staging builds; null in production (vite.config.ts, lifestylePack). */
declare const __LIFESTYLE__: { pack: string; file: string; sha256: string; schema: number } | null;
declare const __GLYCATION__: { pack: string; file: string; sha256: string; schema: number } | null;
declare const __KITCHEN__: { pack: string; file: string; sha256: string; schema: number } | null;
declare const __SIGNALS__: { pack: string; file: string; sha256: string; schema: number } | null;
