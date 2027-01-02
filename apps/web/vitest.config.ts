import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

// the app's own `@/…` imports (tsconfig paths), so a test can load a module that uses them
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  esbuild: { jsx: 'automatic' },
  // e2e/ holds the Playwright screen tests (playwright.config.ts), not unit tests
  // 60 s per test: the suite is 550+ files on a shared CI runner, and the course / dance tests walk thousands of seeds and samples (a few seconds alone, more than the 5 s default when the workers
  // compete for the CPU); a hang still fails, just later
  test: { exclude: [...configDefaults.exclude, 'e2e/**'], testTimeout: 60_000, hookTimeout: 60_000,
    // CI only: one run of 562 files kept ending with a single 'Timeout calling onTaskUpdate' (the main process did not answer a worker for 60 s; every test had passed). Two workers and a quiet reporter
    // leave the main process (transforms + reporting for all workers) room to answer; locally nothing changes.
    ...(process.env.CI ? { maxWorkers: 2, reporters: ['dot', 'github-actions'] } : {}),
  },
});
