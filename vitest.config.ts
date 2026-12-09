import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify('test'), __PACK__: JSON.stringify({ pack: null }) },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/real/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts']
  }
});
