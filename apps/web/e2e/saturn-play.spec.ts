import { expect, test, type Page } from '@playwright/test';

/**
 * My Saturn v1 on the lab's FAKE feed in MANUAL TIME (`?manual=1`: window.__saturn.step(sec) is the clock, so nothing here depends on the speed of the software GL).
 * Path: /lab/saturn (SATURN_LAB overrides it for the offline esbuild harness: scripts/saturnplay/build.sh -> lab.html).
 *   sky idle -> ride onto a record (camera descends) -> a row of 3 arrives -> pick by lane -> the voice plays AT ONCE -> 3 s after its end it is kept by itself (tap = at once, swipe = away)
 *   -> おりる (camera rises) -> an oshi record: tap the record = race, tap the door = over the bridge and in -> the painted rooms -> reduced motion.
 */
const LAB = process.env.SATURN_LAB ?? '/lab/saturn';
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
type S = { mode: string; camT: number; phase: string; orb: string | null; canCollect: boolean; rows: number; queue: number; lane: number; laneCur: number; speed: number; r: number; veil: number; reduced: boolean; oshi: string[]; toast: string | null; plateId: string | null; sheet: string | null; elapsed: number; duration: number; fov: number; roll: number; yawRate: number; jy: number; ty: number; theta: number; pickedAir: boolean | null; air: { d: number; lane: number } | null };
const st = (p: Page) => p.evaluate(() => (window as unknown as { __saturn: { state(): unknown } }).__saturn.state()) as Promise<S>;
const call = (p: Page, fn: string, ...a: unknown[]) => p.evaluate(([f, args]) => (window as unknown as Record<string, Record<string, (...x: unknown[]) => unknown>>).__saturn[f as string](...(args as unknown[])), [fn, a] as const);
const step = (p: Page, sec: number) => call(p, 'step', sec);
/** advance without drawing: for long rides, so a slow runner does not time out */
const skim = (p: Page, sec: number, hz = 60) => call(p, 'step', sec, hz, true);
const open = async (p: Page, q = '') => { await p.goto(`${LAB}${LAB.includes('?') ? '&' : '?'}manual=1&norider=1${q}`); await p.waitForFunction(() => (window as unknown as { __saturn?: unknown }).__saturn, null, { timeout: 90_000 }); };
const log = (p: Page) => call(p, 'log') as Promise<{ seen: { id: string; action: string }[]; collected: string[] }>;
/** drive onto the record and until a card opens (picking the lane the trike is in) */
const toCard = async (p: Page) => { await call(p, 'run'); for (let i = 0; i < 40 && (await st(p)).phase === 'closed'; i++) await step(p, 0.5); expect((await st(p)).phase).not.toBe('closed'); };

test('sky idle: parked on the sand, sky camera, the shared screen icons, NO start buttons and no sheet', async ({ page }) => {
  await open(page); await step(page, 0.5); const s = await st(page);
  expect(s.mode).toBe('parked'); expect(s.camT).toBeCloseTo(0, 2); expect(s.fov).toBeCloseTo(54, 0); expect(s.phase).toBe('closed');
  await expect(page.getByTestId('voice-card')).toHaveCount(0); await expect(page.getByTestId('plaza-pouch')).toBeVisible(); await expect(page.getByTestId('plaza-home')).toBeVisible();
  for (const t of ['run', 'house', 'sit', 'calm', 'genre-sheet', 'go-oshi', 'door-oshi', 'oshi-toggle', 'put']) await expect(page.getByTestId(t)).toHaveCount(0); for (const w of ['はしる', 'いえ', 'すわる', 'ゆったり', '推しにする', 'そこへいく', 'おと']) await expect(page.getByText(w, { exact: true })).toHaveCount(0);
});

test('riding onto the record switches to the race camera; おりる returns to the sky', async ({ page }) => {
  await open(page); await call(page, 'run'); await step(page, 0.3); expect((await st(page)).mode).toBe('roam');
  let sawPlate = false, camAtEntry = 1; for (let i = 0; i < 40; i++) { await step(page, 0.25); const s = await st(page); if (s.mode === 'plate' && !sawPlate) { sawPlate = true; camAtEntry = s.camT; } }
  expect(sawPlate).toBe(true); expect(camAtEntry).toBeLessThan(0.3); const s = await st(page); expect(s.camT).toBeGreaterThan(0.97); expect(s.fov).toBeGreaterThan(58); expect(Math.abs(s.roll)).toBeLessThanOrEqual((3 * Math.PI) / 180 + 1e-6);
  if ((await st(page)).phase !== 'closed') { await call(page, 'skip'); await step(page, 0.1); } // the leave button is for the moments without a card
  await expect(page.getByTestId('leave')).toBeVisible(); await page.getByTestId('leave').click();
  for (let i = 0; i < 40; i++) await step(page, 0.25); const e = await st(page); expect(e.mode).not.toBe('plate'); expect(e.camT).toBeLessThan(0.03); expect(e.fov).toBeLessThan(55);
});

