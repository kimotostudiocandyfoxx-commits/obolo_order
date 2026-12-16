import { expect, test } from '@playwright/test';
import { open, seedMember } from './helpers';

/**
 * 「ライブ」, the new version's chat (client 2026-12-14, design/spec/chat-v2.md) on its lab conversation (the real TalkScene
 * with two synthetic members' rigs): each stands in their painted look until their moving figure's first frame, then
 * moves; a big line strikes a painted pose and comes back; the words stay readable (筆's band, on top); the climax's
 * cut-in comes once; reduced motion keeps them still. Behaviour only (no picture compared).
 */
const SIZES = [
  ['iPhone SE', { width: 375, height: 667 }],
  ['iPhone 15', { width: 393, height: 852 }],
  ['iPad', { width: 820, height: 1180 }],
] as const;

for (const [name, viewport] of SIZES)
  test(`ライブ on ${name}: the figures come alive, the words stay on top`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(viewport);
    await page.goto('/lab/chat-live?upto=3');
    const figs = page.getByTestId('live-figure');
    await expect(figs).toHaveCount(2, { timeout: 60_000 });
    // both drawn (their painted look stood there until then), each on one small canvas
    await expect(page.locator('[data-testid="live-figure"][data-ready="1"]')).toHaveCount(2, { timeout: 60_000 });
    await expect(figs.first().locator('canvas')).toHaveCount(1);
    // on screen, not wider than the screen, and the line's words above them in the picture's order
    const box = await figs.first().boundingBox();
    expect(box!.width).toBeLessThan(viewport.width);
    expect(box!.height).toBeGreaterThan(viewport.height * 0.2);
    await expect(page.getByText('曲つくったの', { exact: false }).first()).toBeVisible();
    // the canvas really has paint on it (not an empty, lost context): the figure's place with and without its canvas
    const withIt = (await figs.first().screenshot()).toString('base64');
    await figs.first().locator('canvas').evaluate((c: HTMLCanvasElement) => (c.style.visibility = 'hidden'));
    const without = (await figs.first().screenshot()).toString('base64');
    const painted = await page.evaluate(async ([a, b]) => {
      const px = async (s: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${s}`;
        await img.decode();
        const g = document.createElement('canvas');
        g.width = 64;
        g.height = 96;
        const x = g.getContext('2d')!;
        x.drawImage(img, 0, 0, 64, 96);
        return x.getImageData(0, 0, 64, 96).data;
      };
      const [p, q] = [await px(a), await px(b)];
      let n = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 60) n++;
      return n / (64 * 96);
    }, [withIt, without]);
    expect(painted).toBeGreaterThan(0.08);
  });

test('ライブ: a big line strikes a pose and comes back; the climax opens its cut-in once', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/lab/chat-live?from=2');
  const a = page.getByTestId('live-figure').first();
  await expect(a).toHaveAttribute('data-ready', '1', { timeout: 60_000 });
  // line 3 「みて、これ…」 (level 2): a painted pose, then back to the standing view
  await expect.poll(async () => a.getAttribute('data-view'), { timeout: 30_000 }).not.toBe('q3');
  await expect.poll(async () => a.getAttribute('data-view'), { timeout: 30_000 }).toBe('q3');
  // the climax (line 11)
  await expect(page.getByTestId('chat-live-cut')).toHaveCount(1, { timeout: 90_000 });
  await expect(page.getByTestId('chat-live-cut')).toHaveCount(0, { timeout: 20_000 });
});

test('ライブ with reduced motion: the figures stand still (no pose)', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/lab/chat-live?from=2');
  const a = page.getByTestId('live-figure').first();
  await expect(a).toHaveAttribute('data-ready', '1', { timeout: 60_000 });
  await page.waitForTimeout(9000);
  expect(await a.getAttribute('data-view')).toBe('q3');
});

test('ライブ in a real chat (〔コスモス後〕): without a rig everyone stands in their look; the tester’s sample gives the member one, never a story character', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 393, height: 852 });
  await open(page, '/');
  await seedMember(page, 'cosmos');
  await page.goto('/moon?tab=dachi&dachi=kimorin');
  await expect(page.locator('[data-talk-person="them"]:visible').first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('live-figure')).toHaveCount(0);
  // 〔見本の姿〕: the viewer's own figure moves (KIMORIN keeps their own art)
  await page.evaluate(() => localStorage.setItem('obolo.liveRigSample', '1'));
  await page.reload();
  await expect(page.locator('[data-talk-person="them"]:visible').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('live-figure')).toHaveCount(1, { timeout: 60_000 });
  await expect(page.locator('[data-talk-person="them"] [data-testid="live-figure"]')).toHaveCount(0);
  await expect(page.locator('[data-talk-person="me"] [data-testid="live-figure"]')).toHaveCount(1);
});
