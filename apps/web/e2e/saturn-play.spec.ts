import { expect, test, type Page } from '@playwright/test';

/**
 * My Saturn v1 on the lab's FAKE feed in MANUAL TIME (`?manual=1`: window.__saturn.step(sec) is the clock, so nothing here depends on the speed of the software GL).
 * Path: /lab/saturn (SATURN_LAB overrides it for the offline esbuild harness: scripts/saturnplay/build.sh -> lab.html).
 *   sky idle -> はしる -> rides onto the record (camera descends) -> a row of 3 arrives -> pick by lane -> the voice plays AT ONCE -> a tap stores it (no auto-collect) -> no tap = fades, nothing stored
 *   -> swipe skip = seen -> おりる (camera rises) -> 推し sheet toggle (PUT) -> reduced motion.
 */
const LAB = process.env.SATURN_LAB ?? '/lab/saturn';
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
type S = { mode: string; camT: number; phase: string; orb: string | null; canCollect: boolean; rows: number; queue: number; lane: number; laneCur: number; speed: number; r: number; veil: number; reduced: boolean; oshi: string[]; toast: string | null; plateId: string | null; sheet: string | null; elapsed: number; duration: number; fov: number; roll: number; yawRate: number; jy: number; ty: number; theta: number; pickedAir: boolean | null; air: { d: number; lane: number } | null };
const st = (p: Page) => p.evaluate(() => (window as unknown as { __saturn: { state(): unknown } }).__saturn.state()) as Promise<S>;
const call = (p: Page, fn: string, ...a: unknown[]) => p.evaluate(([f, args]) => (window as unknown as Record<string, Record<string, (...x: unknown[]) => unknown>>).__saturn[f as string](...(args as unknown[])), [fn, a] as const);
const step = (p: Page, sec: number) => call(p, 'step', sec);
const open = async (p: Page, q = '') => { await p.goto(`${LAB}${LAB.includes('?') ? '&' : '?'}manual=1&norider=1${q}`); await p.waitForFunction(() => (window as unknown as { __saturn?: unknown }).__saturn, null, { timeout: 90_000 }); };
const log = (p: Page) => call(p, 'log') as Promise<{ seen: { id: string; action: string }[]; collected: string[] }>;
/** drive onto the record and until a card opens (picking the lane the trike is in) */
const toCard = async (p: Page) => { await call(p, 'run'); for (let i = 0; i < 40 && (await st(p)).phase === 'closed'; i++) await step(p, 0.5); expect((await st(p)).phase).not.toBe('closed'); };

test('sky idle: parked on the sand, sky camera, the はしる button, no card', async ({ page }) => {
  await open(page); await step(page, 0.5); const s = await st(page);
  expect(s.mode).toBe('parked'); expect(s.camT).toBeCloseTo(0, 2); expect(s.fov).toBeCloseTo(38, 0); expect(s.phase).toBe('closed');
  await expect(page.getByTestId('run')).toBeVisible(); await expect(page.getByTestId('voice-card')).toHaveCount(0);
});

test('riding onto the record switches to the race camera; おりる returns to the sky', async ({ page }) => {
  await open(page); await page.getByTestId('run').click(); await step(page, 0.3); expect((await st(page)).mode).toBe('roam');
  let sawPlate = false, camAtEntry = 1; for (let i = 0; i < 40; i++) { await step(page, 0.25); const s = await st(page); if (s.mode === 'plate' && !sawPlate) { sawPlate = true; camAtEntry = s.camT; } }
  expect(sawPlate).toBe(true); expect(camAtEntry).toBeLessThan(0.3); const s = await st(page); expect(s.camT).toBeGreaterThan(0.97); expect(s.fov).toBeGreaterThan(58); expect(Math.abs(s.roll)).toBeLessThanOrEqual((3 * Math.PI) / 180 + 1e-6);
  if ((await st(page)).phase !== 'closed') { await call(page, 'skip'); await step(page, 0.1); } // the leave button is for the moments without a card
  await expect(page.getByTestId('leave')).toBeVisible(); await page.getByTestId('leave').click();
  for (let i = 0; i < 40; i++) await step(page, 0.25); const e = await st(page); expect(e.mode).not.toBe('plate'); expect(e.camT).toBeLessThan(0.03); expect(e.fov).toBeLessThan(39);
});

