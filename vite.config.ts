import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8')) as { version: string };
const packPointerPath = resolve(import.meta.dirname, 'public/data/pack.json');
const packPointer = existsSync(packPointerPath) ? JSON.parse(readFileSync(packPointerPath, 'utf8')) : { pack: null };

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
 * Content-Security-Policy as a <meta> tag in the built index.html, so it holds
 * even when the server ignores .htaccess. Not applied in dev (HMR needs ws:).
 */
function cspMeta(): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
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
    __PACK__: JSON.stringify({ pack: packPointer.pack, file: packPointer.file, sha256: packPointer.sha256, schema: packPointer.schema })
  },
  plugins: [
    preact(),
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
        globIgnores: ['data/version.json', 'data/pack.json']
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
        background_color: '#F4F1EA',
        theme_color: '#0F5E6E',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      devOptions: { enabled: false }
    }),
    versionFile(mode)
  ]
}));
