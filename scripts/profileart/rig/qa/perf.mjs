// frame cost in SOFTWARE GL (swiftshader): meaningless as absolute GPU numbers, useful as skinned-vs-bind-pose and per-animal JS cost.  node qa/perf.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await page.goto(`http://localhost:${process.env.RIG_PORT ?? 8943}/page.html?base=${process.env.BASE ?? '/animal3d'}`); await page.waitForFunction(() => window.__w?.ready);
for (const n of [1, 4, 10]) { const a = await page.evaluate((n) => window.__w.perf(n, true), n); console.log(`n=${n} walking: JS update ${a.update_ms.toFixed(3)} ms/frame (${a.update_ms_per_animal.toFixed(3)} per animal), software-GL render ${a.render_ms.toFixed(1)} ms, ${a.draws} draws, ${a.tris} tris`); }
await browser.close();
