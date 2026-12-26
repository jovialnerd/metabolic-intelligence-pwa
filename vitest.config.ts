import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify('test'), __PACK__: JSON.stringify({ pack: null }), __LIFESTYLE__: 'null', __GLYCATION__: 'null', __KITCHEN__: JSON.stringify(JSON.parse(readFileSync('public/data/kitchen.json', 'utf8'))), __SIGNALS__: JSON.stringify(JSON.parse(readFileSync('public/data/signals.json', 'utf8'))) },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/real/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts']
  }
});
