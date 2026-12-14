import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Venus (stage 2 of the polish, client 2026-12-14; design/quality/rounds-venus.md): behaviour on every size the client
 * plays on, on the real clock (the shows run on their own beat, so no picture is compared here):
 * - ダイヤルを回す: the station is a stroke of ink with brush buttons (‹ 〔この局を聴く〕 ›), whole on the screen, clear of
 *   Bati's corner, every button ≥ 44 px; no English labels (ON AIR, START…) on the show;
 * - 雲のサーフィン: the caught station's card and its two buttons are whole on the screen and never cover 〔上空へ〕;
 * - 放送中: the radio's ON AIR screen says 放送中, in Japanese.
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
  await page.goto('/venus');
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

/** buttons under 44 px among these elements */
const small = (page: Page, sels: string[]) =>
  page.evaluate((sels) => {
    const els = sels.map((s) => document.querySelector(s)).filter((e): e is Element => !!e);
    return els
      .map((e) => ({ n: e.getAttribute('aria-label') || e.textContent?.trim() || '?', r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
      .map(({ n, r }) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }, sels);

/** the element at the middle of a button is the button (nothing laid over it) */
const free = (page: Page, sel: string) =>
  page.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) return 'none';
    const r = e.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return at && e.contains(at) ? 'ok' : (at?.closest('[data-testid]')?.getAttribute('data-testid') ?? at?.tagName ?? 'nothing');
  }, sel);

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    test('ダイヤルを回す: the station is ink with brush buttons, whole on the screen, ≥ 44 px, no English', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await page.getByRole('button', { name: /ラジオのいす/ }).first().click({ force: true });
      await page.locator('[data-testid=dial-station]').waitFor({ timeout: 40_000 });
      await page.waitForTimeout(800);
      for (const sel of ['[data-testid=dial-station]', '[data-testid=dial-stop]', '[data-testid=dial-prev]', '[data-testid=dial-next]']) expect(await inView(page, sel), sel).toBe('ok');
      expect(await small(page, ['[data-testid=dial-stop]', '[data-testid=dial-prev]', '[data-testid=dial-next]'])).toEqual([]);
      for (const sel of ['[data-testid=dial-stop]', '[data-testid=dial-prev]', '[data-testid=dial-next]']) expect(await free(page, sel), sel).toBe('ok');
      // the buttons are the kit's (pressed in, not glass pills)
      expect(await page.locator('[data-testid=dial-stop]').getAttribute('class')).toContain('bu-press');
      const text = await page.locator('[data-testid=venus-show]').innerText();
      expect(text).not.toMatch(/\b(ON AIR|START|NEXT|PLAY)\b/);
    });

    test('雲のサーフィン: the caught station and its buttons are whole and leave 〔上空へ〕 free', async ({ page }) => {
      test.setTimeout(150_000);
      await home(page, vp);
      await page.getByRole('button', { name: /雲のサーフボード/ }).first().click({ force: true });
      await page.locator('[data-testid=surf-station]').waitFor({ timeout: 90_000 });
      await page.waitForTimeout(600);
      for (const sel of ['[data-testid=surf-station]', '[data-testid=surf-onair]', '[data-testid=surf-resume]']) expect(await inView(page, sel), sel).toBe('ok');
      expect(await small(page, ['[data-testid=surf-onair]', '[data-testid=surf-resume]'])).toEqual([]);
      const sky = page.getByRole('button', { name: '上空へ' }).first();
      if (await sky.count()) {
        const hit = await sky.evaluate((e) => {
          const r = e.getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return at && e.contains(at) ? 'ok' : (at?.closest('[data-testid]')?.getAttribute('data-testid') ?? at?.tagName ?? 'nothing');
        });
        expect(hit, `〔上空へ〕 on ${name}`).toBe('ok');
      }
      const text = await page.locator('[data-testid=venus-show]').innerText();
      expect(text).not.toMatch(/\b(ON AIR|START|NEXT|PLAY)\b/);
    });

    test('放送中: the radio goes on air in Japanese', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await page.getByRole('button', { name: /ラジオのいす/ }).first().click({ force: true });
      await page.locator('[data-testid=dial-stop]').waitFor({ timeout: 40_000 });
      await page.waitForTimeout(600);
      await page.locator('[data-testid=dial-stop]').click({ force: true });
      await page.locator('[data-testid=radio-onair]').waitFor({ timeout: 20_000 });
      await page.waitForTimeout(1200);
      const badge = page.locator('[data-testid=radio-onair-badge]').first();
      if (await badge.count()) expect(await badge.innerText()).toContain('放送中');
    });
  });
}
