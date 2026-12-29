// weight views of several animals at rest:  node qa/wsheet2.mjs <out.jpg> <animals,..> [yaws=0,40,90,180] [y=0.5] [dist=1.8]   (server of harness/wview.ts on RIG_WPORT, default 8962; ?base=/animal3d)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, an, yawsArg = '0,40,90,180', yArg = '0.5', distArg = '1.8'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`http://localhost:${process.env.RIG_WPORT ?? 8962}/page.html?base=/animal3d`); await page.waitForFunction(() => window.__v?.ready);
const rows = [];
for (const a of an.split(',')) { await page.evaluate((a) => window.__v.load(a), a); const t = [];
  for (const yw of yawsArg.split(',')) { await page.evaluate(([yw, y, d]) => window.__v.show(+yw, { y: +y, dist: +d }), [yw, yArg, distArg]); const png = await page.screenshot(); t.push(await sharp(png).extract({ left: 0, top: 200, width: 390, height: 420 }).resize(300).png().toBuffer()); }
  rows.push(await sharp({ create: { width: 300 * t.length, height: 324, channels: 3, background: '#fff' } }).composite(t.map((b, i) => ({ input: b, left: i * 300, top: 0 }))).png().toBuffer()); }
await sharp({ create: { width: 300 * yawsArg.split(',').length, height: 324 * rows.length, channels: 3, background: '#fff' } }).composite(rows.map((b, i) => ({ input: b, left: 0, top: i * 324 }))).jpeg({ quality: 82 }).toFile(out); await browser.close();
