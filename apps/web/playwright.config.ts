import { defineConfig } from '@playwright/test';

/**
 * The screen tests (design/spec/README.md §7). They run against the built web app in demo mode
 * (NEXT_PUBLIC_API_URL empty: lib/api/demo.ts in the browser) — no server and no secrets.
 *   pnpm --filter @obolo/web build && pnpm --filter @obolo/web e2e            compare with the approved pictures
 *   pnpm --filter @obolo/web e2e --update-snapshots                            make them again (only after the client's OK)
 * E2E_BASE=http://localhost:3000 uses a server that is already running.
 */
const port = Number(process.env.E2E_PORT ?? 3311);
const base = process.env.E2E_BASE ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: './e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  outputDir: './e2e/.results',
  timeout: 180_000,
  fullyParallel: true,
  workers: process.env.CI ? 3 : 2,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: './e2e/.results/results.json' }]],
  expect: {
    toHaveScreenshot: {
      // a tiny allowance for anti-aliasing; a moved button or a different picture is far more than this
      maxDiffPixelRatio: 0.004,
      threshold: 0.2,
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    },
  },
  use: {
    baseURL: base,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    trace: 'off',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: process.env.E2E_BASE
    ? undefined
    : { command: `pnpm exec next start -p ${port}`, url: base, reuseExistingServer: true, timeout: 120_000, env: { NEXT_PUBLIC_API_URL: '' } },
});