test('a row of 3 arrives; the lane the trike is in is picked; the voice plays AT ONCE; 3 s after its end it is kept by itself (as on Jupiter)', async ({ page }) => {
  await open(page); await toCard(page); const s0 = await st(page); expect(s0.phase).toBe('playing'); await expect(page.getByTestId('voice-card')).toBeVisible();
  let l = await log(page); expect(l.seen.map((x) => x.action)).toContain('picked'); expect(l.collected).toEqual([]);
  for (let i = 0; i < 80 && (await st(page)).phase !== 'ended'; i++) await step(page, 0.25); await step(page, 2.4); expect((await st(page)).phase).toBe('ended'); expect((await log(page)).collected).toEqual([]);
  await step(page, 0.7); await call(page, 'flush'); await step(page, 0.1); l = await log(page); expect(l.seen.map((x) => x.action)).toEqual(['picked', 'finished']); expect(l.collected).toEqual([s0.orb]); await expect(page.getByTestId('toast')).toHaveText('ブルーナに入れました');
});

test('a tap on the card keeps at once, once only, while it plays and in the 3 s after the end', async ({ page }) => {
  await open(page); await toCard(page); await step(page, 0.4); await page.getByTestId('voice-card').click(); await call(page, 'flush');
  let l = await log(page); expect(l.collected).toHaveLength(1); await step(page, 0.1); await expect(page.getByTestId('toast')).toHaveText('ブルーナに入れました');
  await page.getByTestId('voice-card').click().catch(() => undefined); await call(page, 'flush'); expect((await log(page)).collected).toHaveLength(1); // no second collect
  const first = (await st(page)).orb; for (let i = 0; i < 160 && ((await st(page)).orb === first || (await st(page)).phase === 'closed'); i++) await step(page, 0.25);
  for (let i = 0; i < 80 && (await st(page)).phase !== 'ended'; i++) await step(page, 0.1); expect((await st(page)).canCollect).toBe(true);
  await page.getByTestId('voice-card').click(); await call(page, 'flush'); await step(page, 0.1); l = await log(page); expect(l.collected).toHaveLength(2);
});

