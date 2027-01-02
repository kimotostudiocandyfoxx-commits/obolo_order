import { expect, test, type Page } from '@playwright/test';

/**
 * THE SHARED PLAZA LAYER (design/spec/moon-core/JUPITER-REFERENCE.md section 3.0), one test per step, on its kit page: the yardstick every planet is checked against.
 * PLAZA_PLANET=venus runs the same in another planet's words and colours. A planet's own test does the same things in its own scene.
 */
const planet = process.env.PLAZA_PLANET ?? 'uranus', KIT = `/lab/plaza-kit?planet=${planet}`;
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
const el = (p: Page, id: string) => p.locator(`[data-testid="${id}"]`), pouch = (p: Page) => el(p, 'plaza-pouch');
const open = async (p: Page, q: string, first: string) => { await p.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort()); await p.goto(KIT + q); await expect(el(p, first)).toBeVisible({ timeout: 90_000 }); };
const drag = async (p: Page, x: number, y: number, dx: number, dy: number) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up(); };

test('step 1: inside = what passed 88 h, order, pin, back to the Moon with undo, the 88, the heart', async ({ page }) => {
  await open(page, '&room=1', 'kit-room'); const room = el(page, 'kit-room'), ids = async () => (await room.getAttribute('data-ids'))!.split(' ');
  expect(await room.getAttribute('data-outside')).toBe('r0 r1 r2'); const start = await ids(); expect(start).toHaveLength(9); expect(start).not.toContain('r0');
  const [a, b, c] = start;
  await el(page, `room-${b}`).click(); await el(page, 'own-earlier').click(); expect((await ids()).slice(0, 2)).toEqual([b, a]);
  await el(page, `room-${c}`).click(); await el(page, 'own-pin').click(); expect((await ids())[0]).toBe(c); await expect(el(page, 'own-pin')).toHaveAttribute('aria-pressed', 'true');
  await el(page, `room-${a}`).click(); await el(page, 'own-moon').click(); expect(await ids()).not.toContain(a); await el(page, 'own-undo').click(); expect(await ids()).toContain(a); await expect(el(page, 'own-undo')).toHaveCount(0);
  const kept = await ids(); await page.reload(); await expect(room).toBeVisible(); expect(await ids()).toEqual(kept);
  await el(page, 'kit-to-oshi').click(); await expect(el(page, 'oshi-heart')).toHaveAttribute('data-on', '0'); await el(page, 'oshi-heart').click(); await expect(el(page, 'oshi-heart')).toHaveAttribute('data-on', '1');
  await page.reload(); await expect(room).toBeVisible(); await el(page, 'kit-to-oshi').click(); await expect(el(page, 'oshi-heart')).toHaveAttribute('data-on', '1');
  await open(page, '&room=1&many=120', 'kit-room'); expect(await ids()).toHaveLength(88); await el(page, 'kit-to-oshi').click(); const best = await ids(); expect(best).toHaveLength(88); expect(new Set(best).size).toBe(88);
});

test('step 2: a work is kept by itself after 3 s, tap, swipe, for sale; visiting and the way back; the map', async ({ page }) => {
  await open(page, '', 'kit-0'); await expect(pouch(page)).toHaveText('0');
  await el(page, 'kit-0').click(); await page.waitForTimeout(1800); const who = (await el(page, 'plaza-maker').boundingBox())!; await expect(pouch(page)).toHaveText('0'); await expect(pouch(page)).toHaveText('1', { timeout: 4000 }); await expect(el(page, 'plaza-card')).toHaveCount(0); expect((await el(page, 'plaza-maker').boundingBox())!.x).toBeCloseTo(who.x, 0); /* the maker lingers where they stood */ await expect(el(page, 'kit-0')).toHaveCount(0); await expect(el(page, 'plaza-maker')).toHaveCount(0, { timeout: 6000 });
  await el(page, 'kit-1').click(); await page.waitForTimeout(600); const b = (await el(page, 'plaza-card').boundingBox())!; await drag(page, b.x + 80, b.y + 40, 120, 0); await page.waitForTimeout(4500); await expect(pouch(page)).toHaveText('1'); await expect(el(page, 'kit-1')).toHaveCount(1);
  await el(page, 'kit-1').click(); await page.waitForTimeout(400); await el(page, 'plaza-card').click(); await expect(pouch(page)).toHaveText('2', { timeout: 1500 }); await expect(el(page, 'plaza-card')).toHaveCount(0);
  await el(page, 'kit-3').click(); await expect(el(page, 'plaza-sale')).toBeVisible(); await expect(el(page, 'plaza-card')).toHaveCount(0, { timeout: 30_000 }); /* the sale card closes after 5 s of the card's own clock (keepRule SALE_CARD_MS), which runs on frames: a slow software-GL runner needs more than 9 s of wall time */ await expect(pouch(page)).toHaveText('2');
  await el(page, 'kit-4').click(); await page.waitForTimeout(700); await el(page, 'plaza-maker').click(); await expect(el(page, 'plaza-note')).toContainText('ダチだけ'); expect(page.url()).not.toContain('plaza='); await expect(el(page, 'plaza-maker')).toHaveCount(0, { timeout: 12_000 });
  await el(page, 'kit-2').click(); await page.waitForTimeout(900); await el(page, 'plaza-maker').click(); await expect(page).toHaveURL(/plaza=haru/); await expect(el(page, 'kit-sofa')).toContainText('ハル', { timeout: 15_000 }); await page.waitForTimeout(3000);
  await page.goBack(); await expect(page).not.toHaveURL(/plaza=/); await expect(el(page, 'kit-sofa')).toContainText('マイ', { timeout: 15_000 }); await page.waitForTimeout(3000); await page.goForward(); await expect(el(page, 'kit-sofa')).toContainText('ハル', { timeout: 15_000 }); await page.waitForTimeout(3000); await el(page, 'plaza-home').click(); await expect(page).not.toHaveURL(/plaza=/);
  await page.waitForTimeout(3000); await el(page, 'plaza-map').click(); await expect(el(page, 'plaza-big-map')).toBeVisible(); const dot = (await el(page, 'kit-5').boundingBox())!; await page.mouse.click(dot.x + 20, dot.y + 20); await expect(el(page, 'plaza-big-map')).toHaveCount(0); await expect(el(page, 'plaza-card')).toHaveCount(0); /* the tap that closes the map does not reach what lies below */
});

