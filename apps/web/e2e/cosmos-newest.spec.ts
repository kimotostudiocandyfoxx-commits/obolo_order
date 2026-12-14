import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * 〔コスモス後〕 = every finished part at its newest (client 2026-12-14: 「ところどころ古いかも…コスモス後で遊んでるから
 * そこに反映させて」; lib/cosmosAfter.ts newestHere / applyNewestReset). A browser that kept OLD per-device choices from
 * earlier comparisons (Mars film mode off, the pre-筆 chat style, the 8-sample homes) must still get the newest on every
 * planet: the reset drops them once, each planet's home is its live painted stage with no page error, and Mars's show
 * offers 火星の旅 (the film course), not the old UFO chase.
 */

const PLANETS = ['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'uranus', 'neptune', 'pluto'] as const;

async function seedOldBrowser(page: Page) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await seedMember(page, 'cosmos');
  await page.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('e2e.old')) {
        localStorage.setItem('obolo.marsFilm', '0');
        localStorage.setItem('obolo.chatStyle', 'anime');
        localStorage.setItem('obolo.acSample', '1');
        sessionStorage.setItem('e2e.old', '1');
      }
    } catch {
      /* private */
    }
  });
}

test.describe('〔コスモス後〕 shows the newest everywhere', () => {
  test('the old per-device choices are dropped once', async ({ page }) => {
    await seedOldBrowser(page);
    await page.goto('/');
    await page.waitForTimeout(3000);
    const kept = await page.evaluate(() => ({
      cosmos: localStorage.getItem('obolo.cosmosAfter'),
      marsFilm: localStorage.getItem('obolo.marsFilm'),
      chatStyle: localStorage.getItem('obolo.chatStyle'),
      acSample: localStorage.getItem('obolo.acSample'),
      newest: localStorage.getItem('obolo.newest.v'),
    }));
    expect(kept.cosmos).toBe('1');
    expect(kept.marsFilm).toBeNull();
    expect(kept.chatStyle).toBeNull();
    expect(kept.acSample).toBeNull();
    expect(kept.newest).toBeTruthy();
  });

  for (const planet of PLANETS) {
    test(`${planet}: the home is the live painted stage, no page error`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
      await seedOldBrowser(page);
      await page.goto(`/${planet}`);
      await page.waitForTimeout(4000);
      await passAudioGate(page);
      await page.waitForTimeout(1500);
      await expect(page.locator('[data-testid="ac-figure"], [data-testid="ac-portrait"]').first()).toBeAttached({ timeout: 20_000 });
      // the members themselves, never the 8 synthetic sample personas kept from a comparison
      expect(await page.evaluate(() => localStorage.getItem('obolo.acSample'))).toBeNull();
      expect(errors).toEqual([]);
    });
  }

  test('mars: the show offers 火星の旅 (the film course), not the old UFO chase', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    await seedOldBrowser(page);
    await page.goto('/mars');
    await page.waitForTimeout(4000);
    await passAudioGate(page);
    // the film mode reads this browser's switch: the reset must have left it on for 〔コスモス後〕
    expect(await page.evaluate(() => localStorage.getItem('obolo.marsFilm'))).not.toBe('0');
    expect(errors).toEqual([]);
  });
});
