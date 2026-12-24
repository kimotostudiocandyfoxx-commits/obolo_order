// QA sheets for the 3D animals (harness page, playwright, software GL). Not shipped.
//   node scripts/profileart/a3d-shots.mjs <outdir> <animal,animal..> <turn|colours|looks|phone|all> [look]    env: M3D_TOOLS (sharp), A3D_PORT (harness server, default 8931), A3D_COLOUR (turn sheet colour, default fuji)
// turn:    8 yaws (0..315) of one animal, iPhone portrait tiles (390x844 shrunk to 260x563)        -> <animal>-turn.jpg
// colours: the 8 member colours, front, 390 px wide tiles                                         -> <animal>-colours[-look].jpg
// looks:   3 looks x 3 colours, head close-up                                                      -> <animal>-looks.jpg
// phone:   front / side / back at 390x844, dsf 2 (iPhone portrait) + 360x780 + 430x932 front        -> <animal>-phone.jpg
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const nreq = createRequire('/opt/node-tools/');
const { chromium } = nreq('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, animals, mode = 'all', lookArg = ''] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const PORT = process.env.A3D_PORT ?? '8931', COL = process.env.A3D_COLOUR ?? 'fuji';
const COLOURS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const shot = async (animal, w, h, dsf, jobs) => { // jobs: [{colour, yaw, dist, y, fov, look, x}] -> PNG buffers
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 200)));
  await page.goto(`http://localhost:${PORT}/page.html?base=data&animal=${animal}&w=${w}&h=${h}&dsf=${dsf}`);
  await page.waitForFunction(() => window.__a3d?.ready, null, { timeout: 120000 });
  const bufs = [];
  for (const j of jobs) { await page.evaluate((j) => window.__a3d.show(j.colour ?? 'src', j.yaw ?? 0, { dist: j.dist ?? 3.6, y: j.y ?? 0.52, fov: j.fov ?? 22, look: j.look ?? null, x: j.x ?? 0 }), j); bufs.push(await page.screenshot()); }
  const info = await page.evaluate(() => window.__a3d.info()); await page.context().close(); return { bufs, info };
};
const grid = async (tiles, cols, tw, th, file, bg = '#e8e0c8') => { const rows = Math.ceil(tiles.length / cols); const comps = []; for (const [i, t] of tiles.entries()) comps.push({ input: await sharp(t).resize(tw, th, { fit: 'cover' }).png().toBuffer(), left: (i % cols) * tw, top: Math.floor(i / cols) * th }); await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: bg } }).composite(comps).jpeg({ quality: 84 }).toFile(file); };
for (const animal of animals.split(',')) {
  if (['turn', 'all'].includes(mode)) { const { bufs, info } = await shot(animal, 390, 844, 1, [0, 45, 90, 135, 180, 225, 270, 315].map((yaw) => ({ colour: COL, yaw, look: lookArg || 'normal' }))); await grid(bufs, 4, 260, 563, `${out}/${animal}-turn.jpg`); console.log(animal, 'turn', JSON.stringify(info)); }
  if (['colours', 'all'].includes(mode)) { const { bufs } = await shot(animal, 390, 844, 1, COLOURS.map((c) => ({ colour: c, yaw: 0, look: lookArg || 'normal' }))); await grid(bufs, 4, 390, 844, `${out}/${animal}-colours${lookArg ? '-' + lookArg : ''}.jpg`); }
  if (['looks', 'all'].includes(mode)) { const jobs = []; for (const c of ['sakura', 'wakaba', 'ruri']) for (const l of ['soft', 'normal', 'bold']) jobs.push({ colour: c, yaw: 0, look: l, dist: 4.6, fov: 8.5, y: 0.8, x: -0.02 }); const { bufs } = await shot(animal, 390, 560, 2, jobs); await grid(bufs, 3, 390, 560, `${out}/${animal}-looks.jpg`); }
  if (['phone', 'all'].includes(mode)) { const a = await shot(animal, 390, 844, 2, [{ colour: COL, yaw: 0, look: 'normal' }, { colour: COL, yaw: 90, look: 'normal' }, { colour: COL, yaw: 180, look: 'normal' }]); const b = await shot(animal, 360, 780, 2, [{ colour: COL, yaw: 0, look: 'normal' }]); const c = await shot(animal, 430, 932, 2, [{ colour: COL, yaw: 0, look: 'normal' }]); const t = [...a.bufs, ...b.bufs, ...c.bufs]; const comps = []; let x = 0; for (const [i, buf] of t.entries()) { const m = await sharp(buf).metadata(); comps.push({ input: buf, left: x, top: 0 }); x += m.width; } await sharp({ create: { width: x, height: 1864, channels: 3, background: '#e8e0c8' } }).composite(comps).jpeg({ quality: 80 }).resize({ width: 2400 }).toFile(`${out}/${animal}-phone.jpg`); }
}
await browser.close();
