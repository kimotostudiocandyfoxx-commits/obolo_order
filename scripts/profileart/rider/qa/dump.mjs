// node dump.mjs <port> <outdir> [animals] [forms] [n=8] [overJson]  : real riding poses (bone quaternions) over the flight loop -> <outdir>/<form>-<animal>.json for qa/seatflip.mjs / seatsheet.mjs
import { createRequire } from 'node:module'; import { writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [port, outDir, an = 'dog,cat,rabbit,sheep,wolf,deer,hamster,koala', fm = 'jupiter,mercury', n = '8', over = '{}'] = process.argv.slice(2); mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/page.html?w=390&h=844&dsf=1`); await page.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 });
for (const form of fm.split(',')) for (const a of an.split(',')) { await page.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, a, JSON.parse(over)]); const poses = await page.evaluate((n) => window.__r.flyDump(n, 1.6), +n); writeFileSync(`${outDir}/${form}-${a}.json`, JSON.stringify(poses.map((p, i) => [`${form} ${a} ${i}`, p]))); }
await browser.close();