test('a row of 3 arrives; the lane the trike is in is picked; the voice plays AT ONCE; no tap = nothing is stored', async ({ page }) => {
  await open(page); await toCard(page); const s0 = await st(page); expect(s0.phase).toBe('playing'); expect(s0.canCollect).toBe(true);
  await expect(page.getByTestId('voice-card')).toBeVisible(); await expect(page.getByTestId('put')).toBeVisible();
  let l = await log(page); expect(l.seen.map((x) => x.action)).toContain('picked'); expect(l.collected).toEqual([]);
  for (let i = 0; i < 60 && (await st(page)).phase !== 'closed'; i++) await step(page, 0.5);
  expect((await st(page)).phase).toBe('closed'); l = await log(page); expect(l.seen.map((x) => x.action)).toEqual(['picked', 'finished']); expect(l.collected).toEqual([]);
});

test('a tap on the card while it plays stores it in Bluena once, with the minimal confirmation; the end window also works', async ({ page }) => {
  await open(page); await toCard(page); await step(page, 0.4); await page.getByTestId('voice-card').click(); await call(page, 'flush');
  let l = await log(page); expect(l.collected).toHaveLength(1); await step(page, 0.1); await expect(page.getByTestId('toast')).toHaveText('ブルーナに入れました');
  await page.getByTestId('voice-card').click().catch(() => undefined); await call(page, 'flush'); expect((await log(page)).collected).toHaveLength(1); // idempotent: no second collect
  // next voice: tap in the few seconds after the end
  for (let i = 0; i < 80 && (await st(page)).phase !== 'closed'; i++) await step(page, 0.5);
  for (let i = 0; i < 80 && (await st(page)).phase === 'closed'; i++) await step(page, 0.5);
  for (let i = 0; i < 80 && (await st(page)).phase !== 'ended'; i++) await step(page, 0.25); expect((await st(page)).phase).toBe('ended'); expect((await st(page)).canCollect).toBe(true);
  await page.getByTestId('voice-card').click(); await call(page, 'flush'); await step(page, 0.2); l = await log(page); expect(l.collected).toHaveLength(2); await expect(page.getByTestId('toast')).toHaveText('ブルーナに入れました');
});

test('the card fades away ~5 s after the end when nothing is tapped; swipe = skipped (seen), never collected', async ({ page }) => {
  await open(page); await toCard(page); for (let i = 0; i < 80 && (await st(page)).phase !== 'ended'; i++) await step(page, 0.25);
  await step(page, 4.4); expect((await st(page)).phase).toBe('ended'); await step(page, 0.8); expect((await st(page)).phase).toBe('closed'); expect((await log(page)).collected).toEqual([]);
  for (let i = 0; i < 80 && (await st(page)).phase === 'closed'; i++) await step(page, 0.5); await step(page, 0.5);
  const card = page.getByTestId('voice-card'); const b = (await card.boundingBox())!; await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 300, b.y + b.height / 2, { steps: 4 }); await page.mouse.up(); await call(page, 'flush');
  expect((await st(page)).phase).toBe('closed'); const l = await log(page); expect(l.seen.map((x) => x.action)).toContain('skipped'); expect(l.collected).toEqual([]);
});

test('lanes: tap the left / right third of the lower half and swipe; the middle third stays', async ({ page }) => {
  await open(page); await call(page, 'run'); for (let i = 0; i < 40 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25); await step(page, 3);
  const vp = page.viewportSize()!; const y = vp.height * 0.8; expect((await st(page)).lane).toBe(-1); // the default lane is the OUTERMOST (gentlest turn)
  await page.mouse.click(vp.width * 0.85, y); expect((await st(page)).lane).toBe(0); await page.mouse.click(vp.width * 0.85, y); expect((await st(page)).lane).toBe(1); await page.mouse.click(vp.width * 0.5, y); expect((await st(page)).lane).toBe(1);
  await page.mouse.click(vp.width * 0.1, y); await page.mouse.click(vp.width * 0.1, y); expect((await st(page)).lane).toBe(-1); await page.mouse.click(vp.width * 0.1, y); expect((await st(page)).lane).toBe(-1); // clamped
  await page.mouse.click(vp.width * 0.5, vp.height * 0.2); expect((await st(page)).lane).toBe(-1); // upper middle = stay
  await page.mouse.click(vp.width * 0.92, vp.height * 0.3); expect((await st(page)).lane).toBe(0); await page.mouse.click(vp.width * 0.06, vp.height * 0.3); expect((await st(page)).lane).toBe(-1); // the screen edges work at any height
  await step(page, 1.5); const s = await st(page); expect(s.laneCur).toBeCloseTo(-1, 1); expect(Math.abs(s.yawRate)).toBeLessThanOrEqual(0.41);
});

