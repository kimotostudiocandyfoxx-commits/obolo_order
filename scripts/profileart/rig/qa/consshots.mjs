import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [outDir, port, w = '390', h = '844', dsf = '2'] = process.argv.slice(2); mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.error('con', m.text().slice(0, 160)); });
const forms = (process.env.FORMS ?? 'trike').split(','); const animals = (process.env.ANIMALS ?? 'dog').split(',');
for (const f of forms) for (const a of animals) { await page.goto(`http://localhost:${port}/page.html?form=${f}&animal=${a}&w=${w}&h=${h}&dsf=${dsf}&look=normal&animalnext=1&glasses=1`); try { await page.waitForFunction(() => window.__ready, null, { timeout: 90000 }); } catch { console.error('timeout', f, a); } const st = await page.evaluate(() => window.__ready); await page.screenshot({ path: `${outDir}/${f}-${a}.png` }); console.error(f, a, st); }
await browser.close();
