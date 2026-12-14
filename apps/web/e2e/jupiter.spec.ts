import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Jupiter (stage 2 of the polish, client 2026-12-14; design/quality/rounds-jupiter.md): behaviour on every size the client
 * plays on, on the real clock (the shows run on their own audio clock, so no picture is compared here):
 * - the home: the butterflies carry no filter (no white glow, no drop-shadow re-rasterised every frame) and flap in a
 *   butterfly's rhythm (beats and a glide, not a buzz);
 * - your own empty atelier says it once (the painted frame), not twice;
 * - パーティー: the reveal's burst is painted brushwork (no conic sunburst), the count sits on ink;
 * - 森の旅: the show stays on the screen (body > [data-testid=jupiter-show] is never hidden by the show cover) and its
 *   hint is a line on ink, not a rounded pill.
 */

const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['iphone-pro-max', { width: 430, height: 932 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

async function home(page: Page, vp: { width: number; height: number }) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await seedMember(page, 'cosmos');
  await page.setViewportSize(vp);
  await page.goto('/jupiter');
  await page.waitForTimeout(4000);
  await passAudioGate(page);
  await page.waitForTimeout(2500);
}

async function tapObject(page: Page, kind: 'seat' | 'ride' | 'mine') {
  const o = page.locator(`[data-testid=home-object-core-${kind}], [data-testid=home-object-${kind}]`).first();
  const b = await o.boundingBox({ timeout: 10_000 });
  expect(b, `home object ${kind}`).not.toBeNull();
  await page.mouse.click(b!.x + b!.width / 2, b!.y + b!.height / 2);
}

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    test('home: butterflies without a filter, in a butterfly’s rhythm', async ({ page }) => {
      await home(page, vp);
      const wings = page.locator('[data-testid=wings]');
      await expect(wings.first()).toBeAttached({ timeout: 15_000 });
      const st = await wings.evaluateAll((els) =>
        els.slice(0, 6).map((e) => {
          const wing = e.querySelector('img');
          return { filter: getComputedStyle(e).filter, flap: wing ? parseFloat(getComputedStyle(wing).animationDuration) : 0 };
        }),
      );
      for (const s of st) {
        expect(s.filter).toBe('none');
        // three beats and a glide: 8 × flapSeconds (0.26–0.38 s) — never the old 0.3 s buzz
        expect(s.flap).toBeGreaterThanOrEqual(2);
      }
    });

    test('your empty atelier says it once', async ({ page }) => {
      await home(page, vp);
      await tapObject(page, 'mine');
      await expect(page.getByTestId('profile-room-empty').first()).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText('まだ、ここにはアートがないよ')).toHaveCount(0);
    });

    test('パーティー: a painted burst, the count on ink', async ({ page }) => {
      await home(page, vp);
      await tapObject(page, 'seat');
      await expect(page.getByTestId('party')).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('show-count')).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('show-reveal')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-testid=show-reveal] [data-testid=jupiter-burst]')).toHaveAttribute('data-ready', '1', { timeout: 10_000 });
      await expect(page.locator('.jsRays')).toHaveCount(0);
      // the painted confetti and beams: no neon rectangles, no screen-blended gradient beams
      const blend = await page.locator('.jpLights').evaluate((e) => getComputedStyle(e).mixBlendMode);
      expect(blend).toBe('normal');
    });

    test('森の旅: the show stays on the screen; its hint is on ink', async ({ page }) => {
      await home(page, vp);
      await tapObject(page, 'ride');
      const show = page.locator('body > [data-testid=jupiter-show]');
      await expect(show).toBeVisible({ timeout: 20_000 });
      await expect.poll(async () => show.getAttribute('data-phase'), { timeout: 30_000 }).toBe('play');
      expect(await show.evaluate((e) => getComputedStyle(e).visibility)).toBe('visible');
      // no rounded black pill left in the show (the hint and the stretch names are lines on ink)
      const pills = await show.evaluate((root) => [...root.querySelectorAll('span.rounded-full')].length);
      expect(pills).toBe(0);
    });
  });
}