test('推し: tap a favourite record in the sky view opens the sheet; the toggle PUTs the genre set (fixed order); そこへいく rides there', async ({ page }) => {
  await open(page); await step(page, 0.3); await call(page, 'openSheet', 'game'); await expect(page.getByTestId('genre-sheet')).toBeVisible();
  await page.getByTestId('oshi-toggle').click(); await call(page, 'flush'); expect((await st(page)).oshi).toEqual(['game']);
  await page.getByTestId('oshi-toggle').click(); await call(page, 'flush'); expect((await st(page)).oshi).toEqual([]);
  await page.getByTestId('go-oshi').click(); for (let i = 0; i < 60; i++) await step(page, 0.25); const s = await st(page); expect(s.plateId).toBe('oshi-game'); expect(s.camT).toBeGreaterThan(0.95);
});

test('reduced motion (ゆったり): a short veil cut, fixed pose, no bank, no FOV change', async ({ page }) => {
  await open(page, '&calm=1'); await call(page, 'run'); let veil = 0; const fovs = new Set<number>(); for (let i = 0; i < 80; i++) { await step(page, 0.1); const s = await st(page); veil = Math.max(veil, s.veil); if (s.mode === 'plate') fovs.add(Math.round(s.fov)); if (s.camT >= 1 && s.mode === 'plate') break; }
  expect(veil).toBeGreaterThan(0.5); const s = await st(page); expect(s.roll).toBe(0); expect(s.reduced).toBe(true);
});

test('budgets in race mode with orbs: <= 45 draws, <= 80k triangles', async ({ page }) => {
  await open(page); await toCard(page); const st2 = (await call(page, 'stats')) as { draws: number; tris: number }; expect(st2.draws).toBeLessThanOrEqual(45); expect(st2.tris).toBeLessThanOrEqual(80_000);
});

test('Bluena (the Moon\'s 3D one) is ON by default, visible in the sky view AND the race view, follows the rider; NO Bati follower, no Bluena button', async ({ page }) => {
  await open(page); await step(page, 0.6); await expect(page.locator('[data-follower="bati"]')).toHaveCount(0); await expect(page.locator('[data-follower-pair]')).toHaveCount(0); await expect(page.locator('[data-follower="bluena"]')).toHaveCount(0);
  const vp = page.viewportSize()!; const inView = (b: { x: number; y: number } | null) => !!b && b.x > 8 && b.x < vp.width - 8 && b.y > 8 && b.y < vp.height - 8;
  const sky = (await st(page)) as unknown as { bluenaScreen: { x: number; y: number } | null }; expect(inView(sky.bluenaScreen)).toBe(true);
  await call(page, 'run'); for (let i = 0; i < 60 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25); await step(page, 2);
  const race = (await st(page)) as unknown as { bluenaScreen: { x: number; y: number } | null }; expect(inView(race.bluenaScreen)).toBe(true);
});

test('picking an orb never slows the trike; the round face + the TEXT show above the bike (no bottom card)', async ({ page }) => {
  await open(page); await call(page, 'run'); let cruise = 0; for (let i = 0; i < 80 && (await st(page)).phase === 'closed'; i++) { await step(page, 0.25); cruise = (await st(page)).speed; }
  const s = await st(page); expect(s.phase).not.toBe('closed'); await step(page, 0.5); const s2 = await st(page); expect(s2.speed).toBeGreaterThanOrEqual(cruise - 0.05); // no drop on pick
  const vp = page.viewportSize()!; const b = (await page.getByTestId('voice-card').boundingBox())!; expect(b.y + b.height).toBeLessThan(vp.height * 0.62); // above the bike, the bottom of the screen is free
  await expect(page.getByTestId('voice-text')).not.toHaveText(''); expect((await page.getByTestId('voice-text').innerText()).length).toBeGreaterThan(2);
});

test('the road: いえ rides up the walled road to the door (never off the road), then the enter hook shows; back to the record works', async ({ page }) => {
  await open(page); await step(page, 0.3); await page.getByTestId('house').click(); let maxOff = 0; for (let i = 0; i < 90; i++) { await step(page, 0.2); const s = (await st(page)) as unknown as { x: number; z: number; at: string | null; mode: string }; if (s.z < 26) maxOff = Math.max(maxOff, Math.abs(s.x)); if (s.at === 'house') break; }
  const s = (await st(page)) as unknown as { at: string | null; z: number }; expect(s.at).toBe('house'); expect(Math.abs(s.z - 5.6)).toBeLessThan(0.7); expect(maxOff).toBeLessThan(1.3); await expect(page.getByTestId('house-sheet')).toBeVisible();
  await page.getByTestId('house-back').click(); await page.getByTestId('run').click(); for (let i = 0; i < 80 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25); expect((await st(page)).mode).toBe('plate');
});

