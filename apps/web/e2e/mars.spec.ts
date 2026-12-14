import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Mars (stage 2 of the polish, client 2026-12-14; design/quality/rounds-mars.md): behaviour on every size the client plays
 * on, after コスモス (the film look is on there):
 * - 空のドライブインシアター: the controls are the brush kit's (pressed in), whole on the screen, ≥ 44 px, nothing laid over
 *   them; the screen never shows a broken-image icon; no added light (no screen-blended rays or bloom); no English;
 * - the home: the riders stand on an ink shadow, no coloured glow round them;
 * - マイシアター: ← and 〔ショー〕 are the kit's.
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
  await page.goto('/mars');
  await page.waitForTimeout(4000);
  await passAudioGate(page);
  await page.waitForTimeout(2500);
}

const inView = (page: Page, sel: string) =>
  page.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) return 'none';
    const r = e.getBoundingClientRect();
    return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 ? 'ok' : `${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)} in ${innerWidth}x${innerHeight}`;
  }, sel);

const small = (page: Page, sels: string[]) =>
  page.evaluate((sels) => {
    const els = sels.map((s) => document.querySelector(s)).filter((e): e is Element => !!e);
    return els
      .map((e) => ({ n: e.getAttribute('aria-label') || e.textContent?.trim() || '?', r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
      .map(({ n, r }) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }, sels);

const free = (page: Page, sel: string) =>
  page.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) return 'none';
    const r = e.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return at && e.contains(at) ? 'ok' : (at?.closest('[data-testid]')?.getAttribute('data-testid') ?? at?.tagName ?? 'nothing');
  }, sel);

/** images shown on screen that failed to load (a broken-image icon) */
const broken = (page: Page, root: string) =>
  page.evaluate((root) => {
    const r = document.querySelector(root);
    if (!r) return [];
    return [...r.querySelectorAll('img')]
      .filter((i) => i.complete && i.naturalWidth === 0 && getComputedStyle(i).display !== 'none' && i.getBoundingClientRect().width > 4)
      .map((i) => i.getAttribute('src') ?? '?');
  }, root);

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    test('空のドライブインシアター: kit controls, whole, ≥ 44 px, no broken screen, no added light, no English', async ({ page }) => {
      test.setTimeout(150_000);
      await home(page, vp);
      await page.locator('[data-testid=home-object-seat]').first().click({ force: true });
      await page.locator('[data-testid=drive-theater]').waitFor({ timeout: 60_000 });
      await page.waitForTimeout(5000);
      const ctl = ['[data-testid=drive-prev]', '[data-testid=drive-theater]', '[data-testid=drive-next]', '[data-testid=show-back]'];
      for (const sel of ctl) expect(await inView(page, sel), sel).toBe('ok');
      expect(await small(page, ctl)).toEqual([]);
      for (const sel of ctl) expect(await free(page, sel), sel).toBe('ok');
      for (const sel of ctl) expect(await page.locator(sel).first().getAttribute('class'), sel).toContain('bu-press');
      // skip through a few films: a poster that does not load never shows as a broken image
      for (let k = 0; k < 3; k++) {
        expect(await broken(page, '[data-testid=drive-screen]'), `film ${k}`).toEqual([]);
        await page.locator('[data-testid=drive-next]').click({ force: true });
        await page.waitForTimeout(1800);
      }
      const lit = await page.evaluate(() => [...document.querySelectorAll('[data-testid=film-light] *')].filter((e) => getComputedStyle(e).mixBlendMode === 'screen').length);
      expect(lit, 'no screen-blended light').toBe(0);
      const text = await page.locator('[data-testid=mars-show]').innerText();
      expect(text).not.toMatch(/\b(ON AIR|START|NEXT|PLAY|COMING SOON)\b/);
    });

    test('the home: riders on an ink shadow, no coloured glow', async ({ page }) => {
      test.setTimeout(90_000);
      await home(page, vp);
      const glows = await page.evaluate(() =>
        [...document.querySelectorAll('[data-testid=home-rider] img')].map((i) => getComputedStyle(i).filter).filter((f) => /drop-shadow\([^)]*\) 0px 0px/.test(f) || /rgba?\([^)]*\) 0px 0px [1-9]/.test(f)),
      );
      expect(glows).toEqual([]);
    });

    test('マイシアター: ← and 〔ショー〕 are the kit\'s, whole and ≥ 44 px', async ({ page }) => {
      test.setTimeout(90_000);
      await home(page, vp);
      await page.locator('[data-testid=home-object-mine]').first().click({ force: true });
      await page.locator('[data-testid=theater-back]').waitFor({ timeout: 30_000 });
      await page.waitForTimeout(1500);
      expect(await page.locator('[data-testid=theater-back]').getAttribute('class')).toContain('bu-press');
      expect(await inView(page, '[data-testid=theater-back]')).toBe('ok');
      const show = page.locator('[data-testid=theater-show]');
      if (await show.count()) {
        expect(await show.getAttribute('class')).toContain('bu-press');
        expect(await small(page, ['[data-testid=theater-show]', '[data-testid=theater-back]'])).toEqual([]);
      }
    });
  });
}
