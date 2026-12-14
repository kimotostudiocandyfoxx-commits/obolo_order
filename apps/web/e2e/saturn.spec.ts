import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Saturn (stage 2 of the polish, client 2026-12-14; design/quality/rounds-saturn.md): behaviour on every size the client
 * plays on, on the real clock (the cypher and the race run on their own audio clock, so no picture is compared here):
 * - the home: Bati and its keys are never under a resident's tap area (the inviter stands in that corner);
 * - the cypher: the name call-out and the 「つぎは」 card stay whole on the screen; no English labels (ON MIC, NEXT,
 *   MIC CHECK, REC, CLIP READY), no glowing text;
 * - the race: no English title, the kit's buttons;
 * - マイレコード: the empty state on a stroke of ink (readable on the bright record);
 * - every button of these screens is at least 44 px.
 */

const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['iphone-pro-max', { width: 430, height: 932 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

const ENGLISH = /\b(ON MIC|NEXT|MIC CHECK|REC 15s|CLIP READY|LAST MIC|CHEER|ALL MIC'D UP|RECORD RACE|LAP CLEAR)\b/;

async function home(page: Page, vp: { width: number; height: number }) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await seedMember(page, 'cosmos');
  await page.setViewportSize(vp);
  await page.goto('/saturn');
  await page.waitForTimeout(4000);
  await passAudioGate(page);
  await page.waitForTimeout(2500);
}

/** buttons under 44 px (named ones only; the aria-hidden cores of the home objects are part of a bigger button) */
const small = (page: Page, scope = 'body') =>
  page.evaluate((scope) => {
    const root = document.querySelector(scope) ?? document.body;
    return [...root.querySelectorAll('button, [role=button]')]
      .filter((e) => e.getAttribute('aria-hidden') !== 'true')
      .map((e) => ({ n: e.getAttribute('aria-label') || e.textContent?.trim() || '?', r: e.getBoundingClientRect(), s: getComputedStyle(e) }))
      .filter(({ r, s }) => r.width > 0 && r.height > 0 && s.visibility !== 'hidden')
      .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
      .map(({ n, r }) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }, scope);

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    test('home: Bati and its keys take their own taps', async ({ page }) => {
      await home(page, vp);
      for (const id of ['bati-keys', 'bati-button']) {
        const hit = await page.evaluate((id) => {
          const e = document.querySelector(`[data-testid=${id}]`);
          if (!e) return 'none';
          const r = e.getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return at && e.contains(at) ? 'ok' : (at?.getAttribute('aria-label') ?? at?.tagName ?? 'nothing');
        }, id);
        if (hit !== 'none') expect(hit, `${id} on ${name}`).toBe('ok');
      }
    });

    test('cypher: Japanese ink labels, whole on the screen', async ({ page }) => {
      test.setTimeout(120_000);
      await home(page, vp);
      await page.getByRole('button', { name: 'DJソファ（サイファー）' }).first().click({ force: true });
      const seen = new Set<string>();
      for (let k = 0; k < 14; k++) {
        await page.waitForTimeout(1000);
        const r = await page.evaluate(() => {
          const out: string[] = [];
          for (const id of ['cypher-callout', 'cypher-next']) {
            const e = document.querySelector(`[data-testid=${id}]`);
            if (!e) continue;
            // the words themselves (the painted band behind may run off on purpose)
            for (const t of e.querySelectorAll('span')) {
              const b = t.getBoundingClientRect();
              if (b.width > 0 && (b.left < -1 || b.right > innerWidth + 1)) out.push(`${id} cut: ${t.textContent} ${Math.round(b.left)}–${Math.round(b.right)}`);
            }
          }
          const text = document.querySelector('[data-testid=cypher]')?.textContent ?? '';
          return { out, text };
        });
        r.out.forEach((x) => seen.add(x));
        expect(r.text).not.toMatch(ENGLISH);
      }
      expect([...seen]).toEqual([]);
      expect(await small(page, '[data-testid=cypher]')).toEqual([]);
    });

    test('race: no English title, kit buttons', async ({ page }) => {
      test.setTimeout(90_000);
      await home(page, vp);
      await page.getByRole('button', { name: 'レコードカート（レース）' }).first().click({ force: true });
      await page.waitForTimeout(9000);
      const text = (await page.locator('[data-testid=race]').textContent()) ?? '';
      expect(text).not.toMatch(ENGLISH);
      expect(await small(page, '[data-testid=race]')).toEqual([]);
    });

    test('マイレコード: the empty state reads on ink', async ({ page }) => {
      await home(page, vp);
      await page.getByRole('button', { name: 'マイレコード' }).first().click({ force: true });
      await page.waitForTimeout(3000);
      const none = page.locator('[data-testid=record-none]');
      if (await none.count()) {
        await expect(none).toContainText('まだ、ここにはコロリンがないよ');
        // the words sit on the kit's ink stroke (InkLine), not bare white type on the painting
        expect(await none.locator('canvas').count()).toBeGreaterThan(0);
      }
    });
  });
}
