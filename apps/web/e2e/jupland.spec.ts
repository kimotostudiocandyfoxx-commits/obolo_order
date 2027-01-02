import { test, expect, type Page } from '@playwright/test';

/**
 * The Moon -> planet ROCKET journey and the JUPITER LANDING (design/spec/moon-core/MOON-ARRIVAL.md section 10). Manual time (window.__moonManual / __meadowManual, world.step(dt)), so the timings are the designed ones in software GL.
 *   E2E_BASE=http://localhost:3927 PW_CHROMIUM=/opt/google/chrome/chrome pnpm exec playwright test e2e/jupland.spec.ts --workers=1
 */
const exe = process.env.PW_CHROMIUM;
test.use({ launchOptions: { ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);
type MoonW = { step: (d: number) => void; rocket: { stage: () => string; tap: () => string; busy: () => boolean } };
type Land = { phase: string | null; t: number; vanish: number; ready: boolean; rocketVisible: boolean; fig: { shown: boolean; clip: string } | null };
const errs = (page: Page) => { const l: string[] = []; page.on('pageerror', (e) => l.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|GL Driver|script tag|Loading chunk/.test(m.text())) l.push(m.text().slice(0, 200)); }); return l; };

test('the Moon: tap the rocket, board, the card lists Jupiter, Mercury and the Earth, 「のる」 flies; the back button lets the hero out', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage(); const errors = errs(page);
  await page.addInitScript(() => { (window as unknown as { __moonManual: boolean }).__moonManual = true; });
  await page.goto('/lab/moon3d?arrive=0', { timeout: 240_000 });
  await page.waitForFunction(() => !!(window as unknown as { __moon3d?: { world?: { rocket: unknown } } }).__moon3d?.world?.rocket, null, { timeout: 240_000 });
  await page.waitForTimeout(3500);
  const W = <T,>(f: string) => page.evaluate((src) => new Function('w', `return ${src}`)((window as unknown as { __moon3d: { world: MoonW } }).__moon3d.world) as T, f);
  const stepUntil = async (cond: () => Promise<boolean>, limit = 40) => { for (let t = 0; t < limit; t += 0.1) { if (await cond()) return t; await page.evaluate(() => (window as unknown as { __moon3d: { world: MoonW } }).__moon3d.world.step(0.1)); } throw new Error('timeout'); };
  await page.evaluate(() => (window as unknown as { __moon3d: { world: MoonW } }).__moon3d.world.rocket.tap());
  await stepUntil(async () => (await W<string>('w.rocket.stage()')) === 'inside');
  await page.waitForSelector('[data-planet-go]', { timeout: 5000 });
  // the card: the destinations are the released planets and the Earth, nothing else, no emoji
  expect(await page.locator('[data-planet-icon]').evaluateAll((els) => els.map((e) => e.getAttribute('data-planet-icon')))).toEqual(['jupiter', 'mercury', 'earth']);
  expect(await page.locator('[data-planet-go]').innerText()).toBe('のる');
  // the back button lets the hero out (the door opens, the hero walks out, the door shuts)
  await page.click('[data-planet-back]');
  await stepUntil(async () => (await W<string>('w.rocket.stage()')) === 'idle');
  expect(await page.locator('[data-planet-go]').count()).toBe(0);
  // again: board, choose the Earth, fly
  await page.evaluate(() => (window as unknown as { __moon3d: { world: MoonW } }).__moon3d.world.rocket.tap());
  await stepUntil(async () => (await W<string>('w.rocket.stage()')) === 'inside');
  await page.waitForSelector('[data-planet-go]'); await page.click('[data-planet-icon="earth"]'); await page.click('[data-planet-go]'); await page.waitForTimeout(200);
  await stepUntil(async () => (await W<string>('w.rocket.stage()')).startsWith('launch:'));
  await stepUntil(async () => (await W<string>('w.rocket.stage()')).startsWith('launch:dark'), 20);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('Jupiter: the rocket lands in front of My Tree, the animal walks out, the rocket sinks away, the rider takes over', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage(); const errors = errs(page);
  await page.addInitScript(() => { (window as unknown as { __meadowManual: boolean }).__meadowManual = true; });
  // debug=1: a production page has only the tiny lite handle (lib/debugHandle.ts, heap audit 2026-12-18); the tests need __meadow.step and the read-outs
  await page.goto('/lab/planet/jupiter?rocketarrive=1&animal=wolf&colour=mint&look=soft&debug=1', { timeout: 240_000 });
  await page.waitForFunction(() => !!(window as unknown as { __meadow?: { ready: boolean } }).__meadow?.ready, null, { timeout: 240_000 });
  await page.waitForTimeout(2500);
  const L = () => page.evaluate(() => (window as unknown as { __meadow: { landing: () => unknown } }).__meadow.landing()) as Promise<Land>;
  const phases: string[] = []; let walked = false, shownOut = false, tVanish = -1;
  for (let i = 0; i < 20 * 30; i++) {
    await page.evaluate(() => (window as unknown as { __meadow: { step: (d: number) => void } }).__meadow.step(1 / 20));
    const l = await L(); const ph = l.phase ?? 'null';
    if (phases[phases.length - 1] !== ph) phases.push(ph);
    if (ph === 'out' && l.fig?.shown) { shownOut = true; if (l.fig.clip === 'walk') walked = true; }
    if (l.vanish > 0 && tVanish < 0) tVanish = i / 20;
    if (!l.rocketVisible && l.vanish > 0) break;
  }
  expect(phases).toEqual(['descend', 'land', 'out', 'give', 'null']);
  expect(shownOut).toBe(true); expect(walked).toBe(true); expect(tVanish).toBeGreaterThan(5);
  const l = await L(); expect(l.rocketVisible).toBe(false); expect(l.fig?.shown).toBe(false);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('Jupiter without the flag opens as always; ?rocketarrive=0 forbids it', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  await page.goto('/lab/planet/jupiter?rocketarrive=0&debug=1', { timeout: 240_000 });
  await page.waitForFunction(() => !!(window as unknown as { __meadow?: { ready: boolean } }).__meadow?.ready, null, { timeout: 240_000 });
  expect(await page.evaluate(() => (window as unknown as { __meadow: { landing: () => unknown } }).__meadow.landing())).toBeNull();
  await ctx.close();
});

test('Jupiter DEPARTURE: the sky planet opens the card (Moon, Mercury, Earth; never Jupiter), the rocket appears from the floor, the animal boards, the launch flies', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage(); const errors = errs(page);
  await page.addInitScript(() => { (window as unknown as { __meadowManual: boolean }).__meadowManual = true; });
  await page.goto('/lab/planet/jupiter?animal=wolf&colour=mint&debug=1', { timeout: 240_000 });
  await page.waitForFunction(() => !!(window as unknown as { __meadow?: { ready: boolean } }).__meadow?.ready, null, { timeout: 240_000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { (window as unknown as { __meadowNoNav: boolean }).__meadowNoNav = true; }); // the hand-over is not taken: the rocket comes back and sinks away
  const step = (n: number) => page.evaluate((k) => { for (let i = 0; i < k; i++) (window as unknown as { __meadow: { step: (d: number) => void } }).__meadow.step(0.05); }, n);
  await step(40);
  await page.click('[data-sky-planet-token]'); await page.waitForSelector('[data-planet-go]');
  expect(await page.locator('[data-planet-icon]').evaluateAll((els) => els.map((e) => e.getAttribute('data-planet-icon')))).toEqual(['moon', 'mercury', 'earth']);
  await page.click('[data-planet-go]');
  const phases: string[] = []; let walked = false, minScale = 9, maxScale = 0;
  for (let i = 0; i < 20 * 50; i++) {
    await step(1);
    const d = await page.evaluate(() => (window as unknown as { __meadow: { departure: () => { phase: string; stage: string | null; rocketScale: number; fig: { shown: boolean; clip: string } | null } | null } }).__meadow.departure());
    if (!d) continue;
    if (phases[phases.length - 1] !== d.phase) phases.push(d.phase);
    if (d.phase === 'appear') { minScale = Math.min(minScale, d.rocketScale); maxScale = Math.max(maxScale, d.rocketScale); }
    if (d.fig?.shown && d.fig.clip === 'walk') walked = true;
    if (d.phase === 'done') break;
  }
  expect(phases).toEqual(['appear', 'board', 'launch', 'back', 'done']);
  expect(minScale).toBeLessThan(0.4); expect(maxScale).toBeGreaterThan(0.95); expect(walked).toBe(true);
  expect(errors).toEqual([]);
  await ctx.close();
});

// (the real /jupiter route is covered by lib/moon3d/jupiterEntry.test.ts + tsc: compiling that page in `next dev` needs more memory than this machine's cgroup allows, the dev server is OOM-killed at ~5.5 GB; run it with a build when the cutover is tested)
