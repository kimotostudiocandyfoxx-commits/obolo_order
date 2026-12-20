import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    // tests read the shared types from source, so they never depend on a stale packages/core-types/dist
    alias: {
      '@obolo/core-types': resolve(__dirname, '../../packages/core-types/src/index.ts'),
      // the web adapter (apps/web/lib/core) is exercised against this server in test/webAdapter.contract.test.ts; its own `@/…` imports resolve to the web app
      '@': resolve(__dirname, '../web'),
    },
  },
  test: { include: ['src/**/*.test.ts', 'test/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 },
});
