// node sweep2.mjs <port> <out.json> [animals] [forms] [variants=before,after] : worst hem flips / clip over the 4 s flight loop (k 1.6)
import { createRequire } from 'node:module'; import { writeFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [port, out, an = 'dog,cat,rabbit,sheep,wolf,deer,hamster,koala', fm = 'jupiter,mercury', vs = 'before,after'] = process.argv.slice(2);
const OVER = { before: { seatedSkin: false, tune: { hemK: 1, tailK: 1, hemBackLift: 0, hemFlare: 0, ...(false ? { footL: [0.09, 0.26], footR: [-0.09, 0.26], footDy: -0.03, spread: 0.32 } : {}) } }, after: {} };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/page.html?w=390&h=844&dsf=1`); await page.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 });
const res = {};
for (const form of fm.split(',')) for (const a of an.split(',')) for (const v of vs.split(',')) {
  await page.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, a, form === 'jupiter' && v === 'before' ? { ...OVER.before, tune: { ...OVER.before.tune, footL: [0.09, 0.26], footR: [-0.09, 0.26], footDy: -0.03, spread: 0.32 } } : OVER[v]]);
  const r = await page.evaluate(() => window.__r.sweep(4, 0.4, 1.6)); res[`${form}/${a}/${v}`] = r; console.log(form.padEnd(8), a.padEnd(8), v.padEnd(7), 'flip%', r.maxFlipPct.toFixed(1), 'inside%', r.maxPct.toFixed(1), 'depth', r.maxDepth.toFixed(3));
}
writeFileSync(out, JSON.stringify(res, null, 1)); await browser.close();
