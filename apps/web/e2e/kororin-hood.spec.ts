import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Client 2026-12-16 (このコロリンを最新版として; design/style-ac/kororin/slime.md): on Saturn's home, after Cosmos, every
 * kororin is the hooded galaxy ball in its member's colour and moves as a slime (squat, hop, squash, wobble); a member
 * before Cosmos keeps the painted ball and its old hop; reduced motion keeps them still.
 */

const SIZES = [
  ['iphone-15', { width: 393, height: 852 }],
  ['ipad', { width: 820, height: 1180 }],
] as const;

async function home(page: Page, vp: { width: number; height: number }, kind: 'cosmos' | 'member') {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await seedMember(page, kind);
  await page.setViewportSize(vp);
  await page.goto('/saturn');
  await page.waitForTimeout(4000);
  await passAudioGate(page);
  await page.waitForTimeout(3000);
}

const figures = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ac-figure"][data-mode="kororin"] [data-idle]')].map((e) => ({
      idle: e.getAttribute('data-idle'),
      hood: e.getAttribute('data-hood'),
      cast: e.getAttribute('data-cast') === '1',
      t: (e as HTMLElement).style.transform,
      src: (e.querySelector('img:not([aria-hidden])') as HTMLImageElement | null)?.src ?? '',
    })),
  );

for (const [name, vp] of SIZES)
  test.describe(`Saturn kororins on ${name}`, () => {
    test('after Cosmos: the hooded ball in the member colour, moving as a slime', async ({ page }) => {
      await home(page, vp, 'cosmos');
      // members' kororins become the hooded ball (drawn in this browser: an object URL); the cast keep their painted one
      await expect.poll(async () => (await figures(page)).filter((f) => !f.cast && f.hood !== '1').length, { timeout: 15000 }).toBe(0);
      const a = await figures(page);
      expect(a.length).toBeGreaterThan(0);
      expect(a.every((f) => f.idle === 'slime')).toBe(true);
      expect(a.filter((f) => !f.cast).every((f) => f.hood === '1' && f.src.startsWith('blob:'))).toBe(true);
      expect(a.filter((f) => f.cast).every((f) => f.hood !== '1' && !f.src.startsWith('blob:'))).toBe(true);
      await page.waitForTimeout(700);
      const b = await figures(page);
      // the slime keeps moving: the transforms change from one moment to the next
      expect(b.some((f, i) => f.t && f.t !== a[i]?.t)).toBe(true);
      expect(b.some((f) => /scale\(/.test(f.t))).toBe(true);
    });

    test('before Cosmos: the painted ball and its old hop stay', async ({ page }) => {
      await home(page, vp, 'member');
      const a = await figures(page);
      expect(a.length).toBeGreaterThan(0);
      expect(a.every((f) => f.idle === 'hop' && f.hood !== '1')).toBe(true);
    });

    test('reduced motion: the kororins stay still', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await home(page, vp, 'cosmos');
      await page.waitForTimeout(800);
      const a = await figures(page);
      expect(a.length).toBeGreaterThan(0);
      expect(a.every((f) => !f.t)).toBe(true);
    });
  });