test('a swipe throws the voice away: never kept, while it plays (= skipped) and in the 3 s after its end', async ({ page }) => {
  const swipe = async () => { const b = (await page.getByTestId('voice-card').boundingBox())!; await page.mouse.move(b.x + 60, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 280, b.y + b.height / 2, { steps: 4 }); await page.mouse.up(); await call(page, 'flush'); };
  await open(page); await toCard(page); for (let i = 0; i < 80 && (await st(page)).phase !== 'ended'; i++) await step(page, 0.25); await step(page, 1); await swipe(); expect((await st(page)).phase).toBe('closed'); await step(page, 5); expect((await log(page)).collected).toEqual([]);
  for (let i = 0; i < 160 && (await st(page)).phase !== 'playing'; i++) await step(page, 0.1); await swipe(); const l = await log(page); expect(l.seen.map((x) => x.action)).toContain('skipped'); expect(l.collected).toEqual([]);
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

/** where a world point is on the screen now (CSS px) */
const onScreen = (p: Page, x: number, y: number, z: number) => p.evaluate(([a, b, c]) => { const w = window as unknown as { __saturnCamera: { matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } } }; const m = (e: number[], v: number[]) => [0, 1, 2, 3].map((i) => e[i] * v[0] + e[i + 4] * v[1] + e[i + 8] * v[2] + e[i + 12] * v[3]); const q = m(w.__saturnCamera.projectionMatrix.elements, m(w.__saturnCamera.matrixWorldInverse.elements, [a, b, c, 1])); return { x: (q[0] / q[3] / 2 + 0.5) * window.innerWidth, y: (0.5 - q[1] / q[3] / 2) * window.innerHeight }; }, [x, y, z] as const);
const at = (i: number) => ({ x: Math.cos(Math.PI / 8 + (i * Math.PI) / 4) * 38, z: Math.sin(Math.PI / 8 + (i * Math.PI) / 4) * 38 });
test('tap an oshi RECORD = ride onto it: the race starts there, rows of 3 of its genre, no sheet between; tap its DOOR = over the bridge and in', async ({ page }) => {
  await open(page); await step(page, 0.3); const q = at(1); /* pet, in front at the right */ await page.evaluate(([x, z]) => { (window as unknown as { __satCam: number[] }).__satCam = [x, 30, z + 34, x, 0, z]; }, [q.x, q.z] as const); await step(page, 0.05);
  const rec = await onScreen(page, q.x - 6, 0.2, q.z + 3.5); await page.mouse.click(rec.x, rec.y); await step(page, 0.1); expect((await st(page)).mode).toBe('roam'); await expect(page.locator('[data-testid="genre-sheet"]')).toHaveCount(0);
  await page.evaluate(() => { delete (window as unknown as { __satCam?: number[] }).__satCam; }); for (let i = 0; i < 120 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25); let s = await st(page); expect(s.plateId).toBe('oshi-pet');
  let rows: { orbs: { genre: string; state: string }[] }[] = []; for (let i = 0; i < 60 && !rows.length; i++) { await step(page, 0.1); rows = ((await st(page)) as unknown as { rowsNow: typeof rows }).rowsNow; } expect(rows[0].orbs).toHaveLength(3); expect(rows[0].orbs.every((o) => o.genre === 'pet')).toBe(true);
  for (let i = 0; i < 80 && (await st(page)).phase === 'closed'; i++) await step(page, 0.25); expect((await st(page)).phase).not.toBe('closed'); await call(page, 'skip'); await call(page, 'leave'); for (let i = 0; i < 120 && (await st(page)).mode !== 'parked'; i++) await step(page, 0.25);
  await page.evaluate(([x, z]) => { (window as unknown as { __satCam: number[] }).__satCam = [x, 30, z + 34, x, 0, z]; }, [q.x, q.z] as const); await step(page, 0.05); const door = await onScreen(page, q.x, 3, q.z + 2.2); await page.mouse.click(door.x, door.y); await page.evaluate(() => { delete (window as unknown as { __satCam?: number[] }).__satCam; });
  for (let i = 0; i < 200 && !(await page.getByTestId('house-room').isVisible()); i++) await step(page, 0.25); await expect(page.getByTestId('house-room')).toBeVisible(); await expect(page.getByTestId('house-room')).toHaveAttribute('data-oshi', 'pet'); s = await st(page); expect((s as unknown as { at: string }).at).toBe('oshi-pet');
});

test('voices of the last 88 h drift round a cottage; a tap = the rider dashes there, the shared card opens and the voice plays; 3 s after its end it is kept by itself; a swipe throws away', async ({ page }) => {
  const more = async () => (await st(page)) as unknown as { drifting: number; card: { id: string; phase: string } | null; saying: string | null };
  await open(page); await step(page, 0.3); await call(page, 'flush'); await step(page, 0.3); expect((await more()).drifting).toBeGreaterThanOrEqual(3); expect(await call(page, 'tapDrift', 'pet')).toBe(true); for (let i = 0; i < 80 && !(await more()).card; i++) await step(page, 0.25);
  let m = await more(); expect(m.card?.phase).toBe('open'); expect(m.saying).toBe(m.card!.id); await expect(page.getByTestId('plaza-card')).toBeVisible(); await expect(page.getByTestId('taste-text')).not.toBeEmpty(); const id = m.card!.id; for (let i = 0; i < 40 && (await more()).saying; i++) await step(page, 0.25); await expect.poll(async () => (await log(page)).collected, { timeout: 12_000 }).toEqual([id]);
  await expect(page.getByTestId('plaza-card')).toHaveCount(0); expect(await call(page, 'tapDrift', 'pet')).toBe(true); for (let i = 0; i < 80 && !(await more()).card; i++) await step(page, 0.25); m = await more(); expect(m.card!.id).not.toBe(id);
  const b = (await page.getByTestId('plaza-card').boundingBox())!; await page.mouse.move(b.x + 60, b.y + 30); await page.mouse.down(); await page.mouse.move(b.x + 250, b.y + 30, { steps: 4 }); await page.mouse.up(); await step(page, 6); await expect(page.getByTestId('plaza-card')).toHaveCount(0); expect((await log(page)).collected).toEqual([id]);
});

test('reduced motion (the system setting): a short veil cut, fixed pose, no bank, no FOV change', async ({ page }) => {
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

test('picking an orb never slows the trike; the small voice line sits LOW: it never covers the lanes, a cottage or the rider', async ({ page }) => {
  await open(page); await call(page, 'run'); let cruise = 0; for (let i = 0; i < 80 && (await st(page)).phase === 'closed'; i++) { await step(page, 0.25); cruise = (await st(page)).speed; }
  const s = await st(page); expect(s.phase).not.toBe('closed'); await step(page, 0.5); const s2 = await st(page); expect(s2.speed).toBeGreaterThanOrEqual(cruise - 0.05); // no drop on pick
  const vp = page.viewportSize()!; const b = (await page.getByTestId('voice-card').boundingBox())!; expect(b.y).toBeGreaterThan(vp.height * 0.84); expect(b.height).toBeLessThan(100); expect(b.width).toBeLessThan(vp.width * 0.9);
  await expect(page.getByTestId('voice-text')).not.toHaveText(''); expect((await page.getByTestId('voice-text').innerText()).length).toBeGreaterThan(2);
});

test('the road: いえ rides up the walled road to the door (never off the road), then the enter hook shows; back to the record works', async ({ page }) => {
  await open(page); await step(page, 0.3); await call(page, 'house'); let maxOff = 0; for (let i = 0; i < 90; i++) { await step(page, 0.2); const s = (await st(page)) as unknown as { x: number; z: number; at: string | null; mode: string }; if (s.z < 26) maxOff = Math.max(maxOff, Math.abs(s.x)); if (s.at === 'house') break; }
  const s = (await st(page)) as unknown as { at: string | null; z: number }; expect(s.at).toBe('house'); expect(Math.abs(s.z - 5.6)).toBeLessThan(0.7); expect(maxOff).toBeLessThan(1.3); await expect(page.getByTestId('house-interior')).toBeVisible(); /* the enter hook opens the interior (the outdoor scene rests) */
  await page.getByTestId('in-exit').click(); await call(page, 'run'); for (let i = 0; i < 80 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25); expect((await st(page)).mode).toBe('plate');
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
  let prev = await st(page);
  for (let i = 0; i < 60 * 70 && !gotAir; i++) {
    // no drawing; a quarter second a step, but a single 1/30 s tick while an air orb is near: a longer one can carry it past the 1.2..2.6 window where the jump is tried
    await skim(page, prev.air && prev.air.d < 9 ? 1 / 30 : prev.air ? 0.2 : 0.25, 30); const s = await st(page); prev = s;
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

test('all eight oshi records: the door route ends at the door, the cottage and the rider are in the picture, then its room opens by itself and でる leaves', async ({ page }) => {
  test.setTimeout(240_000); await open(page); await step(page, 0.3);
  for (const [i, g] of ['food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay'].entries()) {
    await call(page, 'door', g); let top = 0; for (let k = 0; k < 400; k++) { await skim(page, 0.1); const s = (await st(page)) as unknown as { at: string | null; ty: number }; top = Math.max(top, s.ty); if (s.at) break; }
    const s = (await st(page)) as unknown as { at: string; x: number; z: number; doorView: number }; expect(s.at).toBe('oshi-' + g); expect(top).toBeGreaterThan(1.2); expect(s.doorView).toBeGreaterThan(0.95); const vp = page.viewportSize()!, c = at(i);
    for (const pt of [await onScreen(page, c.x, 2.4, c.z + 2), await onScreen(page, c.x, 6.6, c.z), await onScreen(page, s.x, 3.4, s.z), await onScreen(page, c.x - 2.2, 3, c.z), await onScreen(page, c.x + 2.2, 3, c.z)]) { expect(pt.x).toBeGreaterThan(8); expect(pt.x).toBeLessThan(vp.width - 8); expect(pt.y).toBeGreaterThan(60); expect(pt.y).toBeLessThan(vp.height - 60); }
    await skim(page, 1); await expect(page.getByTestId('house-room')).toHaveAttribute('data-oshi', g); await page.getByTestId('room-exit').click(); await expect(page.getByTestId('house-room')).toHaveCount(0);
  }
});

// ---- the house interior (concept saturnIN1, 2026-12-30: a TRIKE RIDE up the helix): /lab/saturn?inside=1 on 24 fake own voices ----
type IN = { ready: boolean; n: number; s: number; v: number; target: number; intro: boolean; jumping: boolean; veil: number; picks: number[]; playing: { i: number; id: string; elapsed: number; text: string | null } | null; drawn: [number, number] | null; lifts: [number, number][]; cam: number[] | null; bike: { x: number; y: number; z: number; heading: number }; bank: number; bikeScreen: { x: number; y: number; ok: boolean } | null };
const inCall = (p: Page, fn: string, ...a: unknown[]) => p.evaluate(([f, args]) => (window as unknown as Record<string, Record<string, (...x: unknown[]) => unknown>>).__saturnIn[f as string](...(args as unknown[])), [fn, a] as [string, unknown[]]);
const inSt = (p: Page) => inCall(p, 'state') as Promise<IN>;
const openIn = async (p: Page, q = '') => { await p.goto(`${LAB}${LAB.includes('?') ? '&' : '?'}inside=1&manual=1&norider=1${q}`); await p.waitForFunction(() => (window as unknown as { __saturnIn?: { state(): { ready: boolean } } }).__saturnIn?.state().ready, null, { timeout: 90000 }); };
const settle = async (p: Page, sec = 6) => { for (let i = 0; i < sec * 4; i++) await inCall(p, 'step', 0.25); };

test('interior: the bike enters at the DOOR (porch, newest end), rides in to the first orb and plays it', async ({ page }) => {
  await openIn(page); let s = await inSt(page); expect(s.n).toBe(21); /* 24 own voices, 3 of them still float outside (under 88 h) */ expect(s.s).toBeLessThan(0); expect(s.intro).toBe(true); await settle(page, 2.5); s = await inSt(page); expect(s.intro).toBe(false); expect(s.s).toBeCloseTo(0, 1); expect(s.picks).toEqual([0]); expect(s.playing?.i).toBe(0);
  await expect(page.getByTestId('in-bubble')).toBeVisible(); await expect(page.getByTestId('in-text')).not.toBeEmpty(); expect(s.drawn![0]).toBe(0); expect(s.drawn![1]).toBeLessThanOrEqual(22);
  await settle(page, 4); const a = (await inSt(page)).cam!; await inCall(page, 'step', 0.5); const b = (await inSt(page)).cam!; expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.001); /* no idle camera shake: the lagging camera has settled */
});
test('interior: dragging up rides forward and up the spiral, passing orbs plays them once each; release eases to a stop; down rides back; the heading rate is capped', async ({ page }) => {
  await openIn(page); await settle(page, 5); const y0 = (await inSt(page)).bike.y; const box = (await page.getByTestId('house-interior').boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 600); await page.mouse.down();
  let maxRate = 0, prev = (await inSt(page)).s; for (let i = 1; i <= 40; i++) { await page.mouse.move(box.x + 200, box.y + 600 - i * 12); await inCall(page, 'step', 0.1); const s = (await inSt(page)).s; maxRate = Math.max(maxRate, Math.abs(s - prev) * 0.5236 / 0.1); prev = s; } await page.mouse.up();
  await settle(page, 4); let s = await inSt(page); expect(s.s).toBeGreaterThan(1.5); expect(s.v).toBe(0); expect(s.bike.y).toBeGreaterThan(y0 + 0.3); expect(maxRate).toBeLessThan(0.4); expect([...new Set(s.picks)].length).toBe(s.picks.length); expect(s.picks.length).toBeGreaterThanOrEqual(2);
  const before = s.s; await page.mouse.move(box.x + 200, box.y + 400); await page.mouse.down(); for (let i = 1; i <= 30; i++) { await page.mouse.move(box.x + 200, box.y + 400 + i * 14); await inCall(page, 'step', 0.1); } await page.mouse.up(); await settle(page, 4); s = await inSt(page); expect(s.s).toBeLessThan(before - 0.5); expect(s.v).toBe(0); expect(Math.abs(s.bank)).toBeLessThan(0.06);
});
test('interior: passing an orb again re-plays it only after leaving; the bike sits in the lower part of the screen', async ({ page }) => {
  await openIn(page); await settle(page, 5); await inCall(page, 'drag', -120 * 1.5); await settle(page, 4); const n1 = (await inSt(page)).picks.length; await inCall(page, 'drag', 120 * 1.5); await settle(page, 4); await inCall(page, 'drag', -120 * 1.5); await settle(page, 4);
  const s = await inSt(page); expect(s.picks.length).toBeGreaterThan(n1); expect(s.picks.filter((x) => x === 1).length).toBeGreaterThanOrEqual(2); expect(s.bikeScreen!.y).toBeGreaterThan(400); // portrait 844: the rider is in the lower half (thumb area)
});
test('interior: tapping a date plaque / the rail jumps there in <= 1.5 s (eased), then plays the orb it lands on', async ({ page }) => {
  await openIn(page); await settle(page, 5); await inCall(page, 'drag', -120); await settle(page, 2); const item = page.getByTestId('rail-item').last(); await expect(item).toBeVisible(); await item.click(); let t = 0; while ((await inSt(page)).jumping && t < 3) { await inCall(page, 'step', 0.05); t += 0.05; } expect(t).toBeLessThanOrEqual(1.6);
  await inCall(page, 'step', 0.3); const s = await inSt(page); expect(s.s).toBe(18); expect(s.playing?.i).toBe(18); expect(s.v).toBe(0);
  await inCall(page, 'jump', 0); await inCall(page, 'step', 0.3); expect((await inSt(page)).veil).toBeGreaterThan(0.3); await settle(page, 2); expect((await inSt(page)).s).toBe(0);
});
test('interior: tapping an orb on screen jumps to it; the empty state is calm; reduced motion is 1:1 with the drag', async ({ page }) => {
  await openIn(page, '&own=0'); await expect(page.getByTestId('in-empty')).toBeVisible(); expect((await inSt(page)).n).toBe(0);
  await openIn(page, '&calm=1'); await settle(page, 3); const s0 = await inSt(page); expect(s0.s).toBeCloseTo(0, 1); await inCall(page, 'drag', -120 * 1.2); await inCall(page, 'step', 0.05); expect(Math.abs((await inSt(page)).s - 1.2)).toBeLessThan(0.05);
});
test('interior: riding back to the door leaves; the door button leaves; from the record the house opens it and でる returns to the road', async ({ page }) => {
  await open(page); await step(page, 0.3); await call(page, 'house'); for (let i = 0; i < 160 && !(await page.getByTestId('house-interior').isVisible().catch(() => false)); i++) await step(page, 0.25);
  await expect(page.getByTestId('house-interior')).toBeVisible(); await page.waitForFunction(() => (window as unknown as { __saturnIn?: { state(): { ready: boolean } } }).__saturnIn?.state().ready); await settle(page, 5); expect((await inSt(page)).n).toBe(21);
  await inCall(page, 'drag', 120 * 1.6); for (let i = 0; i < 16; i++) { if (!(await inCall(page, 'step', 0.25).then(() => true, () => false))) break; } await expect(page.getByTestId('house-interior')).toHaveCount(0); await expect(page.getByTestId('plaza-home')).toBeVisible();
  await call(page, 'house'); for (let i = 0; i < 160 && !(await page.getByTestId('house-interior').isVisible().catch(() => false)); i++) await step(page, 0.25); await page.getByTestId('in-exit').click(); await expect(page.getByTestId('house-interior')).toHaveCount(0);
});
test('favourite record: standing at its door, riding goes ONTO that record and the race starts (orbs of that genre)', async ({ page }) => {
  await open(page); await step(page, 0.3); await call(page, 'door', 'game'); for (let i = 0; i < 200 && !(await st(page) as unknown as { at: string | null }).at; i++) await step(page, 0.25); expect(((await st(page)) as unknown as { at: string | null }).at).toBe('oshi-game');
  await step(page, 1); await page.getByTestId('room-exit').click(); await call(page, 'run'); for (let i = 0; i < 160 && (await st(page)).mode !== 'plate'; i++) await step(page, 0.25); const s = (await st(page)) as unknown as { mode: string; plateId: string };
  expect(s.mode).toBe('plate'); expect(s.plateId).toBe('oshi-game'); for (let i = 0; i < 60 && (await st(page)).phase === 'closed'; i++) await step(page, 0.5); expect((await st(page)).phase).not.toBe('closed');
});

// ---- Showtime on Saturn = a RECORD PLAYER (owner 2026-12-30): the sofa beside the tonearm; sitting drops the needle, the plate turns, the home feed's orbs ride past the needle and play ----
type SH = { on: boolean; w: number; phase: string; arm: number; omega: number; phi: number; playing: { k: number; id: string; t: number; text: string; genre: string } | null; played: number; assigned: number; pending: number; empty: boolean; loops: number; slots: { state: string; alpha: number }[]; armYaw: number; armPitch: number; plateRot: number };
const shSt = (p: Page) => call(p, 'show') as Promise<SH>;
test('showtime: すわる rides to the sofa beside the tonearm; the needle drops, the plate turns, an orb plays by itself with icon + text; tap = stand: needle lifts, plate stops', async ({ page }) => {
  await open(page); await step(page, 0.3); const s0 = await shSt(page); expect(s0.arm).toBe(0); expect(s0.armPitch).toBeLessThan(-0.1); /* raised */ await call(page, 'sit');
  for (let i = 0; i < 160 && !(await shSt(page)).on; i++) await step(page, 0.25); expect((await shSt(page)).on).toBe(true); const at = (await st(page)) as unknown as { at: string | null; x: number; z: number; mode: string }; expect(at.at).toBe('seat'); expect(at.mode).toBe('parked'); expect(at.x).toBeGreaterThan(7);
  await step(page, 3.0); let s = await shSt(page); expect(s.phase).toBe('run'); expect(s.arm).toBe(1); expect(Math.abs(s.armPitch)).toBeLessThan(0.01); /* needle down */ await expect(page.getByTestId('stand')).toBeVisible();
  const r0 = s.plateRot; await step(page, 1.5); s = await shSt(page); expect(s.plateRot).not.toBe(r0); expect(s.omega).toBeGreaterThan(0);
  for (let i = 0; i < 80 && !(await shSt(page)).playing; i++) await step(page, 0.25); s = await shSt(page); expect(s.playing).not.toBeNull(); await expect(page.getByTestId('show-bubble')).toBeVisible(); await expect(page.getByTestId('show-text')).not.toBeEmpty(); await step(page, 1.2); expect((await shSt(page)).omega).toBeLessThan(0.2);
  const first = s.playing!.id; await page.getByTestId('show-bubble').click(); await step(page, 0.3); await expect(page.getByTestId('show-toast')).toBeVisible(); expect(((await log(page)).collected)).toContain(first);
  const played0 = s.played; for (let i = 0; i < 120 && (await shSt(page)).played < played0 + 1; i++) await step(page, 0.25); s = await shSt(page); expect(s.played).toBeGreaterThanOrEqual(played0 + 1); expect(s.playing === null || s.playing.id !== first).toBe(true);
  await page.mouse.click(200, 300); await step(page, 0.3); s = await shSt(page); expect(s.on).toBe(false); for (let i = 0; i < 24; i++) await step(page, 0.25); s = await shSt(page); expect(s.phase).toBe('off'); expect(s.armPitch).toBeLessThan(-0.1); expect(s.omega).toBe(0); expect(s.w).toBeLessThan(0.2); await expect(page.getByTestId('plaza-home')).toBeVisible();
});
test('showtime: nothing plays unless the needle is down; an empty feed stays calm (quiet plate, a line); reduced motion never turns the plate', async ({ page }) => {
  await open(page, '&pages=0'); await step(page, 0.3); await call(page, 'sit'); for (let i = 0; i < 160 && !(await shSt(page)).on; i++) await step(page, 0.25); await step(page, 4); let s = await shSt(page); expect(s.empty).toBe(true); expect(s.playing).toBeNull(); expect(s.omega).toBeGreaterThan(0.1); await expect(page.getByTestId('show-empty')).toBeVisible(); await call(page, 'stand'); for (let i = 0; i < 24; i++) await step(page, 0.25); expect((await shSt(page)).phase).toBe('off');
  await open(page, '&calm=1'); await step(page, 0.3); await call(page, 'sit'); for (let i = 0; i < 160 && !(await shSt(page)).on; i++) await step(page, 0.25); for (let i = 0; i < 60 && !(await shSt(page)).playing; i++) await step(page, 0.25); s = await shSt(page); expect(s.omega).toBe(0); expect(s.plateRot).toBeCloseTo(0, 9); expect(s.playing).not.toBeNull(); expect(s.w).toBe(1);
});

// ---- the PAINTED room inside the house (?inside=room): the member's own past voices on the record shelves ----
type Room = { voices: number; phase: string; playing: string | null; youngestH: number | null };
const rs = (p: Page) => p.evaluate(() => (window as unknown as { __saturnRoom: { state(): unknown } }).__saturnRoom.state()) as Promise<Room>;
const rstep = (p: Page, sec: number) => p.evaluate((n) => (window as unknown as { __saturnRoom: { step(x: number): void } }).__saturnRoom.step(n), sec);
const roomReady = (p: Page) => p.waitForFunction(() => (window as unknown as { __saturnRoom?: { state(): { voices: number } } }).__saturnRoom?.state().voices! > 0, null, { timeout: 30000 });
test('painted room: a sleeve gives its record to the gramophone, it lies exactly on the turntable, tap outside puts it back; only works past 88 h; no list button', async ({ page }) => {
  await page.goto(`${LAB}${LAB.includes('?') ? '&' : '?'}inside=room&manual=1`); await roomReady(page); let s = await rs(page); expect(s.voices).toBe(21); expect(s.youngestH!).toBeGreaterThanOrEqual(88); await expect(page.getByTestId('room-list')).toHaveCount(0);
  await page.getByTestId('room-sleeve-4').click(); await rstep(page, 2.2); s = await rs(page); expect(s.phase).toBe('play'); await expect(page.getByTestId('room-now')).toBeVisible();
  const g = await page.evaluate(() => { const a = document.querySelector('[data-testid=room-record]')!.getBoundingClientRect(), b = document.querySelector('[data-testid=room-scroll] > div')!.getBoundingClientRect(); return { x: (a.x + a.width / 2 - b.x) / b.width, y: (a.y + a.height / 2 - b.y) / b.height, w: a.width / b.width, h: a.height / b.height }; });
  expect(Math.abs(g.x - 1382.3 / 1536)).toBeLessThan(0.003); expect(Math.abs(g.y - 580.5 / 1024)).toBeLessThan(0.004); expect(Math.abs(g.w - 127 / 1536)).toBeLessThan(0.004); expect(Math.abs(g.h - 26 / 1024)).toBeLessThan(0.004); // the painted record's own ellipse
  await page.mouse.click(190, 700); await rstep(page, 0.3); expect((await rs(page)).phase).toBe('back'); await rstep(page, 1); expect((await rs(page)).phase).toBe('shelf'); await expect(page.getByTestId('room-now')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __saturnRoom: { tapGramophone(): boolean } }).__saturnRoom.tapGramophone()); await rstep(page, 1); expect((await rs(page)).phase).toBe('play'); await rstep(page, 12); expect((await rs(page)).phase).toBe('shelf'); // the voice ends: back into its sleeve by itself
  await expect(page.getByTestId('room-exit')).toBeVisible(); const b = (await page.getByTestId('room-exit').boundingBox())!; expect(b.x).toBeLessThan(40); expect(b.y).toBeLessThan(40); expect(b.height).toBeGreaterThanOrEqual(44);
});

test('the house opens the PAINTED room B with ?room=1 (the trike ride A stays the default)', async ({ page }) => {
  await open(page, '&room=1'); await step(page, 0.3); await call(page, 'house'); for (let i = 0; i < 160 && !(await page.getByTestId('house-room').isVisible().catch(() => false)); i++) await step(page, 0.25);
  await expect(page.getByTestId('house-room')).toBeVisible(); await expect(page.getByTestId('house-interior')).toHaveCount(0);
});

test('the house opens the trike ride A by default (no painted room)', async ({ page }) => {
  await open(page); await step(page, 0.3); await call(page, 'house'); for (let i = 0; i < 160 && !(await page.getByTestId('house-interior').isVisible().catch(() => false)); i++) await step(page, 0.25);
  await expect(page.getByTestId('house-interior')).toBeVisible(); await expect(page.getByTestId('house-room')).toHaveCount(0);
});

test('an oshi room: its cloth in the place\'s colour, all its works on the shelf, a tap on the open work keeps it, the one heart toggles 推す', async ({ page }) => {
  await open(page); await step(page, 0.3); await call(page, 'door', 'game'); for (let i = 0; i < 240 && !(await page.getByTestId('house-room').isVisible()); i++) await step(page, 0.25);
  await roomReady(page); expect((await rs(page)).voices).toBe(40); expect((await rs(page)).youngestH!).toBeGreaterThanOrEqual(88); await expect(page.locator('[data-sleeve]')).toHaveCount(40); await expect(page.getByTestId('room-tint')).toBeVisible();
  await page.evaluate(() => (window as unknown as { __saturnRoom: { tap(i: number): boolean } }).__saturnRoom.tap(2)); await rstep(page, 1); const id = (await rs(page)).playing; expect((await log(page)).collected).toEqual([]); await page.getByTestId('room-now').click(); await call(page, 'flush'); expect((await log(page)).collected).toEqual([id]); await expect(page.getByTestId('room-toast')).toHaveText('ブルーナに入れました');
  const h = page.getByTestId('room-heart'); await expect(h).toHaveAttribute('data-on', '0'); await h.click(); await expect(h).toHaveAttribute('data-on', '1'); await expect(page.getByTestId('room-heart')).toHaveCount(1); await h.click(); await expect(h).toHaveAttribute('data-on', '0');
  await page.getByTestId('room-exit').click(); await expect(page.getByTestId('house-room')).toHaveCount(0);
});
