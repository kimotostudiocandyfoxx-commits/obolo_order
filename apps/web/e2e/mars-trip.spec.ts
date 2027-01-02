import { expect, test, type Page } from '@playwright/test';

/**
 * The Mars 旅 (client 2026-12-14, round 3; design/style-ac/mars-trip/rounds3.md): behaviour on every size the client
 * plays on, on the real clock (the trip runs on the film and its own timers, so no picture is compared here):
 * - the ムーフォー come from the road's far end (small, near the middle, below the sky) and grow towards the rider;
 * - they come one trio after another at an even beat (never bunched, never a long empty stretch);
 * - the hologram panel sits under the top bar and above where the trio appears, never over the rider;
 * - a swipe moves one lane the way the finger goes, a tap moves to the lane under the finger;
 * - a tap on a ムーフォー opens the ink cut-in with its title and 〔あとで見る〕〔今すぐ見る〕; a tap outside closes it.
 * /lab/mars-trip plays the trip with its sample makers (no server).
 */

const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['iphone-pro-max', { width: 430, height: 932 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-pro', { width: 1024, height: 1366 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

type Snap = { phase?: string; lane?: string; meX: number; me: { y: number; x: number; w: number } | null; icons: { x: number; y: number; w: number }[]; panel: { y: number; h: number; o: string } | null };

const snap = (page: Page) =>
  page.evaluate((): Snap => {
    const q = (s: string) => document.querySelector<HTMLElement>(s);
    const t = q('[data-testid="planet-trip"]');
    const box = (e: Element) => e.getBoundingClientRect();
    // only the ムーフォー in flight: between trios they wait off screen, see-through (-9999px, opacity 0)
    const icons = [...document.querySelectorAll<HTMLElement>('[data-testid^="trip-icon-"]')]
      .filter((e) => Number(getComputedStyle(e).opacity) > 0.02 && box(e).right > 0 && box(e).x < innerWidth)
      .map((e) => {
        const b = box(e);
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width };
      });
    const p = q('[data-testid="trip-panel"]');
    const m = q('[data-testid="trip-me"]');
    const mb = m && box(m);
    return {
      phase: t?.dataset.phase,
      lane: t?.dataset.lane,
      meX: Number(m?.dataset.x ?? 0),
      me: mb ? { y: mb.y, x: mb.x, w: mb.width } : null,
      icons,
      panel: p ? { y: box(p).y, h: box(p).height, o: getComputedStyle(p).opacity } : null,
    };
  });

async function start(page: Page, vp: { width: number; height: number }) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.setViewportSize(vp);
  await page.goto('/lab/mars-trip?marsfilm=1');
  await page.waitForTimeout(2500);
  await page.mouse.click(vp.width / 2, vp.height / 2); // the first tap (sound on)
  await expect(page.getByTestId('planet-trip')).toHaveAttribute('data-phase', /fly|cruise/, { timeout: 20_000 });
  return errors;
}

