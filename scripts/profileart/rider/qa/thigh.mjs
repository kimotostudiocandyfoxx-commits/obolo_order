// node thigh.mjs <port> <outdir> [form] [animals] [variantsJson] : rider alone on a flat magenta-free contrast background (green), close-ups of the thigh / knee, iPhone 390x844 dsf 3, front / q34 / side / back
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire('/tmp/claude-0/m3d-tools/')('sharp');
const [port, outDir, form = 'jupiter', an = 'dog,rabbit', vj = '{"cur":{}}'] = process.argv.slice(2); mkdirSync(outDir, { recursive: true }); const V = JSON.parse(vj);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/page.html?w=390&h=844&dsf=3&bg=%2300ff00`); await page.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 });
const rows = [];
for (const a of an.split(',')) { const tiles = [];
  for (const [vl, over] of Object.entries(V)) { await page.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, a, over]); await page.evaluate(() => { let t = 0; for (let i = 0; i < 160; i++) { window.__r.flyStep(t, 1 / 30, 1.6); t += 1 / 30; } window.__r.hideMount(true); });
    for (const yaw of [0, 40, 90, 180]) { await page.evaluate((yaw) => window.__r.draw({ yaw, pitch: 10, dist: 3.3, fov: 28, dy: -0.02 }, 3.2, true), yaw); const png = await page.screenshot(); const m = await sharp(png).metadata(); tiles.push(await sharp(png).extract({ left: 0, top: Math.round(m.height * 0.3), width: m.width, height: Math.round(m.height * 0.34) }).resize(230).png().toBuffer()); } }
  const th = (await sharp(tiles[0]).metadata()).height; rows.push(await sharp({ create: { width: 230 * tiles.length, height: th, channels: 3, background: '#fff' } }).composite(tiles.map((b, i) => ({ input: b, left: i * 230, top: 0 }))).png().toBuffer()); console.error(a); }
const th = (await sharp(rows[0]).metadata()).height; await sharp({ create: { width: 230 * 4 * Object.keys(V).length, height: th * rows.length, channels: 3, background: '#fff' } }).composite(rows.map((b, i) => ({ input: b, left: 0, top: i * th }))).jpeg({ quality: 82 }).toFile(`${outDir}/${form}-thigh.jpg`);
await browser.close();
