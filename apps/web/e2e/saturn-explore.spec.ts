import { expect, test, type Page } from '@playwright/test';

/**
 * Saturn EXPLORE on the lab's FAKE feed in MANUAL TIME (`?explore=1&flow=1&manual=1`: window.__saturn.step(sec) is the clock of whichever scene is mounted, so nothing depends on the speed of the software GL).
 * Path: /lab/saturn (SATURN_LAB overrides it for the offline esbuild harness: scripts/saturnplay/build.sh -> lab.html).
 *   My Saturn (cliff + 3 ramps + とびたつ) -> take-off with wings -> the sky (7 genre chips, no ぐち, sleeping genres grey) -> a chip flies to a course -> おりる -> the course race
 *   -> ひろば: the trike parks at the ring, tap the hall = orbs round it -> レースへ -> そらへ lifts off -> the sky again -> ホーム -> the landing on a ramp -> My Saturn.
 */
const LAB = process.env.SATURN_LAB ?? '/lab/saturn';
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
type Api = Record<string, (...a: unknown[]) => unknown>;
const call = (p: Page, fn: string, ...a: unknown[]) => p.evaluate(([f, args]) => { const w = (window as unknown as { __saturn?: Api }).__saturn; return w?.[f as string]?.(...(args as unknown[])); }, [fn, a] as const);
const state = (p: Page) => p.evaluate(() => (window as unknown as { __saturn?: { state(): Record<string, unknown> } }).__saturn?.state() ?? null);
const open = async (p: Page, q = '') => { await p.goto(`${LAB}${LAB.includes('?') ? '&' : '?'}explore=1&manual=1&norider=1${q}`); await p.waitForFunction(() => (window as unknown as { __saturn?: unknown }).__saturn, null, { timeout: 90000 }); };
/** advance the mounted scene until `ok(state)`; scenes swap, so a missing api is skipped */
const until = async (p: Page, ok: (s: Record<string, unknown>) => boolean, max = 60, dt = 0.5) => { for (let t = 0; t < max; t += dt) { const s = await state(p); if (s && ok(s)) return s; await call(p, 'step', dt); } throw new Error('timeout'); };
const modeTrace = (p: Page) => p.evaluate(() => ((window as unknown as { __exploreMode?: () => { trace: string[] } }).__exploreMode?.() ?? { trace: [] }).trace);

test('My Saturn with the explore flag: the cliff / ramps exist, とびたつ drives to a ramp and takes off with wings', async ({ page }) => {
  await open(page, '&flow=1'); await call(page, 'step', 0.5); const e0 = (await call(page, 'explore')) as { ramps: string[]; phase: string }; expect(e0.ramps.sort()).toEqual(['centre', 'left', 'right']); expect(e0.phase).toBe('idle');
  await expect(page.getByTestId('takeoff')).toBeVisible(); await page.getByTestId('takeoff').click(); await call(page, 'step', 0.2); expect(((await call(page, 'explore')) as { phase: string }).phase).toBe('toRamp');
  let winged = false; for (let i = 0; i < 80 && !winged; i++) { await call(page, 'step', 0.5); const e = (await call(page, 'explore')) as { phase: string; u: number } | undefined; if (e && e.phase === 'takeoff' && e.u > 0.9) winged = true; if (!e) break; }
  expect(winged).toBe(true);
});

test('the sky: 7 chips (no ぐち), sleeping genres are muted, a chip flies to the nearest course of that genre, おりる appears there', async ({ page }) => {
  await open(page, '&sky=1'); await call(page, 'step', 1);
  for (const g of ['food', 'pet', 'retire', 'fan', 'game', 'murmur', 'voiceplay']) await expect(page.getByTestId(`chip-${g}`)).toBeVisible(); await expect(page.getByTestId('chip-vent')).toHaveCount(0);
  const s0 = (await state(page))!; expect(s0.kind).toBe('sky'); expect((s0.live as string[]).length).toBeGreaterThan(2); expect((s0.live as string[]).length).toBeLessThanOrEqual(9); expect((s0.awake as Record<string, boolean>).retire).toBe(false);
  await call(page, 'chip', 'game'); const s1 = await until(page, (s) => s.arrived === true, 40); expect(String(s1.near)).toContain('game'); await expect(page.getByTestId('sky-down')).toBeVisible();
});

test('a sleeping course cannot be entered: it says ねむってる and has no おりる', async ({ page }) => {
  await open(page, '&sky=1'); await call(page, 'step', 1); await call(page, 'chip', 'retire'); await until(page, (s) => s.arrived === true, 40);
  expect((await state(page))!.nearSleeping).toBe(true); await expect(page.getByTestId('sky-sleeping')).toBeVisible(); await expect(page.getByTestId('sky-down')).toHaveCount(0);
});

test('the whole loop: sky -> descend -> course -> plaza (hall orbs) -> race -> lift off -> sky -> home -> landing -> My Saturn', async ({ page }) => {
  await open(page, '&flow=1&start=sky'); await until(page, (s) => s.kind === 'sky', 10);
  await call(page, 'chip', 'fan'); await until(page, (s) => s.arrived === true, 40); await call(page, 'descend'); await until(page, (s) => s.kind === 'course', 20);
  // the plaza: the trike goes in at the access and parks facing the hall; tapping the hall puts up to 5 voices round it as orbs
  await call(page, 'plaza'); const parked = await until(page, (s) => s.plazaMode === 'parked', 90); expect(parked.hallStage).toBe(8); await call(page, 'tapHall'); await call(page, 'step', 1); expect(((await state(page))!.plazaOrbs as number)).toBeGreaterThan(0);
  await call(page, 'race'); await until(page, (s) => s.plazaMode === 'race', 30); expect(((await state(page))!.speed as number)).toBeGreaterThan(0);
  await call(page, 'lift'); await until(page, (s) => s.kind === 'sky', 12); await call(page, 'home'); await until(page, (s) => s.kind === undefined && typeof s.mode === 'string', 30);
  const e = await until(page, () => true, 1); expect(e).toBeTruthy(); await call(page, 'step', 4); expect(await modeTrace(page)).toEqual(expect.arrayContaining(['SKY', 'COURSE', 'LAND_HOME']));
});

test('a friend visit takes off at once and lands on that friend\'s course (no sky stop)', async ({ page }) => {
  await open(page, '&flow=1&visit=1'); await until(page, (s) => s.kind === 'course', 90); expect(String((await state(page))!.course)).toContain('host:'); expect(await modeTrace(page)).not.toContain('SKY');
});