for (const [name, vp] of SIZES)
  test.describe(`Mars trip on ${name}`, () => {
    test('the ムーフォー come up the road at an even beat, the panel stays clear', async ({ page }) => {
      test.slow();
      const errors = await start(page, vp);
      const flyStarts: number[] = [];
      // a trio already on its way when the watch starts is left out (it was born before the first look)
      let wasFly = true;
      let firstOfFly: Snap | null = null;
      const t0 = Date.now();
      // the CI machine draws the big iPad screens in software, several tests at once: it gets a longer watch, a longer gap and needs only 2 trios (one gap) to judge the beat
      const watch = process.env.CI ? 55_000 : 25_000;
      const maxGap = process.env.CI ? 12_000 : 8000;
      while (Date.now() - t0 < watch) {
        const s = await snap(page);
        const fly = s.icons.length > 0;
        if (fly && !wasFly) {
          flyStarts.push(Date.now());
          firstOfFly = s;
          // born small at the road's far end: near the middle, below the sky (not dropping from the top)
          for (const i of s.icons) {
            expect(i.w, 'a ムーフォー is born small').toBeLessThan(vp.width * 0.12);
            expect(Math.abs(i.x - vp.width / 2), 'a ムーフォー is born near the road’s middle').toBeLessThan(vp.width * 0.12);
            expect(i.y, 'a ムーフォー is born on the road, not in the top of the sky').toBeGreaterThan(vp.height * 0.35);
          }
        }
        if (fly && firstOfFly) {
          // it only comes towards the rider: never climbs back up the screen
          for (const i of s.icons) expect(i.y).toBeGreaterThan(Math.min(...firstOfFly.icons.map((f) => f.y)) - vp.height * 0.03);
        }
        if (s.panel && s.panel.o !== '0') {
          // under the top bar, above where the trio is born, never over the rider
          expect(s.panel.y, 'the panel is under the top bar').toBeGreaterThan(40);
          if (firstOfFly) expect(s.panel.y + s.panel.h, 'the panel is above the road’s end').toBeLessThan(Math.min(...firstOfFly.icons.map((f) => f.y)) + 4);
          if (s.me) expect(s.panel.y + s.panel.h, 'the panel never covers the rider').toBeLessThan(s.me.y);
        }
        wasFly = fly;
        await page.waitForTimeout(150);
      }
      expect(flyStarts.length, 'trios keep coming').toBeGreaterThanOrEqual(process.env.CI ? 2 : 3);
      const gaps = flyStarts.slice(1).map((t, k) => t - flyStarts[k]);
      for (const g of gaps) {
        expect(g, 'never bunched').toBeGreaterThan(4200);
        expect(g, 'never a long empty stretch').toBeLessThan(maxGap);
      }
      expect(errors).toEqual([]);
    });

    test('swipe and tap steer, a ムーフォー opens the cut-in', async ({ page }) => {
      test.slow();
      const errors = await start(page, vp);
      const y = vp.height * 0.6;
      // a swipe to the left: the rider goes left (the way the finger goes)
      const x0 = (await snap(page)).meX;
      await page.mouse.move(vp.width * 0.6, y);
      await page.mouse.down();
      await page.mouse.move(vp.width * 0.45, y, { steps: 4 });
      await page.mouse.move(vp.width * 0.3, y, { steps: 4 });
      await page.mouse.up();
      await expect.poll(async () => (await snap(page)).meX, { timeout: 1500 }).toBeLessThan(x0);
      // a swipe back to the right: back to the middle
      await page.mouse.move(vp.width * 0.4, y);
      await page.mouse.down();
      await page.mouse.move(vp.width * 0.55, y, { steps: 4 });
      await page.mouse.move(vp.width * 0.7, y, { steps: 4 });
      await page.mouse.up();
      await expect.poll(async () => (await snap(page)).meX, { timeout: 1500 }).toBe(x0);
      // a tap on the right side: the right lane
      await page.mouse.click(vp.width * 0.9, y);
      await expect.poll(async () => (await snap(page)).meX, { timeout: 1500 }).toBeGreaterThan(x0);

      // a ムーフォー once it is big enough to aim at
      await expect
        .poll(async () => Math.max(0, ...(await snap(page)).icons.map((i) => i.w)), { timeout: 15_000, intervals: [100] })
        .toBeGreaterThan(Math.min(vp.width, vp.height) * 0.08);
      // a finger on a moving ムーフォー: aim at where it is now, a few tries (it moves on between the look and the tap)
      const cut = page.getByTestId('trip-cutin');
      for (let k = 0; k < 6 && !(await cut.isVisible().catch(() => false)); k++) {
        const s = await snap(page);
        const big = [...s.icons].sort((a, b) => b.w - a.w)[0];
        if (big) await page.mouse.click(big.x, big.y);
        await page.waitForTimeout(600);
        if (!(await cut.isVisible().catch(() => false)) && !big) await page.waitForTimeout(1500);
      }
      await expect(cut).toBeVisible({ timeout: 3000 });
      await expect(page.getByTestId('trip-cutin-title')).not.toBeEmpty();
      await expect(cut.getByText('あとで見る')).toBeVisible();
      await expect(cut.getByText('今すぐ見る')).toBeVisible();
      // the panel never shows through under the cut-in
      // (the panel fades out over a moment once the cut-in opens — the read was taking it halfway on a slow runner: wait for the fade, it must end at 0 and stay)
      await expect.poll(async () => { const p = await snap(page); return p.panel ? p.panel.o : '0'; }, { timeout: 4000, message: 'the panel is gone under the cut-in' }).toBe('0');
      // a tap outside: back on the trip
      await page.mouse.click(8, vp.height - 8);
      await expect(cut).toBeHidden({ timeout: 4000 });
      expect(errors).toEqual([]);
    });
  });
