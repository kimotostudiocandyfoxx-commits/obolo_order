import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * The figure generation UX of the profile flow, on the lab page with the core-style figure job (lib/profile/mockFigureApi.ts: same shapes and rules as POST / GET face-photo).
 * Needs a running web app (E2E_BASE=http://localhost:3873 ... pnpm exec playwright test e2e/profile-generation.spec.ts). iPhone portrait 390x844.
 *   SHOTS=/dir   also writes stills (waiting / failure / retry / success);   PW_VIDEO=1   records a video of every test (test-results)
 * The design, in one place (design/spec/moon-core/PROFILE-FLOW.md, "Generation wait UX"): one waiting picture, nothing pressable; one failure picture with ONE button; a reload resumes from the core's job.
 */
const VP = { width: Number(process.env.VP_W) || 390, height: Number(process.env.VP_H) || 844 }; // VP_W / VP_H: 360x780, 430x932, 820x1180 (iPad portrait) for the extra checks
test.use({ viewport: VP, ...(process.env.PW_VIDEO ? { video: { mode: 'on' as const, size: VP } } : {}) });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const url = (gen: string, ms: number) => `/lab/profile?mode=photo&figureapi=1&gen=${gen}&genms=${ms}&birth=1990-05&now=2026-12-22&chrome=0&notes=0`;

async function toColourStep(page: Page, gen: string, ms: number) {
  await page.goto(url(gen, ms), { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.fill('[data-name]', 'ゆうき'); await page.click('[data-cta=next]');
  await page.selectOption('select[data-birth=とし]', '1990'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]');
  await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]');
  await page.setInputFiles('[data-input-camera]', { name: 'p.png', mimeType: 'image/png', buffer: PNG });
  await page.click('[data-cta=next]'); // photo > animal
  await page.waitForSelector('[data-step=ears]'); await page.click('[data-cta=next]'); // animal confirmed: the generation starts
  await page.waitForSelector('[data-step=colour]');
}
const phase = (page: Page) => page.locator('[data-profile-flow]').getAttribute('data-figure-phase');
/** the waiting picture: shell animation, one disabled line, nothing else that can be pressed */
async function expectWaiting(page: Page) {
  await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-figure-phase', 'pending');
  await expect(page.locator('[data-shell-stage=generating]')).toBeVisible();
  const wait = page.locator('[data-cta=wait]');
  await expect(wait).toBeDisabled(); await expect(wait).toHaveText('つくっているよ');
  for (const sel of ['[data-retry]', '[data-cta=next]', '[data-cta=create]', '[data-back]']) await expect(page.locator(sel)).toHaveCount(0);
}
const starts = (page: Page) => page.evaluate(() => (window as unknown as { __figureStarts?: { key: string | null; started: boolean }[] }).__figureStarts ?? []);

test('slow success: one waiting picture, then the colour step opens, confirm, done', async ({ page }) => {
  await toColourStep(page, 'slow', 7000);
  await expectWaiting(page); await shot(page, '1-waiting');
  // the colour step cannot be left while waiting, however it is poked
  await page.keyboard.press('Enter'); await expect(page.locator('[data-step=colour]')).toBeVisible();
  await page.waitForTimeout(3000); await expectWaiting(page); await shot(page, '1b-waiting-later');
  await expect(page.locator('[data-cta=next]')).toBeEnabled({ timeout: 15000 });
  expect(await phase(page)).toBe('ready'); await page.waitForTimeout(2800); await shot(page, '2-ready');
  await page.click('[data-cta=next]');
  await expect(page.locator('[data-step=confirm]')).toBeVisible();
  const create = page.locator('[data-cta=create]'); await expect(create).toBeEnabled(); await shot(page, '3-confirm');
  await create.click(); await expect(page.locator('[data-done]')).toBeVisible(); await page.waitForTimeout(800); await shot(page, '4-done');
  expect((await starts(page)).filter((s) => s.started)).toHaveLength(1);
});

test('failure then retry: one screen, one button, a NEW job with a fresh key, then success', async ({ page }) => {
  await toColourStep(page, 'fail', 3000);
  await expectWaiting(page);
  await expect(page.locator('[data-fail]')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('[data-fail-text]')).toHaveText('うまく つくれなかったよ');
  await expect(page.locator('[data-fail-text]')).toHaveAttribute('data-fail-text', 'other');
  // exactly one button on the whole screen, and none of the colour / next / back controls
  await expect(page.locator('button:visible')).toHaveCount(1);
  await expect(page.locator('[data-retry]')).toHaveText('もういちど');
  for (const sel of ['[data-cta]', '[data-back]', '[data-robe]', '[data-colour-item]']) await expect(page.locator(sel)).toHaveCount(0);
  await shot(page, '5-failure');
  await page.click('[data-retry]');
  await expect(page.locator('[data-fail]')).toHaveCount(0);
  await expectWaiting(page); await shot(page, '6-retry-waiting');
  await expect(page.locator('[data-cta=next]')).toBeEnabled({ timeout: 15000 });
  const s = await starts(page);
  expect(s).toHaveLength(2); expect(s.every((x) => x.started)).toBe(true); expect(new Set(s.map((x) => x.key)).size).toBe(2); // two real jobs, two different Idempotency-Keys
  await shot(page, '7-retry-success');
  await page.click('[data-cta=next]'); await expect(page.locator('[data-cta=create]')).toBeEnabled();
});

test('photo unusable (bad_photo) gets its own sentence, still one button', async ({ page }) => {
  await toColourStep(page, 'failphoto', 3000);
  await expect(page.locator('[data-fail-text]')).toHaveText('しゃしんが うまく よめなかったよ', { timeout: 15000 });
  await expect(page.locator('button:visible')).toHaveCount(1);
  await shot(page, '5b-failure-photo');
});

test('reload during generation resumes the waiting picture from the job (no restart, no stale buttons), then finishes', async ({ page }) => {
  await toColourStep(page, 'slow', 14000);
  await expectWaiting(page);
  await page.waitForTimeout(2500);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('[data-step=colour]')).toBeVisible();
  await expectWaiting(page); await shot(page, '8-reload-resumed');
  expect(await page.locator('[data-name]').count()).toBe(0); // not the beginning of the flow
  await expect(page.locator('[data-cta=next]')).toBeEnabled({ timeout: 20000 });
  await page.click('[data-cta=next]'); await expect(page.locator('[data-step=confirm]')).toBeVisible();
  await expect(page.locator('[data-cta=create]')).toBeEnabled();
});

test('reload after a failure shows the failure screen; its one button starts over at the photo (the picture is gone)', async ({ page }) => {
  await toColourStep(page, 'fail', 2500);
  await expect(page.locator('[data-fail]')).toBeVisible({ timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('[data-fail]')).toBeVisible();
  await expect(page.locator('button:visible')).toHaveCount(1);
  await page.click('[data-retry]');
  await expect(page.locator('[data-step=face]')).toBeVisible(); // the photo step: take a new picture
  await expect(page.locator('[data-photo-consent-card]')).toBeVisible();
});
