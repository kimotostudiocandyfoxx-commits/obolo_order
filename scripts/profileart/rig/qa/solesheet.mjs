// sole QA sheet (iPhone portrait 390x844): rows = animals, columns = views (underside, side-low, front-low, 3/4 back-low) at rest, optional walk frames
//   node qa/solesheet.mjs <animals> <out.jpg> [pose=rest|walk|run] [colour=fuji] [dsf=2]   (server RIG_PORT default 8957 = walk harness + staged assets; RIG_PORT=before,after = two servers, rows alternate before / after per animal)
//   env: VIEWS (';'-separated JSON cams), FRAMES (walk frames per cycle, columns = frames x views), TILE_W, CROP (fractions x0,y0,x1,y1)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [animals, out, pose = 'rest', colour = 'fuji', dsfArg = '2'] = process.argv.slice(2); const dsf = +dsfArg; const W = 390, H = 844;
const VIEWS = process.env.VIEWS ? process.env.VIEWS.split(';').map((s) => JSON.parse(s)) : [
  { name: 'under', pitch: -72, yaw: 20, dist: 1.5, fov: 22, y: 0.1 }, { name: 'side', pitch: 2, yaw: 90, dist: 1.5, fov: 22, y: 0.14 }, { name: 'front', pitch: 6, yaw: 0, dist: 1.5, fov: 22, y: 0.14 }, { name: 'back34', pitch: 12, yaw: 160, dist: 1.5, fov: 22, y: 0.14 }];
const FR = +(process.env.FRAMES ?? 1);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const PORTS = (process.env.RIG_PORT ?? '8957').split(',');
const pages = []; for (const port of PORTS) { const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dsf })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto(`http://localhost:${port}/page.html?dsf=${dsf}`); await p.waitForFunction(() => window.__w?.ready); pages.push(p); }
const TW = +(process.env.TILE_W ?? 195), TH = Math.round(TW * H / W); const crop = process.env.CROP ? process.env.CROP.split(',').map(Number) : [0, 0.12, 1, 0.88]; const rows = [];
for (const a of animals.split(',')) for (const p of pages) { await p.evaluate(([a, c]) => window.__w.load(a, c), [a, colour]);
  if (pose !== 'rest') { await p.evaluate(([c]) => window.__w.drive(c, c === 'run' ? 2.6 : 1.7, 0), [pose]); await p.evaluate(() => window.__w.step(1 / 60, 150)); }
  const tiles = []; const T = pose === 'rest' ? 1 : await p.evaluate(() => window.__w.period());
  for (let f = 0; f < FR; f++) { for (const v of VIEWS) { await p.evaluate((v) => { window.__w.cam('front', v); window.__w.draw(); }, v); const png = await p.screenshot(); const mt = await sharp(png).metadata();
      tiles.push(await sharp(png).extract({ left: Math.round(crop[0] * mt.width), top: Math.round(crop[1] * mt.height), width: Math.round((crop[2] - crop[0]) * mt.width), height: Math.round((crop[3] - crop[1]) * mt.height) }).resize(TW).png().toBuffer()); }
    if (pose !== 'rest') { const dt = T / FR; const n = Math.ceil(dt * 60); await p.evaluate(([dt, n]) => window.__w.step(dt / n, n), [dt, n]); } }
  rows.push(tiles); }
const th = (await sharp(rows[0][0]).metadata()).height; const cols = rows[0].length;
await sharp({ create: { width: TW * cols, height: th * rows.length, channels: 3, background: '#fff' } }).composite(rows.flatMap((r, ri) => r.map((t, i) => ({ input: t, left: i * TW, top: ri * th })))).jpeg({ quality: 85 }).toFile(out); await b.close();
