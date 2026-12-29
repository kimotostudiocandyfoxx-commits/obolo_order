import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [port, over = '{}', an = 'dog,cat,wolf'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`http://localhost:${port}/page.html?w=390&h=844&dsf=1`); await page.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 });
for (const a of an.split(',')) for (const o of ['{"seatedSkin":false,"tune":{"hemK":1,"tailK":1}}', over]) { await page.evaluate(async ([a, o]) => window.__r.load({ form: 'jupiter', animal: a, colour: 'sakura', over: o }), [a, JSON.parse(o)]);
  const r = await page.evaluate(() => { const by = {}; let t = 0; for (let i = 0; i < 120; i++) { window.__r.flyStep(t, 1 / 30, 1.6); t += 1 / 30; if (i % 12 === 0 && i > 10) { const c = window.__r.clip(); for (const [k, v] of Object.entries(c.byPart)) { const e = (by[k] ??= { n: 0, max: 0 }); e.n = Math.max(e.n, v.n); e.max = Math.max(e.max, v.max); } } } return by; });
  console.log(a, o.slice(0, 20), JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, `${v.n}/${v.max.toFixed(3)}`])))); }
await browser.close();
