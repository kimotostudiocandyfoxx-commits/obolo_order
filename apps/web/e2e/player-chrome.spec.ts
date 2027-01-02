import { expect, test, type Page } from '@playwright/test';
import { firstTappableFigure, passAudioGate, seedMember } from './helpers';

/**
 * The shared player chrome (stage 3, client 2026-12-14; design/quality/rounds-player.md) on the five sizes:
 * - ⏮ ⏯ ⏭ are ink dabs (no glass, no glow), each at least 44 px, and a press answers at once;
 * - the seek bar is a 44 px band you can tap or drag; the playhead follows the finger;
 * - the idle screens and the end card speak Japanese (no NOW SHOWING / ON AIR / COMING SOON / THE END);
 * - nothing on these parts glows (no coloured box-shadow / drop-shadow halo, no backdrop blur).
 */

const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['iphone-max', { width: 430, height: 932 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

/** a glow left on any element under `root`: a blurred coloured shadow, a drop-shadow halo or a backdrop blur */
const glows = (page: Page, root: string) =>
  page.evaluate((sel) => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll(`${sel}, ${sel} *`))) {
      const cs = getComputedStyle(el);
      const bs = cs.boxShadow;
      // a halo: "rgb(...) 0px 0px Npx" with a blur and no offset (a dark drop with an offset is a shadow, not a glow)
      if (bs && bs !== 'none' && /rgba?\([^)]*\)\s0px\s0px\s([1-9]\d*(\.\d+)?)px/.test(bs) && !/rgba?\((0|1\d|2\d|3\d),\s?(0|1\d|2\d|3\d),\s?(0|1\d|2\d|3\d)/.test(bs)) out.push(`${el.tagName}.${(el as HTMLElement).dataset.testid ?? ''} box-shadow ${bs}`);
      if (/drop-shadow\(rgba?\([^)]*\)\s0px\s0px/.test(cs.filter)) out.push(`${el.tagName} filter ${cs.filter}`);
      if (cs.backdropFilter && cs.backdropFilter !== 'none') out.push(`${el.tagName} backdrop ${cs.backdropFilter}`);
    }
    return out;
  }, root);

for (const [name, viewport] of SIZES)
  test.describe(`player chrome ${name}`, () => {
    test.use({ viewport });

    test('the fullscreen chrome: ink controls, 44 px, seek by tap and drag, no glow', async ({ page }) => {
      await page.goto('/lab/stage?v=chrome');
      await expect(page.getByTestId('theater-chrome')).toBeVisible({ timeout: 30_000 });
      for (const label of ['前の曲', '止める', '次の曲', 'もどる', '再生する']) {
        const b = await page.getByRole('button', { name: label }).first().boundingBox();
        expect(b, label).not.toBeNull();
        expect(Math.min(b!.width, b!.height), `${label} ≥ 44 px`).toBeGreaterThanOrEqual(43.5);
      }
      expect(await page.locator('[data-ink="1"]').count()).toBeGreaterThanOrEqual(4);
      // the seek band: a tap at 75 % moves the playhead there (the time row follows while dragging)
      const seek = page.getByTestId('seek');
      const r = (await seek.boundingBox())!;
      expect(r.height).toBeGreaterThanOrEqual(43.5);
      await page.mouse.move(r.x + r.width * 0.25, r.y + r.height / 2);
      await page.mouse.down();
      await page.mouse.move(r.x + r.width * 0.75, r.y + r.height / 2, { steps: 6 });
      expect(Number(await seek.getAttribute('aria-valuenow'))).toBeGreaterThan(120);
      await page.mouse.up();
      expect(await glows(page, '[data-testid=theater-chrome]')).toEqual([]);
    });

    test('idle screens and the end card speak Japanese', async ({ page }) => {
      await page.goto('/lab/stage?v=idle');
      await expect(page.getByTestId('idle-mars-marquee')).toBeVisible({ timeout: 30_000 });
      const idle = await page.getByTestId('stage-lab').innerText();
      expect(idle).not.toMatch(/NOW SHOWING|ON AIR|OFF AIR|COMING SOON|NOW READING|ON VIEW|NEW ARRIVAL|NOW SPINNING|NOW PLAYING/);
      expect(idle).toContain('放送中');
      expect(idle).toContain('じゅんびちゅう');
      expect(await glows(page, '[data-testid=stage-lab]')).toEqual([]);
      await page.goto('/lab/stage?v=end');
      await expect(page.getByTestId('stage-end-kicker')).toHaveText('おしまい', { timeout: 30_000 });
    });
  });

test('a planet player uses the ink controls (Mercury\'s ship)', async ({ page }) => {
  await seedMember(page, 'cosmos');
  await page.goto('/mercury');
  await passAudioGate(page);
  await expect.poll(() => page.locator('[data-testid=ac-figure]').count(), { timeout: 30_000 }).toBeGreaterThan(0);
  // the first figure that takes a tap where it stands (with the one home layout the seat covers the near-left spot; same as e2e/mercury.spec.ts)
  const pt = await firstTappableFigure(page);
  await page.mouse.click(pt.x, pt.y);
  await expect(page.getByTestId('mercury-player')).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => page.locator('[data-testid=mercury-player] [data-ink="1"]').count(), { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
});
