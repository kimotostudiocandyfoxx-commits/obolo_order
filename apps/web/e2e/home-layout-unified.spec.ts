import { expect, test } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * One home layout on every planet (client 2026-12-16, design/spec/home-layout.md): the seat at the bottom left, the vehicle
 * at the back left, your own mini at one fixed marked spot in the middle front (a tap goes to your own place), the planet
 * in the sky opens the planet picker (〔コスモス後〕), and the home has no sideways slide of its own.
 */
const SIZES = [
  ['iphone-15', { width: 393, height: 852 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;

for (const planet of ['venus', 'saturn', 'mars', 'uranus'] as const)
  for (const [name, vp] of SIZES)
    test(`${planet} on ${name}: seat left, own mini marked in the middle, sky opens the picker, no edge slide`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
      await seedMember(page, 'cosmos');
      await page.setViewportSize(vp);
      await page.goto(`/${planet}`);
      await page.waitForTimeout(3500);
      await passAudioGate(page);
      await expect(page.getByTestId('ac-own-tap')).toBeAttached({ timeout: 30_000 });

      // the seat at the bottom left, the vehicle at the back left
      const centre = async (id: string) => {
        const b = (await page.locator(`[data-testid=${id}]`).first().boundingBox())!;
        return { x: (b.x + b.width / 2) / vp.width, y: (b.y + b.height / 2) / vp.height };
      };
      const seat = await centre('home-object-seat');
      const ride = await centre('home-object-ride');
      expect(seat.x, 'seat x').toBeLessThan(0.45);
      expect(seat.y, 'seat y').toBeGreaterThan(0.68);
      expect(ride.x, 'ride x').toBeLessThan(0.45);
      expect(ride.y, 'ride y').toBeLessThan(0.55);

      // your own mini: in the middle, marked with its ring, and the place's old landmark is not lit
      const own = await centre('ac-own-tap');
      expect(Math.abs(own.x - 0.5), 'own x').toBeLessThan(0.08);
      expect(own.y, 'own y').toBeGreaterThan(0.6);
      await expect(page.getByTestId('ac-own-ring')).toHaveCount(1);
      await expect(page.locator('[data-testid=home-object-mine] [class*=auraRing]').first()).toBeHidden();

      // the sky's planet → the picker (and back)
      await page.getByTestId('sky-planet').click({ force: true });
      await expect(page.getByTestId('planet-picker')).toBeVisible();
      await expect(page.getByTestId('planet-picker')).toHaveAttribute('data-planet', planet);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('planet-picker')).toHaveCount(0);

      // no slide in from the edge moves to another planet (the picker is the one place a swipe goes)
      const url = page.url();
      await page.mouse.move(3, vp.height * 0.4);
      await page.mouse.down();
      await page.mouse.move(160, vp.height * 0.4, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(900);
      expect(page.url()).toBe(url);

      // a tap on your own mini goes to your own place
      await page.getByTestId('ac-own-tap').click({ force: true });
      await expect(page.getByTestId('profile').or(page.getByTestId('theater-back')).first()).toBeVisible({ timeout: 15_000 });
    });