test('step 3: a seat plays the fresh works, a sleeping seat says so; followers; Bati talks', async ({ page }) => {
  await open(page, '&followers=1', 'kit-0'); await expect(page.locator('[data-follower]')).toHaveCount(2);
  await el(page, 'kit-sleepy').click(); await expect(el(page, 'seat-note')).toContainText('いま ねむっているみたい'); await expect(el(page, 'plaza-show')).toHaveCount(0); await expect(el(page, 'seat-note')).toHaveCount(0, { timeout: 5000 });
  await el(page, 'kit-sofa').click(); const show = el(page, 'kit-show'); await expect(show).toBeVisible(); await expect(page.locator('[data-follower]')).toHaveCount(0); const one = await show.innerText();
  await page.mouse.click(195, 420); await expect(show).not.toHaveText(one); const two = await show.innerText(); await drag(page, 195, 300, -140, 0); await expect(show).not.toHaveText(two); const three = await show.innerText();
  await page.mouse.click(195, 780); await el(page, 'show-とめる').click(); await page.waitForTimeout(10_000); expect(await show.innerText()).toBe(three); await page.mouse.click(195, 780); await el(page, 'show-つづける').click(); await expect(show).not.toHaveText(three, { timeout: 12_000 });
  await drag(page, 195, 200, 0, 220); await expect(el(page, 'plaza-show')).toHaveCount(0); await expect(pouch(page)).toHaveText('1');
  await el(page, 'kit-bati').click(); await expect(page.locator('[data-bati-chat-host]')).toHaveCount(1);
});

type Mini = { me: { x: number; z: number }; busy(): boolean; rocket(): { landing: { phase: string } | null; departure: { phase: string } | null } };
const mini = (p: Page) => p.evaluate(() => { const m = (window as unknown as { __mini: Mini }).__mini; return { x: m.me.x, z: m.me.z, busy: m.busy(), ...m.rocket() }; }), ready = (p: Page) => p.waitForFunction(() => '__mini' in window, null, { timeout: 90_000 });
test('step 2 and 4 in 3D: ride, keys and ring; the rocket lands, and takes off to the Moon', async ({ page }) => {
  await open(page, '&mini=1', 'plaza-home'); await ready(page); await page.waitForTimeout(1500);
  const a = await mini(page); await page.mouse.click(60, 760); await page.waitForTimeout(500); expect((await mini(page)).x).toBeCloseTo(a.x, 2);
  await page.mouse.move(330, 520); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up(); const b = await mini(page); expect(b.x).toBeGreaterThan(a.x + 1);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(900); await page.keyboard.up('ArrowLeft'); expect((await mini(page)).x).toBeLessThan(b.x - 1); await page.keyboard.press('Tab'); await expect(page.locator('[data-focus-ring]')).toHaveCount(1);
  await page.goto(`${KIT}&mini=1&rocketarrive=1`); await ready(page); expect((await mini(page)).busy).toBe(true); const seen = new Set<string>(); await expect.poll(async () => { const m = await mini(page); if (m.landing?.phase) seen.add(m.landing.phase); return m.busy; }, { timeout: 90_000, intervals: [200] }).toBe(false); expect([...seen]).toEqual(expect.arrayContaining(['descend', 'out'])); expect((await mini(page)).landing).toBeNull();
  await page.goto(`${KIT}&mini=1`); await ready(page); await page.waitForTimeout(1500); await el(page, 'plaza-rocket').click(); await page.locator('[data-planet-go]').click(); await page.waitForURL(/moon3d/, { timeout: 90_000 });
});
