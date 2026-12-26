import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8')) as { version: string };
const packPointerPath = resolve(import.meta.dirname, 'public/data/pack.json');
const packPointer = existsSync(packPointerPath) ? JSON.parse(readFileSync(packPointerPath, 'utf8')) : { pack: null };
/**
 * Older packs stay on the server for rollback (mi-datapack-release) but are not precached: a phone downloads only the
 * pack the pointer names (1.10.0-alpha.29, when v09 joined v08).
 */
const olderPacks = readdirSync(resolve(import.meta.dirname, 'public/data'))
  .filter((f) => /^datapack-v\d+\.json$/.test(f) && f !== packPointer.file)
  .map((f) => `data/${f}`);

/**
 * Writes dist/data/version.json after the build: the data-pack pointer kept in
 * public/data/pack.json (maintained by the mi-datapack-release skill) plus the
 * app version, build mode and build date. The app fetches this with
 * cache: 'no-store' to learn about new releases, so it never depends on the
 * server's cache headers.
 */
function versionFile(mode: string): Plugin {
  return {
    name: 'mi-version-file',
    apply: 'build',
    writeBundle(options) {
      const outDir = options.dir ?? resolve(import.meta.dirname, 'dist');
      const pointerPath = resolve(import.meta.dirname, 'public/data/pack.json');
      const pack = existsSync(pointerPath) ? JSON.parse(readFileSync(pointerPath, 'utf8')) : { pack: null };
      const out = { app: pkg.version, mode, built: new Date().toISOString().slice(0, 10), ...pack };
      mkdirSync(resolve(outDir, 'data'), { recursive: true });
      writeFileSync(resolve(outDir, 'data/version.json'), JSON.stringify(out, null, 2) + '\n');
    }
  };
}

/**
 * The lifestyle pack (workbook v03, lifestyle phase 1, 1.10.0-alpha.59) ships in staging builds only, until the
 * expert review before production (decision 8). Its pointer, staging-data/lifestyle.json, is built in as
 * __LIFESTYLE__ and the file goes to data/, where the service worker precaches it. A file whose SHA-256 differs
 * from the pointer stops the build.
 */
const lifestylePointerPath = resolve(import.meta.dirname, 'staging-data/lifestyle.json');
const lifestylePointer = existsSync(lifestylePointerPath) ? JSON.parse(readFileSync(lifestylePointerPath, 'utf8')) : null;
function lifestylePack(mode: string): Plugin {
  return {
    name: 'mi-lifestyle-pack',
    apply: 'build',
    generateBundle() {
      if (mode !== 'staging' || !lifestylePointer) return;
      const source = readFileSync(resolve(import.meta.dirname, 'staging-data', lifestylePointer.file));
      const sha = createHash('sha256').update(source).digest('hex');
      if (sha !== lifestylePointer.sha256) throw new Error(`lifestyle pack ${lifestylePointer.file}: SHA-256 ${sha} is not the pointer's ${lifestylePointer.sha256}`);
      this.emitFile({ type: 'asset', fileName: `data/${lifestylePointer.file}`, source });
    }
  };
}

/**
 * The glycation pack (workbook v05 AGE layer, 1.10.0-alpha.72): the AGE map, methods (no drugs), tests, the skin
 * reading's age table, food preparation, sourcing, organic and early signals. Staging only, like the lifestyle pack,
 * and checked the same way; no screen reads it yet (Nova, 24 December: step 1 is data with no screens).
 */
/**
 * The kitchen pack (workbook v05's cooking and buying; 1.10.0-alpha.74): public/data/kitchen-vNN.json, copied as is
 * and precached, in every build. Its pointer is built in (__KITCHEN__) and the file is checked against it on load.
 */
const kitchenPointer = JSON.parse(readFileSync(resolve(import.meta.dirname, 'public/data/kitchen.json'), 'utf8'));
const olderKitchens = readdirSync(resolve(import.meta.dirname, 'public/data'))
  .filter((f) => /^kitchen-v\d+\.json$/.test(f) && f !== kitchenPointer.file)
  .map((f) => `data/${f}`);
/** The signals pack (workbook v05: the skin AGE reading's age table and early signals; 1.10.0-alpha.75), as the kitchen pack. */
const signalsPointer = JSON.parse(readFileSync(resolve(import.meta.dirname, 'public/data/signals.json'), 'utf8'));
const olderSignals = readdirSync(resolve(import.meta.dirname, 'public/data'))
  .filter((f) => /^signals-v\d+\.json$/.test(f) && f !== signalsPointer.file)
  .map((f) => `data/${f}`);
