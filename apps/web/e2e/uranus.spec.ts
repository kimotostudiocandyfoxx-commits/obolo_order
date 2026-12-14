import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Uranus (stage 2 of the polish, client 2026-12-14; design/quality/rounds-uranus.md): behaviour on every size, after コスモス:
 * - ランウェイ: whose goods on a stroke of ink, ‹ 〔みる〕 › the brush kit's, whole, ≥ 44 px; the hint one short line;
 * - 風船さんぽ: the hint one short line, no カッコ書き;
 * - マイショップ (your own, empty): one message, not two.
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
  await page.goto('/uranus');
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

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    test('ランウェイ: ‹ 〔みる〕 › are the kit\'s, whole, ≥ 44 px; one short hint', async ({ page }) => {
      test.setTimeout(150_000);
      await home(page, vp);
      await page.locator('[data-testid=home-object-seat]').first().click({ force: true });
      const hint = page.locator('[data-testid=runway-hint]');
      if (await hint.count()) expect((await hint.innerText()).length).toBeLessThan(22);
      await page.locator('[data-testid=runway-open]').waitFor({ timeout: 60_000 });
      await page.waitForTimeout(500);
      const ctl = ['[data-testid=runway-prev]', '[data-testid=runway-open]', '[data-testid=runway-next]'];
      for (const sel of ctl) expect(await inView(page, sel), sel).toBe('ok');
      expect(await small(page, ctl)).toEqual([]);
      for (const sel of ctl) expect(await page.locator(sel).first().getAttribute('class'), sel).toContain('bu-press');
    });

    test('風船さんぽ: the hint is one short line, no カッコ書き', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await page.locator('[data-testid=home-object-ride]').first().click({ force: true });
      const hint = page.locator('[data-testid=walk-hint]');
      await hint.waitFor({ timeout: 60_000 });
      const t = await hint.innerText();
      expect(t).not.toMatch(/[（(]/);
      expect(t.length).toBeLessThan(20);
      expect(await inView(page, '[data-testid=walk-hint]')).toBe('ok');
    });

    test('マイショップ: your own empty shop says one thing', async ({ page }) => {
      test.setTimeout(90_000);
      await home(page, vp);
      await page.locator('[data-testid=home-object-mine]').first().click({ force: true });
      await page.waitForTimeout(3500);
      expect(await page.getByText('まだ、ここにはグッズがないよ').count()).toBe(0);
    });
  });
}
