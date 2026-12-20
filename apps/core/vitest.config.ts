import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    // tests read the shared types from source, so they never depend on a stale packages/core-types/dist
    alias: { '@obolo/core-types': resolve(__dirname, '../../packages/core-types/src/index.ts') },
  },
  test: { include: ['src/**/*.test.ts', 'test/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 },
});
