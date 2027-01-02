import { expect, test, type Page } from '@playwright/test';

/** MY MARS with the shared plaza layer (JUPITER-REFERENCE.md 3.0), in its own scene: a film is kept by itself, Showtime on the cushion, followers outside and in a room, the rocket both ways. The clock is the test's (?manual=1). */
type Q = { step(s: number, hz?: number): void; things(): { x: number; y: number }[]; seats(): { id: string; x: number; y: number }[]; enter(): void; door(id: string): void; state(): { ready: boolean; mode: string }; rocket(): { busy: boolean } };
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
const el = (p: Page, id: string) => p.locator(`[data-testid="${id}"]`), mars = <T,>(p: Page, f: (q: Q) => T) => p.evaluate(`(${f.toString()})(window.__mars)`) as Promise<T>;
const open = async (p: Page, q = '') => { await p.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort()); await p.goto(`/lab/mars?manual=1&followers=1${q}`); await p.waitForFunction(() => (window as unknown as { __mars?: Q }).__mars?.state().ready, null, { timeout: 120_000 }); for (let i = 0; i < 3; i++) { await mars(p, (m) => m.step(0.2, 20)); await p.waitForTimeout(300); } };
const until = async (p: Page, f: (q: Q) => boolean, max = 40) => { for (let i = 0; i < max; i++) { if (await mars(p, f)) return; await mars(p, (m) => m.step(0.5, 20)); await p.waitForTimeout(60); } throw new Error(`never: ${f.toString()}`); };
const pair = (p: Page) => p.locator('[data-follower]');

test('a floating film is kept by itself; the cushion plays the fresh films; the room has its followers', async ({ page }) => {
  await open(page); await expect(pair(page)).toHaveCount(2); await expect(el(page, 'plaza-pouch')).toHaveText('0');
  const f = await mars(page, (m) => m.things()[1]); await page.mouse.click(f.x, f.y); for (let i = 0; i < 16 && !(await el(page, 'plaza-card').count()); i++) { await mars(page, (m) => m.step(0.5, 20)); await page.waitForTimeout(100); } await expect(el(page, 'plaza-card')).toBeVisible(); await expect(el(page, 'plaza-pouch')).toHaveText('1', { timeout: 15_000 });
  await expect(el(page, 'plaza-maker')).toHaveCount(0, { timeout: 12_000 }); await el(page, 'plaza-home').click(); for (let i = 0; i < 16; i++) { await mars(page, (m) => m.step(0.5, 20)); await page.waitForTimeout(60); }
  const s = await mars(page, (m) => m.seats().find((x) => x.id === 'my')!); await page.mouse.click(s.x, s.y); await page.waitForTimeout(300); await until(page, (m) => m.state().mode === 'sit'); const show = el(page, 'mars-show'); await expect(show).toBeVisible(); await expect(pair(page)).toHaveCount(0);
  const one = await show.getAttribute('data-film'), b = (await show.boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await expect(show).not.toHaveAttribute('data-film', one!); await page.mouse.move(195, 600); await page.mouse.down(); await page.mouse.move(195, 760, { steps: 4 }); await page.mouse.up(); await expect(el(page, 'plaza-show')).toHaveCount(0); await expect(el(page, 'plaza-pouch')).toHaveText('2'); await until(page, (m) => m.state().mode === 'ride');
  await mars(page, (m) => m.door('my')); for (let i = 0; i < 40 && !(await el(page, 'mars-inside').count()); i++) { await page.evaluate(() => (window as unknown as { __mars?: Q }).__mars?.step(0.5, 20)); await page.waitForTimeout(100); } await expect(el(page, 'mars-inside')).toBeVisible({ timeout: 10_000 }); await expect(pair(page)).toHaveCount(2);
});
test('the rocket lands, and takes off to the Moon', async ({ page }) => {
  await open(page, '&rocketarrive=1'); expect(await mars(page, (m) => m.rocket().busy)).toBe(true); await until(page, (m) => !m.rocket().busy);
  await el(page, 'plaza-rocket').click(); await page.locator('[data-planet-go]').click(); for (let i = 0; i < 60 && /lab\/mars/.test(page.url()); i++) { await page.evaluate(() => (window as unknown as { __mars?: Q }).__mars?.step(0.5, 20)).catch(() => undefined); await page.waitForTimeout(150); } await page.waitForURL(/moon3d/, { timeout: 60_000 });
});
