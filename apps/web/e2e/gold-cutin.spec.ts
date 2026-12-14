import { expect, test } from '@playwright/test';

/**
 * The gold cut-in (client 2026-12-14, 「カットインはもっと迫力を」) on the kit's lab page: the storm's canvas is laid and
 * painted (gold pixels round the character, the clear oval left dark), the title on its calm plate is readable, a tap
 * skips it, and reduced motion gets the quiet ink cut-in instead. Behaviour only (no picture compared).
 */
const SIZES = [
  ['iPhone SE', { width: 375, height: 667 }],
  ['iPhone 15', { width: 393, height: 852 }],
  ['iPad', { width: 820, height: 1180 }],
] as const;

for (const [name, viewport] of SIZES)
  test(`gold cut-in on ${name}: painted gold round the character, readable title`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // frozen once the base is laid (window.__goldStormT): the picture is the held one
    await page.addInitScript(() => {
      (window as unknown as { __goldStormT: number }).__goldStormT = 0.6;
    });
    await page.goto('/lab/brushui?p=mars&part=cutin&shot=1');
    const cut = page.getByTestId('gold-cutin');
    await expect(cut).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('gold-cutin-storm').locator('canvas')).toHaveCount(1, { timeout: 15_000 });
    await expect(cut.getByText('ミナト★の新作')).toBeVisible();
    await page.waitForTimeout(800);
    // gold at the screen's edge, the oval round the character clear (dark)
    const shot = await page.screenshot();
    const stats = await page.evaluate(async (png) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const goldShare = (x0: number, y0: number, x1: number, y1: number) => {
        const d = g.getImageData(Math.round(x0 * c.width), Math.round(y0 * c.height), Math.round((x1 - x0) * c.width), Math.round((y1 - y0) * c.height)).data;
        let gold = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 120 && d[i] > d[i + 2] * 1.35 && d[i + 1] > d[i + 2]) gold++;
        return gold / (d.length / 4);
      };
      return { edge: goldShare(0, 0.05, 0.12, 0.3), middle: goldShare(0.42, 0.3, 0.58, 0.36) };
    }, shot.toString('base64'));
    expect(stats.edge, 'the edge is painted gold').toBeGreaterThan(0.35);
    expect(stats.middle, 'the oval round the character stays clear').toBeLessThan(0.2);
  });

test('a tap skips the gold cut-in; reduced motion gets the quiet ink one', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const page = await ctx.newPage();
  await page.goto('/lab/brushui?p=mars');
  await page.getByRole('button', { name: '今すぐ見る' }).first().click({ timeout: 30_000 });
  const cut = page.getByTestId('gold-cutin');
  await expect(cut).toBeVisible();
  await page.waitForTimeout(300);
  await page.mouse.click(196, 420);
  await expect(cut).toBeHidden({ timeout: 4000 });
  await ctx.close();

  const calm = await browser.newContext({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce' });
  const p2 = await calm.newPage();
  await p2.goto('/lab/brushui?p=mars&part=cutin&shot=1');
  await expect(p2.getByRole('dialog')).toBeVisible({ timeout: 30_000 });
  await expect(p2.getByTestId('gold-cutin')).toHaveCount(0);
  await calm.close();
});
