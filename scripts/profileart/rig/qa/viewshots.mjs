// node qa/viewshots.mjs <outdir> <port> [w h dsf]   env ANIMALS, YAWS (deg, comma), ZOOM=head, LOOK, COLOR, NEXT (1|0)
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [outDir, port, w = '390', h = '844', dsf = '3'] = process.argv.slice(2); mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf })).newPage(); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) console.error('con', m.text().slice(0, 150)); });
for (const a of (process.env.ANIMALS ?? 'rabbit').split(',')) for (const y of (process.env.YAWS ?? '0,90,180').split(',')) { await page.goto(`http://localhost:${port}/page.html?animal=${a}&yaw=${y}&w=${w}&h=${h}&dsf=${dsf}&look=${process.env.LOOK ?? 'normal'}&color=${process.env.COLOR ?? 'sakura'}&zoom=${process.env.ZOOM ?? ''}&animalnext=${process.env.NEXT ?? 1}`); await page.waitForFunction(() => window.__ready, null, { timeout: 90000 }); await page.screenshot({ path: `${outDir}/${a}-${y}.png` }); console.error(a, y); }
await browser.close();
