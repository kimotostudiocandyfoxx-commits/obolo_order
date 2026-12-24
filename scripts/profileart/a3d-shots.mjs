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
  for (const j of jobs) { await page.evaluate((j) => window.__a3d.show(j.colour ?? 'src', j.yaw ?? 0, { dist: j.dist, y: j.y ?? 0.52, fov: j.fov ?? 22, look: j.look ?? null, x: j.x ?? 0 }), j); bufs.push(await page.screenshot()); }
  const info = await page.evaluate(() => window.__a3d.info()); await page.context().close(); return { bufs, info };
};
const grid = async (tiles, cols, tw, th, file, bg = '#e8e0c8') => { const rows = Math.ceil(tiles.length / cols); const comps = []; for (const [i, t] of tiles.entries()) comps.push({ input: await sharp(t).resize(tw, th, { fit: 'cover' }).png().toBuffer(), left: (i % cols) * tw, top: Math.floor(i / cols) * th }); await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: bg } }).composite(comps).jpeg({ quality: 84 }).toFile(file); };
const { execFileSync } = await import('node:child_process'); const { mkdtempSync, rmSync } = await import('node:fs'); const { tmpdir } = await import('node:os');
const contact = [];
for (const animal of animals.split(',')) {
  if (mode === 'parity') { // 2D look result (scripts/profile/looks.mjs, the owner-approved art) next to the 3D model seen from the front, for 3 colours; needs M3D_TOOLS and the repo root as cwd
    const tiles = []; for (const c of ['sakura', 'wakaba', 'ruri']) { const tmp = mkdtempSync(`${tmpdir()}/a3dp-`); execFileSync('node', ['scripts/profile/looks.mjs', animal, c, lookArg || 'normal', `${tmp}/2d.png`], { env: process.env }); const { bufs } = await shot(animal, 400, 600, 2, [{ colour: c, yaw: 0, look: lookArg || 'normal', fov: 8, y: 0.5 }]); tiles.push(await sharp(`${tmp}/2d.png`).trim({ background: '#ffffff', threshold: 14 }).resize(400, 600, { fit: 'contain', background: '#f3ecd9' }).png().toBuffer()); tiles.push(await sharp(bufs[0]).resize(400, 600).png().toBuffer()); rmSync(tmp, { recursive: true }); }
    await grid(tiles, 6, 400, 600, `${out}/${animal}-parity.jpg`); continue; }
  if (mode === 'video') { const dir = mkdtempSync(`${tmpdir()}/a3dv-`); const N = 36; const jobs = []; for (let i = 0; i < N; i++) jobs.push({ colour: COLOURS[(COLOURS.indexOf(COL) + Math.floor(i / 9)) % 8], yaw: (i * 360) / N, look: lookArg || 'normal' }); const { bufs } = await shot(animal, 390, 844, 1, jobs); for (const [i, b] of bufs.entries()) await sharp(b).png().toFile(`${dir}/f${String(i).padStart(3, '0')}.png`); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${dir}/f%03d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', `${out}/${animal}-turn.mp4`]); rmSync(dir, { recursive: true }); continue; }
  if (mode === 'contact') { const { bufs } = await shot(animal, 390, 844, 1, COLOURS.map((c) => ({ colour: c, yaw: 0, look: lookArg || 'normal' }))); for (const b of bufs) contact.push(await sharp(b).resize(195, 422).png().toBuffer()); continue; }
  if (['turn', 'all'].includes(mode)) { const { bufs, info } = await shot(animal, 390, 844, 1, [0, 45, 90, 135, 180, 225, 270, 315].map((yaw) => ({ colour: COL, yaw, look: lookArg || 'normal' }))); await grid(bufs, 4, 260, 563, `${out}/${animal}-turn.jpg`); console.log(animal, 'turn', JSON.stringify(info)); }
  if (['colours', 'all'].includes(mode)) { const { bufs } = await shot(animal, 390, 844, 1, COLOURS.map((c) => ({ colour: c, yaw: 0, look: lookArg || 'normal' }))); await grid(bufs, 4, 390, 844, `${out}/${animal}-colours${lookArg ? '-' + lookArg : ''}.jpg`); }
  if (['looks', 'all'].includes(mode)) { const jobs = []; for (const c of ['sakura', 'wakaba', 'ruri']) for (const l of ['soft', 'normal', 'bold']) jobs.push({ colour: c, yaw: 0, look: l, dist: 4.6, fov: 10.5, y: 0.78, x: -0.02 }); const { bufs } = await shot(animal, 390, 560, 2, jobs); await grid(bufs, 3, 390, 560, `${out}/${animal}-looks.jpg`); }
  if (['phone', 'all'].includes(mode)) { // iPhone portrait: 390x844, 360x780, 430x932 (dsf 2), front + side + back at 390; every tile is shrunk to 400 px wide and top-aligned
    const a = await shot(animal, 390, 844, 2, [{ colour: COL, yaw: 0, look: 'normal' }, { colour: COL, yaw: 90, look: 'normal' }, { colour: COL, yaw: 180, look: 'normal' }]); const b = await shot(animal, 360, 780, 2, [{ colour: COL, yaw: 0, look: 'normal' }]); const c = await shot(animal, 430, 932, 2, [{ colour: COL, yaw: 0, look: 'normal' }]);
    const tiles = []; for (const buf of [...a.bufs, ...b.bufs, ...c.bufs]) tiles.push(await sharp(buf).resize({ width: 400 }).png().toBuffer()); const hs = []; for (const t of tiles) hs.push((await sharp(t).metadata()).height); const Hh = Math.max(...hs);
    await sharp({ create: { width: 400 * tiles.length, height: Hh, channels: 3, background: '#e8e0c8' } }).composite(tiles.map((t, i) => ({ input: t, left: i * 400, top: 0 }))).jpeg({ quality: 82 }).toFile(`${out}/${animal}-phone.jpg`); }
}
if (contact.length) await grid(contact, 8, 195, 422, `${out}/contact-64${lookArg ? '-' + lookArg : ''}.jpg`);
await browser.close();
