import { expect, test, type Page } from '@playwright/test';
import { firstTappableFigure, passAudioGate, seedMember } from './helpers';

/**
 * Neptune (stage 2 of the polish, client 2026-12-14; design/quality/rounds-neptune.md): behaviour on every size the
 * client plays on, on the real clock (the shows run on their own beat, so no picture is compared here):
 * - 深海の水族館: the game card in front (its state, title, maker, 〔あそぶ〕, ‹ ›) is whole on the screen, its buttons
 *   ≥ 44 px, and no English (PRESS START / DEMO PLAY) anywhere on the show;
 * - 潜水艦ダイブ: the sonar button is ≥ 44 px, inside the screen and takes its own tap; the hint is inside the screen;
 * - a game work tapped on the home: no "OBOLO GAMES" / "PRESS START", no glowing case (its shadow has no blur in the
 *   game's colour);
 * - the game center (〔ゲームセンターへ行く〕): kit buttons, no English, no glass.
 */

const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['iphone-pro-max', { width: 430, height: 932 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

const ENGLISH = /\b(PRESS START|DEMO PLAY|OBOLO GAMES|DOCK|PLAY|START)\b/;

async function home(page: Page, vp: { width: number; height: number }) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await seedMember(page, 'cosmos');
  await page.setViewportSize(vp);
  await page.goto('/neptune');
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
    if (!root) return ['(no scope)'];
    return [...root.querySelectorAll('button, [role=button]')]
      .filter((e) => e.getAttribute('aria-hidden') !== 'true')
      .map((e) => ({ n: e.getAttribute('aria-label') || e.textContent?.trim() || '?', r: e.getBoundingClientRect(), s: getComputedStyle(e) }))
      .filter(({ r, s }) => r.width > 0 && r.height > 0 && s.visibility !== 'hidden')
      .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
      .map(({ n, r }) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }, scope);

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    test('深海の水族館: the card in front is whole, its buttons ≥ 44 px, no English', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await tapObject(page, 'seat');
      await page.getByTestId('aqua-panel').waitFor({ timeout: 40_000 });
      await page.waitForTimeout(6000);
      expect(await inView(page, '[data-testid=aqua-panel]')).toBe('ok');
      expect(await small(page, '[data-testid=aqua-panel]')).toEqual([]);
      await expect(page.getByTestId('aqua-state')).toHaveText(/デモ中|あそべるよ/);
      const text = await page.locator('[data-testid=neptune-show]').innerText();
      expect(text).not.toMatch(ENGLISH);
      // the marquee over the demo shows the whole title (fitted, never cut with …)
      const marquee = page.getByTestId('aqua-demo-title');
      if (await marquee.count()) {
        const cut = await marquee.first().evaluate((e) => {
          const inner = (e.firstElementChild as HTMLElement | null) ?? e;
          return inner.getBoundingClientRect().width > e.clientWidth + 1 || /…/.test(e.textContent ?? '');
        });
        expect(cut, 'the demo title fits its marquee').toBe(false);
      }
    });

    test('潜水艦ダイブ: the sonar is a real button (≥ 44 px, on the screen, its own tap); the hint is on the screen', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await tapObject(page, 'ride');
      const sonar = page.getByTestId('dive-sonar');
      await sonar.waitFor({ timeout: 40_000 });
      await page.waitForTimeout(1500);
      expect(await inView(page, '[data-testid=dive-sonar]')).toBe('ok');
      const box = await sonar.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(43.5);
      expect(box!.height).toBeGreaterThanOrEqual(43.5);
      const hit = await sonar.evaluate((e) => {
        const r = e.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return at && e.contains(at) ? 'ok' : (at?.closest('[data-testid]')?.getAttribute('data-testid') ?? at?.tagName ?? 'nothing');
      });
      expect(hit).toBe('ok');
      if (await page.getByTestId('dive-hint').count()) expect(await inView(page, '[data-testid=dive-hint] > *')).toBe('ok');
      const text = await page.locator('[data-testid=neptune-show]').innerText();
      expect(text).not.toMatch(ENGLISH);
    });

    test('a game on the home: no English, no glowing case; the game center has kit buttons and no English', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await page.locator('[data-testid=ac-tap]').first().waitFor({ timeout: 10_000 });
      const pt = await firstTappableFigure(page, 'ac-tap', 0.5);
      await page.mouse.click(pt.x, pt.y);
      const viewer = page.getByTestId('five-viewer');
      await viewer.waitFor({ timeout: 20_000 });
      expect(await viewer.innerText()).not.toMatch(ENGLISH);
      const shadow = await page.getByTestId('game-case').evaluate((e) => getComputedStyle(e).boxShadow);
      // no soft halo: every shadow with a blur is a dark drop shadow, never the game's light
      for (const part of shadow.split(/,(?![^(]*\))/)) {
        const m = part.match(/rgba?\(([^)]+)\)/);
        const blur = part.replace(/rgba?\([^)]+\)/, '').trim().split(/\s+/).map(parseFloat)[2] ?? 0;
        if (m && blur > 0) {
          const [r, g, bb] = m[1].split(',').map((v) => parseFloat(v));
          expect(Math.max(r, g, bb), `a lit halo on the game case: ${part}`).toBeLessThan(40);
        }
      }
      const go = page.getByRole('button', { name: /ゲームセンターへ行く/ }).first();
      if (await go.count()) {
        await go.click();
        const center = page.getByTestId('game-center');
        await center.waitFor({ timeout: 20_000 });
        await page.waitForTimeout(1500);
        expect(await center.innerText()).not.toMatch(ENGLISH);
        await expect(page.getByTestId('place-back')).toBeVisible();
        expect(await small(page, '[data-testid=game-center] [data-testid=arcade-panel]')).toEqual([]);
        const glass = await page.getByTestId('place-back').evaluate((e) => getComputedStyle(e).backdropFilter);
        expect(glass === 'none' || glass === '').toBe(true);
      }
    });
  });
}