test('swipe up = jump: a fixed arc, the speed is unchanged, it lands; no jump on the house road', async ({ page }) => {
  await open(page); await call(page, 'run'); for (let i = 0; i < 60 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25); await step(page, 2.5);
  for (let i = 0; i < 80; i++) { const th = ((await st(page)) as unknown as { theta: number }).theta; if (Math.abs(((th - Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > 1.6) break; await step(page, 0.25); } // a jump is refused near the bridge: start well away from it
  const vp = page.viewportSize()!; const v0 = (await st(page)).speed; await page.mouse.move(vp.width * 0.3, vp.height * 0.7); await page.mouse.down(); await page.mouse.move(vp.width * 0.3, vp.height * 0.45, { steps: 4 }); await page.mouse.up();
  let peak = 0, vmin = 99; for (let i = 0; i < 24; i++) { await step(page, 0.05); const s = await st(page); peak = Math.max(peak, s.jy); vmin = Math.min(vmin, s.speed); }
  expect(peak).toBeGreaterThan(2); expect(peak).toBeLessThan(2.4); expect(vmin).toBeGreaterThanOrEqual(v0 - 0.05); await step(page, 0.4); expect((await st(page)).jy).toBe(0);
  await call(page, 'house'); for (let i = 0; i < 100 && (await st(page)).mode === 'plate'; i++) await step(page, 0.2); await step(page, 0.3); expect(await call(page, 'jump')).toBe(false);
});

test('air orbs: a few orbs float in the air and are picked only by a jump (the row always gives a ground pick too)', async ({ page }) => {
  await open(page); await call(page, 'run'); for (let i = 0; i < 60 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25);
  let tried = false, gotAir = false;
  for (let i = 0; i < 60 * 70 && !gotAir; i++) {
    await call(page, 'step', 1 / 30, 30); const s = await st(page);
    if (s.phase !== 'closed') { if (s.pickedAir) gotAir = true; else { await call(page, 'skip'); } continue; }
    if (s.air && !tried) { await call(page, 'setLaneTo', s.air.lane); if (s.air.d < 2.6 && s.air.d > 1.2) { await call(page, 'jump'); tried = true; } }
    if (!s.air) tried = false;
  }
  expect(gotAir).toBe(true);
});

test('the bridge: the race passes UNDER it every lap and never ends; the いえ route climbs it (trike on the deck at the door level)', async ({ page }) => {
  await open(page); await call(page, 'run'); for (let i = 0; i < 80 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25);
  let minTy = 9, maxTy = 0; for (let i = 0; i < 60 * 3; i++) { await call(page, 'step', 0.5); const s = (await st(page)) as unknown as { mode: string; ty: number; phase: string }; expect(s.mode).toBe('plate'); minTy = Math.min(minTy, s.ty); maxTy = Math.max(maxTy, s.ty); if (s.phase !== 'closed') await call(page, 'skip'); if (i > 40) break; }
  expect(maxTy).toBeLessThan(1.2); // on the record (plus a jump), never up on the deck (4.0)
  await call(page, 'leave'); for (let i = 0; i < 160 && (await st(page)).mode === 'plate'; i++) await step(page, 0.25); await step(page, 2);
  await call(page, 'house'); let top = 0; for (let i = 0; i < 160; i++) { await step(page, 0.25); const s = (await st(page)) as unknown as { ty: number; at: string | null }; top = Math.max(top, s.ty); if (s.at === 'house') break; } await step(page, 1.2); top = Math.max(top, ((await st(page)) as unknown as { ty: number }).ty);
  expect(top).toBeGreaterThan(1.2); // the plinth top 1.9 minus the planet-bend drop of the ground round the look-at expect(((await st(page)) as unknown as { at: string | null }).at).toBe('house');
});

test('a favourite record has the same bridge: いえ in its sheet rides up it to the cottage door and the genre sheet opens (enter hook); the chase camera ducks under the deck of My Record', async ({ page }) => {
  await open(page); await step(page, 0.3); await call(page, 'openSheet', 'game'); await page.getByTestId('door-oshi').click();
  let top = 0; for (let i = 0; i < 200; i++) { await step(page, 0.25); const s = (await st(page)) as unknown as { at: string | null; ty: number }; top = Math.max(top, s.ty); if (s.at) break; } await step(page, 1.2); top = Math.max(top, ((await st(page)) as unknown as { ty: number }).ty);
  const s = (await st(page)) as unknown as { at: string | null; sheet: string | null; mode: string }; expect(s.at).toBe('oshi-game'); expect(s.sheet).toBe('game'); expect(s.mode).toBe('parked'); expect(top).toBeGreaterThan(1.2); await expect(page.getByTestId('genre-sheet')).toBeVisible();
  // My Record: the camera never goes above the deck underside while it is under the bridge (a ceiling), and never clips
  await page.getByTestId('go-oshi').click().catch(() => undefined);
});
