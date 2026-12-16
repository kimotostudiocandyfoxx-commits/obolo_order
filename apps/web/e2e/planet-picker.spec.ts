import { expect, test, type Page } from '@playwright/test';

/**
 * The sky planet picker (client 2026-12-16, /lab/planet-picker): the planet painted in the home's sky is a button; it
 * opens the ring of nine planets on the home's own planet; a swipe turns the ring with the finger and it settles on a
 * planet; 〔ここへ行く〕 warps there; a planet the story has not opened shows 「まだ行けない」 and no button; a tap
 * outside closes it. Behaviour only (no picture compared).
 */
const SIZES = [
  ['iPhone SE', { width: 375, height: 667 }],
  ['iPhone 15', { width: 393, height: 852 }],
  ['iPad', { width: 820, height: 1180 }],
  ['iPad landscape', { width: 1180, height: 820 }],
] as const;

async function swipe(page: Page, from: number, to: number, y: number, ms: number) {
  await page.mouse.move(from, y);
  await page.mouse.down();
  const steps = Math.max(4, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from + ((to - from) * i) / steps, y);
    await page.waitForTimeout(ms / steps);
  }
  await page.mouse.up();
}

for (const [name, viewport] of SIZES)
  test(`planet picker on ${name}: open from the sky, swipe, settle, go`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => localStorage.setItem('obolo.skyPicker.seen', '1'));
    await page.goto('/lab/planet-picker?p=saturn');
    const sky = page.getByTestId('sky-planet');
    await expect(sky).toBeVisible({ timeout: 60_000 });
    // the tap area: on the screen and at least 44 px
    const sb = (await sky.boundingBox())!;
    expect(sb.width).toBeGreaterThanOrEqual(44);
    expect(sb.x + sb.width / 2).toBeGreaterThan(0);
    expect(sb.y + sb.height / 2).toBeGreaterThan(0);
    await sky.click({ position: { x: Math.min(sb.width / 2, Math.max(8, -sb.x + 20)), y: sb.height / 2 }, force: true });

    const picker = page.getByTestId('planet-picker');
    await expect(picker).toBeVisible();
    // it opens on the home's own planet: no button to go where you are
    await expect(picker).toHaveAttribute('data-planet', 'saturn');
    await expect(page.getByTestId('picker-name')).toHaveText('土星');
    await expect(page.getByTestId('picker-reason')).toHaveText('いま、ここにいるよ');
    await expect(page.getByTestId('picker-go')).toHaveCount(0);
    await page.waitForTimeout(700);

    // the centred planet sits in the middle, a neighbour peeks at each side
    const mid = viewport.width / 2;
    const centre = (await page.getByTestId('picker-planet-saturn').boundingBox())!;
    expect(Math.abs(centre.x + centre.width / 2 - mid)).toBeLessThan(6);
    const left = (await page.getByTestId('picker-planet-jupiter').boundingBox())!;
    const right = (await page.getByTestId('picker-planet-uranus').boundingBox())!;
    expect(left.x + left.width / 2).toBeLessThan(mid);
    expect(right.x + right.width / 2).toBeGreaterThan(mid);
    expect(left.width).toBeLessThan(centre.width * 0.7);

    // a slow drag follows the finger; let go a little past half → the next planet (天王星)
    const y = centre.y + centre.height / 2;
    const step = right.x + right.width / 2 - mid;
    await swipe(page, mid + step * 0.3, mid - step * 0.3, y, 500);
    await expect(picker).toHaveAttribute('data-planet', 'uranus', { timeout: 4000 });
    await expect(page.getByTestId('picker-name')).toHaveText('天王星');
    await page.waitForTimeout(900);
    const settled = (await page.getByTestId('picker-planet-uranus').boundingBox())!;
    expect(Math.abs(settled.x + settled.width / 2 - mid)).toBeLessThan(6);

    // dragged back the other way past half: 土星 again
    await swipe(page, mid - step * 0.3, mid + step * 0.3, y, 300);
    await expect(picker).toHaveAttribute('data-planet', 'saturn', { timeout: 4000 });

    // the ring wraps: left of the Moon is 冥王星 (five planets left of 土星 is the Moon, one more wraps)
    for (const want of ['jupiter', 'mars', 'venus', 'mercury', 'moon', 'pluto']) {
      await page.waitForTimeout(500);
      await swipe(page, mid - step * 0.3, mid + step * 0.3, y, 300);
      await expect(picker).toHaveAttribute('data-planet', want, { timeout: 4000 });
    }
    await expect(page.getByTestId('picker-reason')).toHaveText('新しい作品が1つ');

    // 〔ここへ行く〕 → the warp → the place (the lab's home becomes that planet's)
    await page.waitForTimeout(600);
    // (the button breathes: never "stable" for the click's own wait)
    await page.getByTestId('picker-go').click({ force: true });
    await expect(page.getByTestId('picker-warp')).toBeVisible();
    await expect(page.getByTestId('picker-lab')).toHaveAttribute('data-home', 'pluto', { timeout: 8000 });
    await expect(picker).toHaveCount(0);
  });

test('planet picker: a planet the story has not opened is a silhouette with no button; a tap outside closes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('obolo.skyPicker.seen', '1'));
  await page.goto('/lab/planet-picker?p=saturn&open=saturn,jupiter&auto=1');
  const picker = page.getByTestId('planet-picker');
  await expect(picker).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(700);
  await expect(page.getByTestId('picker-planet-uranus')).toHaveAttribute('data-shut', '1');
  await expect(page.getByTestId('picker-planet-jupiter')).toHaveAttribute('data-shut', '0');
  // tap the neighbour (天王星): it comes to the centre, locked
  const u = (await page.getByTestId('picker-planet-uranus').boundingBox())!;
  await page.mouse.click(Math.min(385, u.x + u.width / 2), u.y + u.height / 2);
  await expect(picker).toHaveAttribute('data-planet', 'uranus', { timeout: 4000 });
  await expect(picker).toHaveAttribute('data-locked', '1');
  await expect(page.getByTestId('picker-reason')).toHaveText('まだ行けない');
  await expect(page.getByTestId('picker-go')).toHaveCount(0);
  // outside the planets (the top of the screen): closes
  await page.waitForTimeout(600);
  await page.mouse.click(195, 30);
  await expect(picker).toHaveCount(0, { timeout: 4000 });
  await expect(page.getByTestId('sky-planet')).toBeVisible();
});

test('planet picker: the first visit shows the one-line hint once; reduced motion still lands on a planet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/lab/planet-picker?p=saturn');
  await expect(page.getByText('空の星にさわると、旅に出られるよ')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('sky-planet').click({ force: true });
  const picker = page.getByTestId('planet-picker');
  await expect(picker).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(picker).toHaveAttribute('data-planet', 'uranus', { timeout: 4000 });
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0, { timeout: 4000 });
  await expect(page.getByText('空の星にさわると、旅に出られるよ')).toHaveCount(0);
});
