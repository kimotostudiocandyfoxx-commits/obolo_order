import { expect, test } from '@playwright/test';

/**
 * The start look (client 2026-12-14): on Moon Day 2 everyone first wears KIMORIN's hood. In the demo (the lab's
 * synthetic person, apps/web/public/look/p7/demo/kh.webp) on the persona v7 lab page: the camera (Chromium's fake
 * camera), the colour at the water bowl, the making screen (no set toggle, no 8 places), straight to the hood colour —
 * starting in the bowl's colour — the face items laid over as their real painted layers, 決定.
 * Behaviour only (no picture compared): the pictures of this step belong to visual.spec.ts once approved.
 */
test.use({
  permissions: ['camera'],
  launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

for (const [name, viewport] of [
  ['phone', { width: 390, height: 844 }],
  ['tablet', { width: 820, height: 1180 }],
] as const)
  test(`start look on the ${name}: one hood, its colour, a mask laid over, 決定`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/lab/persona7?lookGen=p7&p7Wait=3');
    // the first visit's consent (it comes up a moment after the page)
    await page
      .getByText('同意してはじめる')
      .click({ timeout: 20_000 })
      .catch(() => undefined);
    const shutter = page.getByTestId('gacha-shutter');
    await expect(shutter).toBeEnabled({ timeout: 60_000 });
    await shutter.click();
    await page.getByText('これでいい').click();
    await page.getByTestId('gacha-orb-blue').click();

    // the making: KIMORIN's hood waiting, never the 8 places or the set toggle
    await expect(page.getByTestId('p7-start-making')).toBeVisible();
    await expect(page.getByTestId('p7-card-wait')).toHaveCount(0);
    await expect(page.getByTestId('p7-sets')).toHaveCount(0);

    // straight to the hood colour, already in the bowl's blue
    await expect(page.getByTestId('p7-decide')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('フードの色')).toBeVisible();
    await expect(page.getByTestId('p7-accent-cobalt')).toHaveClass(/border-amber-100/);
    await expect(page.getByTestId('p7-face-veil')).toHaveCount(0);
    await expect(page.getByText('姿を選びなおす')).toHaveCount(0);

    // a mask: its real painted layer, not the light preview shape
    await page.getByTestId('p7-accent-teal').click();
    await page.getByTestId('p7-face-kitsune').click();
    const layer = page.locator('img[data-testid="p7-face-layer"]');
    await expect(layer).toHaveAttribute('src', '/look/p7/face/kh/kitsune.webp');
    await expect(page.locator('svg[data-testid="p7-face-layer"]')).toHaveCount(0);

    await page.getByTestId('p7-decide').click();
    await expect(page.getByTestId('p7-lab-done')).toBeVisible({ timeout: 30_000 });
  });
