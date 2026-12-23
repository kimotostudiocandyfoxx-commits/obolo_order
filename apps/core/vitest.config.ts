import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    // tests read the shared types from source, so they never depend on a stale packages/core-types/dist
    alias: [
      { find: '@obolo/core-types', replacement: resolve(__dirname, '../../packages/core-types/src/index.ts') },
      // the web adapter (apps/web/lib/core) is exercised against this server in test/webAdapter.contract.test.ts; its own `@/…` imports resolve to the web app
      { find: /^@\//, replacement: resolve(__dirname, '../web') + '/' },
      // CI installs only the core's dependencies: stand-ins for the two web-only packages that the web files read by the contract tests import at load (never called)
      { find: /^react$/, replacement: resolve(__dirname, 'test/stubs/react.ts') },
      { find: /^three(\/.*)?$/, replacement: resolve(__dirname, 'test/stubs/three.ts') },
    ],
  },
  test: { include: ['src/**/*.test.ts', 'test/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 },
});
