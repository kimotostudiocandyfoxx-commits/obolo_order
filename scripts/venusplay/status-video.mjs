// QA video: ride -> cone tower door -> interior -> (new session) ride to a sweets oshi hall and lie in the donut.  node status-video.mjs <baseUrl> <outDir>
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import { execSync } from 'node:child_process';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [base, out] = process.argv.slice(2); mkdirSync(out + '/frames', { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
let n = 0;
const run = async (url, fn) => { const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 200))); await page.goto(url); await page.waitForFunction(() => window.__venus && window.__venus.state().riderReady, null, { timeout: 120000 }); await page.waitForTimeout(3500); const frame = () => page.screenshot({ path: `${out}/frames/f${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 70 }); await fn(page, frame); await page.close(); };
await run(`${base}/lab.html?manual=1&animal=dog&own=40`, async (page, frame) => {
  await page.evaluate(() => window.__venus.step(1)); for (let i = 0; i < 6; i++) { await page.evaluate(() => window.__venus.step(0.3, 10)); await frame(); }
  await page.evaluate(() => window.__venus.door()); let done = false;
  for (let i = 0; i < 170 && !done; i++) { await page.evaluate(() => window.__venus.step(0.2, 10)); await frame(); const s = await page.evaluate(() => window.__venus && window.__venus.state()); if (!s || s.doorDone) done = true; }
  await page.waitForFunction(() => window.__venusIn, null, { timeout: 20000 }).catch(() => console.log('no interior'));
  for (let k = 0; k < 30; k++) { await page.evaluate((f) => { window.__venusIn.focus(f); window.__venusIn.step(0.12); }, k * 1.2); await frame(); }
});
await run(`${base}/lab.html?manual=1&animal=dog`, async (page, frame) => {
  await page.evaluate(() => window.__venus.go(-13, 47)); let lying = false;
  for (let i = 0; i < 140 && !lying; i++) { await page.evaluate(() => window.__venus.step(0.25, 10)); await frame(); const s = await page.evaluate(() => window.__venus.state()); if (s.mode === 'lie' && s.lieK > 0.95) lying = true; }
  for (let i = 0; i < 16; i++) { await page.evaluate(() => window.__venus.step(0.3, 10)); await frame(); }
});
execSync(`ffmpeg -y -loglevel error -framerate 12 -i ${out}/frames/f%04d.jpg -c:v libx264 -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" ${out}/venus-ride-tower-interior-oshi-donut.mp4`);
console.log('frames', n); await browser.close();
