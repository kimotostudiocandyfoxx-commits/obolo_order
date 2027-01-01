// QA media for the GLB integration: ride -> stairs -> door -> interior (frames -> mp4 by ffmpeg) and stills of the donut halls.  node glb-media.mjs <baseUrl> <outDir>
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import { execSync } from 'node:child_process';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [base, out] = process.argv.slice(2); mkdirSync(out + '/frames', { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300)));
await page.goto(`${base}/lab.html?manual=1&animal=dog&own=40`); await page.waitForFunction(() => window.__venus && window.__venus.state().riderReady, null, { timeout: 120000 }); await page.waitForTimeout(3000);
let n = 0; const frame = async () => page.screenshot({ path: `${out}/frames/f${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 72 });
await page.evaluate(() => window.__venus.step(1)); await frame();
await page.screenshot({ path: `${out}/g10-ride-start.jpg`, type: 'jpeg', quality: 90 });
await page.evaluate(() => window.__venus.door());
let done = false;
for (let i = 0; i < 160 && !done; i++) { await page.evaluate(() => window.__venus.step(0.2, 10)); await frame(); if (i === 40) await page.screenshot({ path: `${out}/g11-round-booth.jpg`, type: 'jpeg', quality: 90 }); if (i === 62) await page.screenshot({ path: `${out}/g12-stair-foot.jpg`, type: 'jpeg', quality: 90 }); const s = await page.evaluate(() => window.__venus && window.__venus.state()); if (!s) { done = true; break; } if (s.doorDone) done = true; }
await page.screenshot({ path: `${out}/g13-at-door.jpg`, type: 'jpeg', quality: 90 });
await page.waitForFunction(() => window.__venusIn, null, { timeout: 20000 }).catch(() => console.log('no interior'));
for (let k = 0; k < 24; k++) { await page.evaluate((f) => { window.__venusIn.focus(f); window.__venusIn.step(0.15); }, k * 1.5); await frame(); if (k === 0) await page.screenshot({ path: `${out}/g14-inside.jpg`, type: 'jpeg', quality: 90 }); }
await page.screenshot({ path: `${out}/g15-inside-high.jpg`, type: 'jpeg', quality: 90 });
execSync(`ffmpeg -y -loglevel error -framerate 10 -i ${out}/frames/f%04d.jpg -c:v libx264 -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" ${out}/venus-glb-ride-stairs-door-interior.mp4`);
console.log('frames', n); await browser.close();
