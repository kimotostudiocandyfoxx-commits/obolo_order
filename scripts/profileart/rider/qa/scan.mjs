// node scan.mjs <port> <configs.json> <form> [animals] : [{label, over}] -> worst flip% per animal
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [port, cfgFile, form, an = 'dog,cat,rabbit,sheep,wolf,deer,hamster,koala'] = process.argv.slice(2); const cfgs = JSON.parse(readFileSync(cfgFile));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/page.html?w=390&h=844&dsf=1`); await page.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 });
for (const c of cfgs) { const row = []; let sum = 0, mx = 0, ins = 0; for (const a of an.split(',')) { await page.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, a, c.over]); const r = await page.evaluate(() => window.__r.sweep(4, 0.4, 1.6)); row.push(`${a} ${r.maxFlipPct.toFixed(1)}`); sum += r.maxFlipPct; mx = Math.max(mx, r.maxFlipPct); ins = Math.max(ins, r.maxDepth); }
  console.log(c.label.padEnd(14), row.join('  '), ' mean', (sum / an.split(',').length).toFixed(2), 'max', mx.toFixed(1), 'maxDepth', ins.toFixed(3)); }
await browser.close();
