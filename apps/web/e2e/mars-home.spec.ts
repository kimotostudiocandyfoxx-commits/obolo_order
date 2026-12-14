import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Client 2026-12-14 (火星のホームも UFO サイズのミニに): the Mars home shows the ~2-head minis riding their little UFOs
 * (ムーフォー) like the other planets' minis — never the full-size riders on glowing discs — hovering, at every size.
 * The 8 sample people (?ac=sample) show their own UFO minis too. SHOTS=1 saves a picture of each.
 */
const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

async function mars(page: Page, vp: { width: number; height: number }, sample: boolean) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await seedMember(page, 'cosmos');
  await page.setViewportSize(vp);
  await page.goto(sample ? '/mars?ac=sample' : '/mars');
  await page.waitForTimeout(4000);
  await passAudioGate(page);
  await page.waitForTimeout(3500);
}

for (const sample of [false, true])
  for (const [name, vp] of SIZES)
    test(`Mars home ${sample ? 'sample' : 'members'} on ${name}: UFO minis, hovering, no full-size riders`, async ({ page }) => {
      await mars(page, vp, sample);
      const figs = page.locator('[data-testid="ac-planet"] [data-mode]');
      await expect(figs.first()).toBeVisible();
      const modes = await figs.evaluateAll((es) => es.map((e) => e.getAttribute('data-mode')));
      expect(new Set(modes)).toEqual(new Set(['mini']));
      expect(await page.locator('[data-testid="ac-planet"] [data-testid="home-rider"]').count()).toBe(0);
      const idles = await page.locator('[data-testid="ac-planet"] [data-idle]').evaluateAll((es) => es.map((e) => e.getAttribute('data-idle')));
      expect(idles.length).toBeGreaterThan(0);
      expect(new Set(idles)).toEqual(new Set(['hover']));
      const srcs = await page.locator('[data-testid="ac-planet"] [data-mode] img').evaluateAll((es) => es.map((e) => (e as HTMLImageElement).getAttribute('src') ?? ''));
      // never the full-size riders' pictures
      for (const s of srcs) expect(s).not.toMatch(/\/planets\/mars-rider\//);
      if (sample) expect(srcs.some((s) => /\/ac\/sample\/mars\/p[1-8]\.webp/.test(s))).toBe(true);
      if (process.env.SHOTS) await page.screenshot({ path: `e2e/.results/mars-home-${sample ? 'sample' : 'members'}-${name}.png` });
    });
