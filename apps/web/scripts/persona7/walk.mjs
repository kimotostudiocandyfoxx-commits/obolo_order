// Persona v7 at the Moon Day 2 profile step, walked and recorded (client 2026-12-13): a SYNTHETIC face fed to the
// camera (Chromium's fake camera playing a .y4m made from design/style-ac/personas/people — never a real person),
// /lab/persona7 on a phone-sized screen, the demo API in generation 'p7'.
//   node scripts/persona7/walk.mjs <base url> <face.y4m> <out dir>
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

// the machine's own Playwright (require resolves it from anywhere; an ESM import does not)
const { chromium } = createRequire(import.meta.url)('playwright');

const [base = 'http://127.0.0.1:3077', y4m, out = 'walk'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`, '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, recordVideo: { dir: out, size: { width: 390, height: 844 } }, permissions: ['camera'] });
const page = await ctx.newPage();
const shot = (n) => page.screenshot({ path: join(out, `${n}.png`) });
const pause = (ms) => page.waitForTimeout(ms);
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
page.on('pageerror', (e) => log('pageerror', String(e).slice(0, 200)));

await page.goto(`${base}/lab/persona7?lookGen=p7`, { waitUntil: 'networkidle' });
// the first-time consent (terms) as any new member sees it
const agree = page.getByText('同意してはじめる');
if (await agree.waitFor({ timeout: 15000 }).then(() => true, () => false)) {
  await pause(1200);
  await agree.click();
  await agree.waitFor({ state: 'detached', timeout: 15000 }).catch(() => undefined);
}
// 1. the face on the water
await page.getByTestId('gacha-shutter').waitFor({ timeout: 30000 });
await page.waitForFunction(() => !document.querySelector('[data-testid="gacha-shutter"]')?.hasAttribute('disabled'), null, { timeout: 30000 });
await pause(1800);
await shot('01-camera');
await page.getByTestId('gacha-shutter').click();
await pause(1200);
await shot('02-shot');
await page.getByText('これでいい').click();
log('photo taken');
// 2. the image colour (the aura; separate from the outfit accent)
await page.locator('[data-testid^="gacha-orb-"]').first().waitFor();
await pause(1500);
await page.getByTestId('gacha-orb-violet').click().catch(() => page.locator('[data-testid^="gacha-orb-"]').nth(5).click());
// 3. the 8 being painted, landing one by one
await page.getByTestId('p7-studio').waitFor({ timeout: 15000 });
await pause(2500);
await shot('03-making');
await page.waitForFunction(() => document.querySelectorAll('[data-testid="p7-card"]').length >= 4, null, { timeout: 60000 });
await shot('04-half');
await page.waitForFunction(() => document.querySelectorAll('[data-testid="p7-card"]').length === 8, null, { timeout: 60000 });
await pause(1500);
await shot('05-eight');
log('8 personas');
// the set toggle: the other set, then back
await page.getByTestId('p7-set-cool').click();
// (a persona the gate left out stays out: 7 or 8)
await page.waitForFunction(() => document.querySelectorAll('[data-testid="p7-card"]').length >= 7 && !document.querySelector('[data-testid="p7-progress"]')?.textContent?.includes('/'), null, { timeout: 60000 });
await pause(1200);
await shot('06-cool');
await page.getByTestId('p7-set-pretty').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid="p7-card"]').length === 8, null, { timeout: 60000 });
await pause(800);
// 4. one picked, looked at big, the next one, back
await page.getByTestId('p7-card').nth(1).click();
await pause(1500);
await shot('07-pick');
await page.getByLabel('次の姿').click();
await pause(1200);
await page.getByLabel('前の姿').click();
await pause(1000);
await page.getByTestId('p7-this').click();
// 5. the accent, live
for (const a of ['teal', 'crimson', 'amber', 'violet', 'silver']) {
  await page.getByTestId(`p7-accent-${a}`).click();
  await pause(900);
}
await page.getByTestId('p7-accent-teal').click();
await pause(800);
await shot('08-accent');
// 6. a face item, previewed
for (const f of ['shades', 'cloth', 'kitsune', 'venice']) {
  await page.getByTestId(`p7-face-${f}`).click();
  await pause(1100);
}
await shot('09-face');
await page.getByTestId('p7-face-none').click();
await pause(700);
// 7. 決定
await page.getByTestId('p7-decide').click();
log('decided');
await page.getByTestId('gacha-reveal').waitFor({ timeout: 60000 });
await pause(1500);
await shot('10-reveal');
await page.getByTestId('p7-lab-done').waitFor({ timeout: 20000 });
await pause(2000);
await shot('11-done');
const video = page.video();
await ctx.close();
await browser.close();
const p = await video.path();
renameSync(p, join(out, 'persona7-day2.webm'));
log('video', join(out, 'persona7-day2.webm'), readdirSync(out).length, 'files');
