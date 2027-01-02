// QA: the same five compositions as the goal paintings, iPhone 390x844 dsf 3.  node polish-shots.mjs <baseUrl> <outDir> <prefix>
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [base, out, pre = 'p'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const shot = async (url, steps) => { const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 200))); await page.goto(url); await page.waitForFunction(() => window.__venus && window.__venus.state().riderReady, null, { timeout: 120000 }); await page.waitForTimeout(4000); for (const s of steps) { if (s.call) await page.evaluate(([c, a]) => window.__venus[c](...(a ?? [])), [s.call, s.args]); if (s.step) await page.evaluate((n) => window.__venus.step(n, 10), s.step); if (s.shot) await page.screenshot({ path: `${out}/${pre}-${s.shot}.jpg`, type: 'jpeg', quality: 88 }); } await page.close(); };
const U = `${base}/lab.html?manual=1&animal=dog`;
await shot(U, [{ step: 1 }, { call: 'go', args: [0, 24] }, { step: 2 }, { shot: '1-overview' }, { call: 'cam', args: ['booth'] }, { step: 0.6 }, { shot: '2-bowl-booth-tower' }]);
await shot(`${U}&start=lie`, [{ step: 1 }, { shot: '3-lying' }]);
await shot(U, [{ call: 'go', args: [-13, 40] }, { step: 7 }, { call: 'go', args: [-13, 47] }, { step: 16 }, { shot: '4-oshi-lying' }]);
await shot(U, [{ call: 'go', args: [24, 30] }, { step: 5 }, { shot: '5-floor' }]);
await browser.close();
