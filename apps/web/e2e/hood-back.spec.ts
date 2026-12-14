import { expect, test } from '@playwright/test';

/**
 * client 2026-12-14: the start look's back view. After 決定 in KIMORIN's hood (the demo, the persona v7 lab page), the
 * member's back (Me.lookBack — every ride, the over-the-shoulder shots, the walk to the rocket) is the hood body painted
 * once from behind in the hood colour chosen, never a dark silhouette; the picture is served for every colour.
 */
test.use({
  permissions: ['camera'],
  launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

test('the start look has its own back in the hood colour', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab/persona7?lookGen=p7&p7Wait=3');
  await page
    .getByText('同意してはじめる')
    .click({ timeout: 20_000 })
    .catch(() => undefined);
  const shutter = page.getByTestId('gacha-shutter');
  await expect(shutter).toBeEnabled({ timeout: 60_000 });
  await shutter.click();
  await page.getByText('これでいい').click();
  await page.getByTestId('gacha-orb-blue').click();
  await expect(page.getByTestId('p7-decide')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('p7-accent-teal').click();
  await page.getByTestId('p7-decide').click();
  await expect(page.getByTestId('p7-lab-done')).toBeVisible({ timeout: 30_000 });

  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('obolo.demo.v2') ?? ''), { timeout: 10_000 })
    .toContain('/look/p7/back/kh/teal.webp');
  for (const a of ['auto', 'teal', 'crimson', 'amber', 'emerald', 'cobalt', 'violet', 'rose', 'silver']) {
    const r = await page.request.get(`/look/p7/back/kh/${a}.webp`);
    expect(r.ok(), a).toBe(true);
  }
});
