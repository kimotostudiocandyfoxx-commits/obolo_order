import { expect, test, type Page } from '@playwright/test';
import { firstTappableFigure, passAudioGate, seedMember } from './helpers';

/**
 * Mercury (stage 2, client 2026-12-14; design/quality/rounds-mercury.md): behaviour on the sizes the client plays on, on the
 * real clock (the living aurora runs on its own frames, so no picture is compared here — visual.spec.ts has the still):
 * - the home's living painting draws, and the first-visit hint never takes the home's taps (C13);
 * - a member opens their ship player (the brush kit: BrushUi), and from there their island;
 * - the raft opens the show; the parade's controls are the kit's (ink buttons, named icon buttons);
 * - under a full-screen screen the home's living painting stops drawing (its frame count holds still).
 */

const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

const living = (page: Page) => page.evaluate(() => (window as unknown as { __living?: { fps: number; drawn: number } }).__living ?? null);

async function home(page: Page, fresh = false) {
  await seedMember(page, 'cosmos');
  if (fresh)
    await page.addInitScript(() => {
      try {
        if (!sessionStorage.getItem('merc.fresh')) {
          localStorage.removeItem('obolo.homeObjects.intro.v1');
          sessionStorage.setItem('merc.fresh', '1');
        }
      } catch {
        /* private */
      }
    });
  await page.goto('/mercury');
  await passAudioGate(page);
  await expect.poll(() => living(page), { timeout: 30_000 }).not.toBeNull();
}

for (const [name, viewport] of SIZES)
  test.describe(`mercury ${name}`, () => {
    test.use({ viewport });

    test('the hint never blocks a member; the player and the island are the brush kit', async ({ page }) => {
      await home(page, true);
      await expect(page.getByTestId('home-objects-tour')).toBeVisible({ timeout: 15_000 });
      // tap the first member figure while the hint is up
      // (the first one that takes a tap where it stands: with the one home layout the seat has the near-left spot)
      const pt = await firstTappableFigure(page);
      await page.mouse.click(pt.x, pt.y);
      const player = page.getByTestId('mercury-player');
      await expect(player).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('[data-brushui=mercury] [data-testid=mercury-player]')).toHaveCount(1);
      await page.getByTestId('mercury-island').click();
      await expect(page.locator('[data-brushui=mercury] [data-testid=island-back]')).toBeVisible({ timeout: 10_000 });
    });

    test('the raft opens the show; the parade controls are ink', async ({ page }) => {
      await home(page);
      const seat = page.locator('[data-testid=home-object-core-seat], [data-testid=home-object-seat]').first();
      const b = await seat.boundingBox();
      expect(b).not.toBeNull();
      await page.mouse.click(b!.x + b!.width / 2, b!.y + b!.height / 2);
      await expect(page.getByTestId('mercury-show')).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId('parade-island')).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole('button', { name: 'つぎの船' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'まえの船' })).toBeVisible();
      const island = await page.getByTestId('parade-island').boundingBox();
      expect(island!.height).toBeGreaterThanOrEqual(44);
    });
  });

test('under a full-screen screen the living aurora stops drawing', async ({ page }) => {
  await home(page);
  await page.waitForTimeout(2500);
  // a stand-in for a member's player or a show: an opaque screen over everything
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:5000;background:#050b1f';
    d.id = 'merc-cover';
    document.body.appendChild(d);
  });
  await page.waitForTimeout(1500);
  const n0 = await page.evaluate(() => JSON.stringify((window as unknown as { __living?: unknown }).__living));
  await page.waitForTimeout(2500);
  const n1 = await page.evaluate(() => JSON.stringify((window as unknown as { __living?: unknown }).__living));
  // the stats are written once a second while it draws: covered, they hold still
  expect(n1).toBe(n0);
  await page.evaluate(() => document.getElementById('merc-cover')?.remove());
  await expect.poll(async () => page.evaluate(() => JSON.stringify((window as unknown as { __living?: unknown }).__living)), { timeout: 8000 }).not.toBe(n1);
});
