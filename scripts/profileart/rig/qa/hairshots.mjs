import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [outDir, port, w = '390', h = '844', dsf = '2'] = process.argv.slice(2); mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
const animals = (process.env.ANIMALS ?? "dog,cat").split(","); const styles = (process.env.STYLES ?? 'bowl,twin,odango,sweep').split(',');
for (const a of animals) for (const s of styles) { await page.goto(`http://localhost:${port}/page.html?animal=${a}&style=${s}&hair=chestnut&color=sakura&look=normal&view=20&turn=0&zoom=1&animalnext=1`); await page.waitForTimeout(+(process.env.WAIT ?? 6000)); await page.screenshot({ path: `${outDir}/${a}-${s}.png`, clip: { x: 0, y: +(process.env.CLIPY ?? 0), width: +w, height: +(process.env.CLIPH ?? 520) } }); console.error(a, s); }
await browser.close();
