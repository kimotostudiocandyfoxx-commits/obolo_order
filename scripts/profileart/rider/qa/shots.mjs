// node shots.mjs <port> <outdir> <spec.json> : iPhone portrait (w x h css px, dsf 3) crops of the rider; spec = { w,h,dsf, form, animals[], colours[], cams[{name,cam,zoom,seat}], variants:{label:over}, t (flight seconds before the still), crop:[x0,y0,x1,y1] fractions, tile }
// writes <outdir>/<form>-<colour>.jpg : rows = animals, cols = cams x variants
import { createRequire } from 'node:module'; import { readFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire('/tmp/claude-0/m3d-tools/')('sharp');
const [port, outDir, specFile] = process.argv.slice(2); const S = JSON.parse(readFileSync(specFile)); mkdirSync(outDir, { recursive: true });
const { w = 390, h = 844, dsf = 3 } = S; const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/page.html?w=${w}&h=${h}&dsf=${dsf}`); await page.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 });
const [x0, y0, x1, y1] = S.crop ?? [0, 0.25, 1, 0.75]; const T = S.tile ?? 300;
for (const colour of S.colours ?? ['sakura']) { const rows = [];
  for (const a of S.animals) { const tiles = [];
    for (const [vl, over] of Object.entries(S.variants)) {
      await page.evaluate(async ([f, a, c, o]) => window.__r.load({ form: f, animal: a, colour: c, over: o }), [S.form, a, colour, over]); await page.evaluate((t) => { let tt = 0; for (let i = 0; i < Math.round(t * 30); i++) { window.__r.flyStep(tt, 1 / 30, 1.6); tt += 1 / 30; } }, S.t ?? 5.3);
      for (const c of S.cams) { await page.evaluate(([cam, z, seat]) => window.__r.draw(cam, z, seat), [c.cam, c.zoom ?? 1, c.seat ?? true]); const png = await page.screenshot(); const im = sharp(png); const m = await im.metadata();
        tiles.push(await sharp(png).extract({ left: Math.round(x0 * m.width), top: Math.round(y0 * m.height), width: Math.round((x1 - x0) * m.width), height: Math.round((y1 - y0) * m.height) }).resize(T).png().toBuffer()); } }
    const th = (await sharp(tiles[0]).metadata()).height; rows.push(await sharp({ create: { width: T * tiles.length, height: th, channels: 3, background: '#fff' } }).composite(tiles.map((b, i) => ({ input: b, left: i * T, top: 0 }))).png().toBuffer()); console.error(colour, a); }
  const th = (await sharp(rows[0]).metadata()).height; await sharp({ create: { width: T * S.cams.length * Object.keys(S.variants).length, height: th * rows.length, channels: 3, background: '#fff' } }).composite(rows.map((b, i) => ({ input: b, left: 0, top: i * th }))).jpeg({ quality: 80 }).toFile(`${outDir}/${S.form}-${colour}.jpg`); }
await browser.close();
