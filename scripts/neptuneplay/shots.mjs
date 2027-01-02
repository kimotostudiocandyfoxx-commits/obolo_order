// QA: drive the lab in manual time and take pictures:  node shots.mjs <w> <h> <dsf> <outdir> '<url>' '<json script>'
//  script = [{step:1.5},{call:'run'},{shot:'a.jpg'},{call:'lane',args:[1]},{wait:200},{log:'state'}...]   (calls window.__neptune[call](...args))
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [w, h, dsf, out, url, script] = process.argv.slice(2); const API = process.env.API || '__neptune'; /* API=__neptuneIn for the house interior */ mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 400))); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type().toUpperCase() + ' ' + m.text().slice(0, 240)); });
await page.goto(url); await page.waitForFunction((a) => window[a], API, { timeout: 90000 });
for (const s of JSON.parse(script)) {
  const A = s.api || API; /* api:'__neptuneShell' drives the seashell console */
  if (s.wait) await page.waitForTimeout(s.wait);
  if (s.waitRider) await page.waitForFunction(() => window.__neptune.state().riderReady, null, { timeout: 120000 }).catch(() => console.log('rider timeout'));
  if (s.waitIn) await page.waitForFunction((n) => window[n].state().ready, API, { timeout: 60000 });
  if (s.eval) console.log('eval', JSON.stringify(await page.evaluate(s.eval)));
  if (s.click) await page.click(s.click, { timeout: 8000 }).catch((e) => console.log('click failed ' + s.click + ' ' + String(e.message).slice(0, 80)));
  if (s.tap) await page.touchscreen.tap(s.tap[0], s.tap[1]);
  if (s.tapEval) { const xy = await page.evaluate(s.tapEval); if (xy) await page.touchscreen.tap(xy[0], xy[1]); else console.log('tapEval: no point'); }
  if (s.drag) { const [x0, y0, x1, y1] = s.drag; await page.mouse.move(x0, y0); await page.mouse.down(); for (let k = 1; k <= 6; k++) await page.mouse.move(x0 + ((x1 - x0) * k) / 6, y0 + ((y1 - y0) * k) / 6); await page.mouse.up(); }
  if (s.key) { await page.keyboard.down(s.key); if (s.stepWhile) await page.evaluate(([n, a]) => window[n].step(a, 30), [A, s.stepWhile]); else await page.waitForTimeout(s.hold ?? 350); await page.keyboard.up(s.key); if (s.stepWhile) await page.evaluate(([n]) => window[n].step(0.1, 30), [A]); }
  if (s.step) await page.evaluate(([n, a, b]) => window[n].step(a, b), [A, s.step, s.hz ?? 60]);
  if (s.call) await page.evaluate(([n, c, a]) => window[n][c](...(a ?? [])), [A, s.call, s.args]);
  if (s.shot) await page.screenshot({ path: `${out}/${s.shot}`, ...(s.shot.endsWith('.jpg') ? { type: 'jpeg', quality: 88 } : {}) });
  if (s.log) console.log(s.log, JSON.stringify(await page.evaluate(([n, k]) => window[n][k](), [A, s.log])));
}
await browser.close();