const glycationPointerPath = resolve(import.meta.dirname, 'staging-data/glycation.json');
const glycationPointer = existsSync(glycationPointerPath) ? JSON.parse(readFileSync(glycationPointerPath, 'utf8')) : null;
function glycationPack(mode: string): Plugin {
  return {
    name: 'mi-glycation-pack',
    apply: 'build',
    generateBundle() {
      if (mode !== 'staging' || !glycationPointer) return;
      const source = readFileSync(resolve(import.meta.dirname, 'staging-data', glycationPointer.file));
      const sha = createHash('sha256').update(source).digest('hex');
      if (sha !== glycationPointer.sha256) throw new Error(`glycation pack ${glycationPointer.file}: SHA-256 ${sha} is not the pointer's ${glycationPointer.sha256}`);
      this.emitFile({ type: 'asset', fileName: `data/${glycationPointer.file}`, source });
    }
  };
}

/**
 * MediaPipe Tasks (Skin check) sends usage metrics to Google every minute
 * (odml.pa.googleapis.com) unless stopped; the app has no outside origins, so
 * this build removes the logger from the pinned 1.4.0 bundle. Each edit must
 * match exactly once, so a new version fails the build instead of slipping by.
 * Apache-2.0 allows the change; it is listed in the release notes. The CSP
 * (connect-src 'self') would block the request anyway.
 */
function mediapipeNoMetrics(): Plugin {
  const edits: [string, string][] = [
    ['"https://odml.pa.googleapis.com/v1/log"', '""'],
    ['this.h=setInterval(()=>{this.flush()},6e4)', 'this.h=void 0'],
    ['(t=t.l).error||t.i.push(e)', 'void t']
  ];
  return {
    name: 'mi-mediapipe-no-metrics',
    enforce: 'pre',
    transform(code, id) {
      if (!/@mediapipe[\\/]tasks-vision[\\/]vision_bundle\.mjs/.test(id)) return null;
      let out = code;
      for (const [from, to] of edits) {
        const n = out.split(from).length - 1;
        if (n !== 1) throw new Error(`mediapipe metrics patch: expected 1 match of ${from}, found ${n}`);
        out = out.replace(from, to);
      }
      return { code: out, map: null };
    }
  };
}

/**
 * Content-Security-Policy as a <meta> tag in the built index.html, so it holds
 * even when the server ignores .htaccess. Not applied in dev (HMR needs ws:).
 */
function cspMeta(): Plugin {
  const csp = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets the Skin check compile MediaPipe's WebAssembly; it allows no eval of JS.
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'"
  ].join('; ');
  return {
    name: 'mi-csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
    }
  };
}

export default defineConfig(({ mode }) => ({
  // Staging lives in /staging/ on the same subdomain: its own service-worker
  // scope, its own databases and caches (mi-staging-*), its own install.
  base: mode === 'staging' ? '/staging/' : '/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // The data pack this build ships with, so the app can load it offline.
    __PACK__: JSON.stringify({ pack: packPointer.pack, file: packPointer.file, sha256: packPointer.sha256, schema: packPointer.schema }),
    // Staging only (see lifestylePack): production builds carry null and no file.
    __LIFESTYLE__: JSON.stringify(mode === 'staging' ? lifestylePointer : null),
    __GLYCATION__: JSON.stringify(mode === 'staging' ? glycationPointer : null),
    __KITCHEN__: JSON.stringify(kitchenPointer),
    __SIGNALS__: JSON.stringify(signalsPointer)
  },
  // Pre-bundling would skip the metrics patch in dev.
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
  plugins: [
    mediapipeNoMetrics(),
    preact(),
    lifestylePack(mode),
    glycationPack(mode),
    cspMeta(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // Registration is done in src/app/sw-register.ts with updateViaCache: 'none'.
      injectRegister: false,
      manifestFilename: 'manifest.json',
      // Icons are already in the precache glob below; listing them twice adds duplicates.
      includeManifestIcons: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        // version.json must always come from the network; packs are precached by name.
        // The Skin check's MediaPipe loader (330 KB), runtime and model are cached on first use
        // instead (src/sw.ts), so the app's install stays small.
        globIgnores: ['data/version.json', 'data/pack.json', 'data/kitchen.json', 'data/signals.json', ...olderPacks, ...olderKitchens, ...olderSignals, '**/vision_wasm_internal*', 'models/**']
      },
      manifest: {
        // Relative URLs resolve against manifest.json, so the same manifest works
        // at / (production) and /staging/ (staging).
        id: './',
        name: mode === 'staging' ? 'Metabolic Intelligence (staging)' : 'Metabolic Intelligence',
        short_name: mode === 'staging' ? 'MI staging' : 'MI',
        description: 'Daily wellbeing dashboard: markers, stack, training and recovery. Your data stays on this device.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0B1626',
        theme_color: '#1B5FA6',
        icons: [
          { src: 'icons/mi-icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/mi-icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/mi-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      devOptions: { enabled: false }
    }),
    versionFile(mode)
  ]
}));
