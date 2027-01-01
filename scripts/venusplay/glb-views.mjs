// QA: front / side / back / 3-4 stills of one Venus GLB.  node glb-views.mjs <baseUrl> <kind> <outDir> [glbyaw]
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [base, kind, out, yaw = ''] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 200)));
await page.goto(`${base}/lab.html?m=${kind}${yaw ? `&glbyaw=${kind}:${yaw}` : ''}`); await page.waitForFunction(() => window.__glb && window.__glb.ready, null, { timeout: 60000 });
console.log(kind, JSON.stringify(await page.evaluate(() => ({ size: window.__glb.size, tris: window.__glb.tris }))));
for (const [n, a] of [['front', 0], ['three', 0.8], ['side', Math.PI / 2], ['back', Math.PI]]) { await page.evaluate((x) => window.__glb.cam(x, 0.12, 26), a); await page.screenshot({ path: `${out}/${kind}-${n}.jpg`, type: 'jpeg', quality: 80 }); }
await browser.close();
