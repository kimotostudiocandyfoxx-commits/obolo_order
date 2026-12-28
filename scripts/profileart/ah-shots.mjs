// QA / sheet renders for the animal hair prototype (playwright, software GL). Not shipped.
//   node scripts/profileart/ah-shots.mjs <mode> <outdir> [args]     env: M3D_TOOLS (sharp), AH_PORT (harness server dir with ah.html + data/)
//   bald <animal>            : the 1536x1024 3-view bald sheet (front / side facing LEFT / back, orthographic, ground row 940, 874 px per unit, centres 284 / 255.5(+512) / 223(+1024)) -> h3d-<animal>sheet.png
// library: import { shoot } from './ah-shots.mjs'
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const nreq = createRequire('/opt/node-tools/');
const { chromium } = nreq('playwright-core');
export const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const PORT = process.env.AH_PORT ?? '8971';
let browser;
export const launch = async () => (browser ??= await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] }));
export const closeBrowser = async () => { if (browser) await browser.close(); browser = null; };
/** jobs: [{colour, yaw, dist, y, x, fov, hair, ortho}] -> PNG buffers */
export async function shoot(animal, w, h, dsf, jobs, bg = '#f3ecd9') {
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf }); const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ' + m.text().slice(0, 300)); });
  await page.goto(`http://localhost:${process.env.AH_PORT ?? PORT}/ah.html?base=data&animal=${animal}&w=${w}&h=${h}&dsf=${dsf}&bg=${encodeURIComponent(bg)}`);
  await page.waitForFunction(() => window.__ah?.ready, null, { timeout: 120000 });
  const bufs = [], ears = [];
  for (const j of jobs) { await page.evaluate((j) => window.__ah.show(j), j); bufs.push(await page.screenshot()); ears.push(await page.evaluate(() => window.__ah.lastEars ?? null)); }
  const info = await page.evaluate(() => window.__ah.info()); await ctx.close(); return { bufs, info, ears };
}
export const grid = async (tiles, cols, tw, th, file, bg = '#e8e0c8') => { const rows = Math.ceil(tiles.length / cols); const comps = []; for (const [i, t] of tiles.entries()) comps.push({ input: await sharp(t).resize(tw, th, { fit: 'cover', position: 'top' }).png().toBuffer(), left: (i % cols) * tw, top: Math.floor(i / cols) * th }); await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: bg } }).composite(comps).jpeg({ quality: 86 }).toFile(file); };
if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, out, ...args] = process.argv.slice(2); mkdirSync(out, { recursive: true });
  if (mode === 'bald') {
    const animal = args[0], hair = args[1] ? JSON.parse(args[1]) : null; const S = 874, GY = 940;
    const views = [{ yaw: 0, cx: 284 }, { yaw: 270, cx: 255.5 }, { yaw: 180, cx: 223 }]; // side faces LEFT (the model's front +z turned to -x)
    const { bufs } = await shoot(animal, 512, 1024, 1, views.map((v) => ({ colour: args[2] ?? 'sakura', yaw: v.yaw, hair, ortho: { s: S, cx: v.cx, gy: GY } })), '#ffffff');
    await sharp({ create: { width: 1536, height: 1024, channels: 3, background: '#ffffff' } }).composite(bufs.map((b, i) => ({ input: b, left: i * 512, top: 0 }))).png().toFile(`${out}/${args[3] ?? `h3d-${animal}sheet`}.png`);
  }
  await closeBrowser();
}
