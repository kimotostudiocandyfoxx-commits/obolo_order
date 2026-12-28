// filmstrip of one gait cycle:  node qa/walksheet.mjs <animals> <views> <clip|auto> <speed> <out.jpg> [frames=10] [colour=fuji] [dsf=1] [omega=0]
//   rows = animal x view, columns = frames across one cycle. Needs a server (RIG_PORT, default 8943) rooted at the walk harness + staged assets (qa/stage.sh).
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [animals, views, clip, speedArg, out, framesArg = '10', colour = 'fuji', dsfArg = '1', omegaArg = '0'] = process.argv.slice(2); const N = +framesArg, speed = +speedArg, dsf = +dsfArg, omega = +omegaArg; const W = 390, H = 844;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dsf })).newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
await page.goto(`http://localhost:${process.env.RIG_PORT ?? 8943}/page.html?dsf=${dsf}`); await page.waitForFunction(() => window.__w?.ready);
const TW = +(process.env.TILE_W ?? 150); const TH = Math.round(TW * (H / W)); const rows = [];
const crop = process.env.CROP ? process.env.CROP.split(',').map(Number) : [0, 0, 1, 1]; // fractions x0,y0,x1,y1
for (const a of animals.split(',')) for (const view of views.split(',')) {
  await page.evaluate(([a, c]) => window.__w.load(a, c), [a, colour]); await page.evaluate(([c, s, o]) => window.__w.drive(c === 'auto' ? null : c, s, o), [clip, speed, omega]);
  await page.evaluate(() => window.__w.step(1 / 60, 150)); const T = await page.evaluate(() => window.__w.period()); const tiles = [];
  for (let k = 0; k < N; k++) { await page.evaluate((v) => { window.__w.cam(v); window.__w.draw(); }, view); const png = await page.screenshot(); const m = await sharp(png).metadata(); const cw = m.width, ch = m.height; tiles.push(await sharp(png).extract({ left: Math.round(crop[0] * cw), top: Math.round(crop[1] * ch), width: Math.round((crop[2] - crop[0]) * cw), height: Math.round((crop[3] - crop[1]) * ch) }).resize(TW, Math.round(TW * ((crop[3] - crop[1]) * ch) / ((crop[2] - crop[0]) * cw))).png().toBuffer());
    const dt = T / N; await page.evaluate((dt) => window.__w.step(dt / Math.ceil(dt / (1 / 60)), Math.ceil(dt / (1 / 60))), dt); }
  rows.push(tiles); }
const th = (await sharp(rows[0][0]).metadata()).height; await sharp({ create: { width: TW * N, height: th * rows.length, channels: 3, background: '#fff' } }).composite(rows.flatMap((r, ri) => r.map((t, i) => ({ input: t, left: i * TW, top: ri * th })))).jpeg({ quality: 82 }).toFile(out); await browser.close();
