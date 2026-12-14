import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Pluto (stage 2 of the polish, client 2026-12-14; design/quality/rounds-pluto.md): behaviour on every size the client
 * plays on, on the real clock (the show runs on its own beat, so no picture is compared here):
 * - 本の流れ星: the open book's words never start a line with 「、」「。」 (BudouX phrases, page font fitted to the longest
 *   phrase); the card (whose book, 〔よむ〕, ‹ ›) is whole on the screen and clear of the book's pages; kit buttons ≥ 44 px;
 * - 雪原のそり: the book card rising out of the snow is whole on the screen and never covers 〔上空へ〕;
 * - no English labels on Pluto's show.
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
  await page.goto('/pluto');
  await page.waitForTimeout(4000);
  await passAudioGate(page);
  await page.waitForTimeout(2500);
}

/** characters that begin a laid-out line in an element (each line's first visible character) */
const lineStarts = (page: Page, sel: string) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const out: string[] = [];
    let lastTop = -1e9;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = n.textContent ?? '';
      for (let i = 0; i < t.length; i++) {
        if (/[\s​▍]/.test(t[i])) continue;
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + 1);
        const b = r.getBoundingClientRect();
        if (!b.width) continue;
        if (b.top > lastTop + b.height * 0.6) {
          out.push(t[i]);
          lastTop = b.top;
        }
      }
    }
    return out;
  }, sel);

const inView = (page: Page, sel: string) =>
  page.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) return 'none';
    const r = e.getBoundingClientRect();
    return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 ? 'ok' : `${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)} in ${innerWidth}x${innerHeight}`;
  }, sel);

const small = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const root = document.querySelector(scope);
    if (!root) return [];
    return [...root.querySelectorAll('button, [role=button]')]
      .filter((e) => e.getAttribute('aria-hidden') !== 'true')
      .map((e) => ({ n: e.getAttribute('aria-label') || e.textContent?.trim() || '?', r: e.getBoundingClientRect(), s: getComputedStyle(e) }))
      .filter(({ r, s }) => r.width > 0 && r.height > 0 && s.visibility !== 'hidden')
      .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
      .map(({ n, r }) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }, scope);

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    test('本の流れ星: words never start a line with a comma; the card is whole and clear of the pages', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await page.getByRole('button', { name: /暖炉のいす/ }).first().click({ force: true });
      await page.locator('[data-testid=meteor-card]').waitFor({ timeout: 30_000 });
      await page.waitForTimeout(700);
      const starts = await lineStarts(page, '[data-testid=meteor-words]');
      expect(starts, 'the open page has words').not.toBeNull();
      expect(starts!.filter((c) => /[、。，．！？）」』]/.test(c)), `line starts on ${name}: ${starts!.join(' ')}`).toEqual([]);
      const title = await lineStarts(page, '[data-testid=meteor-title]');
      expect((title ?? []).filter((c) => /[、。]/.test(c))).toEqual([]);
      expect(await inView(page, '[data-testid=meteor-card]')).toBe('ok');
      // the card never sits on the open pages
      const over = await page.evaluate(() => {
        const c = document.querySelector('[data-testid=meteor-card]')!.getBoundingClientRect();
        const p = document.querySelector('[data-testid=meteor-right]')!.getBoundingClientRect();
        const x = Math.max(0, Math.min(c.right, p.right) - Math.max(c.left, p.left));
        const y = Math.max(0, Math.min(c.bottom, p.bottom) - Math.max(c.top, p.top));
        return Math.round(x * y);
      });
      expect(over, 'card over the right page (px²)').toBe(0);
      expect(await small(page, '[data-testid=meteor-card]')).toEqual([]);
      const text = await page.locator('[data-testid=pluto-show]').innerText();
      expect(text).not.toMatch(/\b(READ|NEXT|PLAY|START)\b/);
    });

    test('雪原のそり: the book card is whole on the screen and leaves 〔上空へ〕 free', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await page.getByRole('button', { name: /木のそり/ }).first().click({ force: true });
      await page.locator('[data-testid=sled-card]').waitFor({ timeout: 40_000 });
      await page.waitForTimeout(800);
      expect(await inView(page, '[data-testid=sled-card]')).toBe('ok');
      const sky = page.getByRole('button', { name: '上空へ' }).first();
      if (await sky.count()) {
        const hit = await sky.evaluate((e) => {
          const r = e.getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return at && e.contains(at) ? 'ok' : (at?.closest('[data-testid]')?.getAttribute('data-testid') ?? at?.tagName ?? 'nothing');
        });
        expect(hit, `〔上空へ〕 on ${name}`).toBe('ok');
      }
      expect(await small(page, '[data-testid=sled-card]')).toEqual([]);
      const starts = await lineStarts(page, '[data-testid=sled-words]');
      expect((starts ?? []).filter((c) => /[、。]/.test(c))).toEqual([]);
    });
  });
}
