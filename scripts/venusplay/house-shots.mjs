// QA: ride to the house door, go inside (archive of past programmes), climb, open one in the radio player, come out. node house-shots.mjs <baseUrl> <outDir>
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [base, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300)));
const st = (n) => page.evaluate((a) => JSON.stringify(window[a].state()), n);
await page.goto(`${base}/lab.html?manual=1&animal=dog&own=40`); await page.waitForFunction(() => window.__venus && window.__venus.state().riderReady);
await page.evaluate(() => window.__venus.door()); 
for (const t of [2.5, 3.0, 4.0]) { await page.evaluate((s) => window.__venus.step(s), t); await page.screenshot({ path: `${out}/v13${[2.5, 3.0, 4.0].indexOf(t)}-door-approach.jpg`, type: 'jpeg', quality: 88 }); console.log('state', await st('__venus')); }
for (let i = 0; i < 20; i++) { const ok = await page.evaluate(() => { if (!window.__venus) return false; window.__venus.step(2); return true; }).catch(() => false); if (!ok) break; if (i === 4) await page.screenshot({ path: out + '/v133-door-walking-round.jpg', type: 'jpeg', quality: 88 }); }
await page.waitForFunction(() => window.__venusIn, null, { timeout: 20000 }).catch(() => console.log('no interior'));
await page.evaluate(() => window.__venusIn.step(0.5)); await page.screenshot({ path: `${out}/v140-inside-newest.jpg`, type: 'jpeg', quality: 88 }); console.log('in', await st('__venusIn'));
await page.evaluate(() => { window.__venusIn.focus(14); }); await page.screenshot({ path: `${out}/v141-inside-climbed.jpg`, type: 'jpeg', quality: 88 });
await page.evaluate(() => { window.__venusIn.focus(33); }); await page.screenshot({ path: `${out}/v142-inside-higher.jpg`, type: 'jpeg', quality: 88 }); console.log('stats', JSON.stringify(await page.evaluate(() => window.__venusIn.stats())));
await page.tap('[data-testid=open]'); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/v143-inside-open-player.jpg`, type: 'jpeg', quality: 88 });
await page.tap('button[aria-label="もどる"]'); await page.waitForTimeout(200); await page.tap('[data-testid=out]'); await page.waitForFunction(() => window.__venus && window.__venus.state().riderReady, null, { timeout: 30000 });
await page.evaluate(() => window.__venus.step(1)); console.log('out', await st('__venus')); await page.screenshot({ path: `${out}/v150-back-at-door.jpg`, type: 'jpeg', quality: 88 });
await browser.close();
