// tail QA sheet:  node qa/tailsheet.mjs <animal> <colours,.. (colour or colour:look)> <views,..> <clip:idle|walk|run|rest> <out.jpg> [dsf=2] [crop=x0,y0,x1,y1 fractions] [phase=0..1]
//   rows = colours, columns = views (named view of walk.ts or yaw/pitch/dist/y as "y180p10d3.1h0.5"). Server on RIG_PORT (default 8961) rooted at the walk harness + staged assets.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [animal, colArg, viewArg, clip, out, dsfArg = '2', cropArg = '0,0,1,1', phaseArg = '0'] = process.argv.slice(2); const dsf = +dsfArg; const crop = cropArg.split(',').map(Number); const W = 390, H = 844;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dsf })).newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`http://localhost:${process.env.RIG_PORT ?? 8961}/page.html?dsf=${dsf}`); await page.waitForFunction(() => window.__w?.ready);
const TW = +(process.env.TILE_W ?? 300); const rows = []; const parse = (v) => { const m = /^y(-?[\d.]+)p(-?[\d.]+)d([\d.]+)h([\d.]+)$/.exec(v); return m ? [{ yaw: +m[1], pitch: +m[2], dist: +m[3], y: +m[4] }] : [v]; };
for (const colour of colArg.split(',')) { await page.evaluate(([a, c, l]) => window.__w.load(a, c, l || undefined), [animal, ...colour.split(':')]); const tiles = [];
  if (clip !== 'rest') { await page.evaluate(([c]) => window.__w.drive(c, 1.2, 0), [clip]); await page.evaluate(() => window.__w.step(1 / 60, 120)); const T = await page.evaluate(() => window.__w.period()); const n = Math.round(+phaseArg * T * 60); if (n) await page.evaluate((n) => window.__w.step(1 / 60, n), n); }
  for (const v of viewArg.split(',')) { const [vn, o] = (() => { const m = /^y(-?[\d.]+)p(-?[\d.]+)d([\d.]+)h([\d.]+)$/.exec(v); return m ? ['side', { yaw: +m[1], pitch: +m[2], dist: +m[3], y: +m[4] }] : [v, {}]; })();
    await page.evaluate(([v, o]) => { window.__w.cam(v, o); window.__w.draw(); }, [vn, o]); const png = await page.screenshot(); const m = await sharp(png).metadata();
    tiles.push(await sharp(png).extract({ left: Math.round(crop[0] * m.width), top: Math.round(crop[1] * m.height), width: Math.round((crop[2] - crop[0]) * m.width), height: Math.round((crop[3] - crop[1]) * m.height) }).resize(TW).png().toBuffer()); }
  rows.push(tiles); }
const th = (await sharp(rows[0][0]).metadata()).height; await sharp({ create: { width: TW * rows[0].length, height: th * rows.length, channels: 3, background: '#fff' } }).composite(rows.flatMap((r, ri) => r.map((t, i) => ({ input: t, left: i * TW, top: ri * th })))).jpeg({ quality: 86 }).toFile(out); await browser.close();
