// QA: drive the lab in manual time and take pictures:  node shots.mjs <w> <h> <dsf> <outdir> '<url>' '<json script>'
//  script = [{step:1.5},{call:'run'},{shot:'a.jpg'},{call:'lane',args:[1]},{wait:200},{log:'state'}...]   (calls window.__saturn[call](...args))
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [w, h, dsf, out, url, script] = process.argv.slice(2); const API = process.env.API || '__saturn'; /* API=__saturnIn for the house interior */ mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 400))); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type().toUpperCase() + ' ' + m.text().slice(0, 240)); });
await page.goto(url); await page.waitForFunction((a) => window[a], API, { timeout: 90000 });
for (const s of JSON.parse(script)) {
  if (s.wait) await page.waitForTimeout(s.wait);
  if (s.waitRider) await page.waitForFunction(() => window.__saturn.state().riderReady, null, { timeout: 120000 }).catch(() => console.log('rider timeout'));
  if (s.waitIn) await page.waitForFunction((n) => window[n].state().ready, API, { timeout: 60000 });
  if (s.eval) console.log('eval', JSON.stringify(await page.evaluate(s.eval)));
  if (s.step) await page.evaluate(([n, a, b]) => window[n].step(a, b), [API, s.step, s.hz ?? 60]);
  if (s.until) for (let i = 0; i < (s.max ?? 400) && !(await page.evaluate(s.until)); i++) await page.evaluate(([n, a]) => window[n].step(a, 30), [API, s.dt ?? 0.1]); /* {until:'js expression', dt, max}: steps until it is true */
  if (s.call) await page.evaluate(([n, c, a]) => window[n][c](...(a ?? [])), [API, s.call, s.args]);
  if (s.shot) await page.screenshot({ path: `${out}/${s.shot}`, ...(s.shot.endsWith('.jpg') ? { type: 'jpeg', quality: 88 } : {}) });
  if (s.log) console.log(s.log, JSON.stringify(await page.evaluate(([n, k]) => window[n][k](), [API, s.log])));
}
await browser.close();
