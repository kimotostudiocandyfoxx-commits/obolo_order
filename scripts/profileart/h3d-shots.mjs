// QA sheets for the human 3D spike (harness pages, playwright, SOFTWARE GL / swiftshader). Not shipped.
//   node scripts/profileart/h3d-shots.mjs <outdir> <mode,mode..>      env: M3D_TOOLS (sharp), H3D_PORT (static server over the harness dir, default 8940), H3D_2D (dir with 2d-<name>.png from h3d-cmp2d.mjs)
// modes: phone (iPhone portrait 390x844 dsf 3 first: front / 3-4 / side / back, then 360x780 + 430x932 dsf 2), turn (8 yaws), skins (12 tones), ears (8 animals), hair (bald + 5 styles, front + back), covers (beards + hijab + turban),
//        contours (3 contours x 3 looks), looks (3 looks x 3 tones), colours (8 robe colours), animal (human with the same ears next to the animal 3D), cmp (2D | 3D), video (36 frames -> mp4), ortho (front frames for the parity numbers), perf
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, modesArg = 'phone'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const PORT = process.env.H3D_PORT ?? '8940';
const S = (o = {}) => ({ skin: 3, hair: null, beard: null, cover: null, ears: null, contour: 'round', color: 'sakura', look: null, ...o });
const hairOf = (id, c = 2) => ({ id, c });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const pages = {};
const open = async (kind, w, h, dsf) => { // kind: 'page' (human) | 'animal'
  const key = `${kind}-${w}-${h}-${dsf}`; if (pages[key]) return pages[key];
  const p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
  await p.goto(`http://localhost:${PORT}/${kind === 'animal' ? 'animal' : 'page'}.html?w=${w}&h=${h}&dsf=${dsf}`); await p.waitForFunction((k) => (k === 'animal' ? window.__a3d?.ready : window.__h3d?.ready), kind, { timeout: 180000 }); pages[key] = p; return p;
};
const shots = async (jobs, w = 390, h = 844, dsf = 2) => { const p = await open('page', w, h, dsf), bufs = []; for (const j of jobs) { await p.evaluate((j) => window.__h3d.show(...j), j); bufs.push(await p.screenshot()); } return bufs; };
const grid = async (tiles, cols, tw, th, file, bg = '#e8e0c8', q = 84) => { const rows = Math.ceil(tiles.length / cols), comps = []; for (const [i, t] of tiles.entries()) comps.push({ input: await sharp(t).resize(tw, th, { fit: 'fill' }).toBuffer(), left: (i % cols) * tw, top: Math.floor(i / cols) * th }); const buf = await sharp({ create: { width: tw * cols, height: th * rows, channels: 3, background: bg } }).composite(comps).png().toBuffer(); await sharp(buf).jpeg({ quality: q }).toFile(file); console.log('wrote', file); };
const HEAD = { y: 0.86, span: 0.5 }; // head close-up (visible height in model units)
const A = S({ skin: 4, hair: hairOf('short', 2), ears: 'dog', look: 'normal', color: 'sakura' });
for (const mode of modesArg.split(',')) {
  if (mode === 'phone') {
    const a = await shots([[A, 0], [A, 45], [A, 90], [A, 180]], 390, 844, 3), b = await shots([[A, 30]], 360, 780, 2), c = await shots([[A, 30]], 430, 932, 2);
    await grid([...a, ...b, ...c], 6, 330, 714, `${out}/human-phone.jpg`);
  }
  if (mode === 'turn') await grid(await shots([0, 45, 90, 135, 180, 225, 270, 315].map((y) => [A, y]), 390, 844, 1), 4, 260, 563, `${out}/human-turn.jpg`);
  if (mode === 'skins') await grid(await shots(Array.from({ length: 12 }, (_, i) => [S({ skin: i, look: 'normal', hair: hairOf('short', 1), ears: 'cat' }), 0, HEAD]), 390, 520, 2), 6, 260, 347, `${out}/human-skins.jpg`);
  if (mode === 'ears') await grid(await shots(['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'].flatMap((e) => [[S({ skin: 5, hair: hairOf('short', 2), ears: e, look: 'soft' }), 0, { y: 0.9, span: 0.46 }], [S({ skin: 5, hair: hairOf('short', 2), ears: e, look: 'soft' }), 60, { y: 0.9, span: 0.46 }]]), 390, 520, 2), 8, 195, 260, `${out}/human-ears.jpg`);
  if (mode === 'hair') { const ids = [null, 'short', 'bob', 'long', 'curls', 'bun']; await grid(await shots([...ids.map((h) => [S({ skin: 6, hair: h ? hairOf(h, 1) : null, ears: 'rabbit', look: 'soft' }), 0, { y: 0.82, span: 0.6 }]), ...ids.map((h) => [S({ skin: 6, hair: h ? hairOf(h, 1) : null, ears: 'rabbit', look: 'soft' }), 180, { y: 0.82, span: 0.6 }])], 390, 520, 2), 6, 260, 347, `${out}/human-hair.jpg`); }
  if (mode === 'covers') { const sp = [S({ skin: 2, beard: { id: 'full', c: 'same' }, hair: hairOf('short', 3), ears: 'wolf' }), S({ skin: 8, beard: { id: 'goatee', c: 'same' }, hair: hairOf('curls', 0), ears: 'koala' }), S({ skin: 4, cover: { id: 'hijab', c: 'robe' }, ears: 'deer' }), S({ skin: 6, cover: { id: 'turban', c: 4 }, ears: 'hamster' })]; await grid(await shots([...sp.map((s) => [s, 0, { y: 0.82, span: 0.56 }]), ...sp.map((s) => [s, 50, { y: 0.82, span: 0.56 }])], 390, 520, 2), 4, 300, 400, `${out}/human-covers.jpg`); }
  if (mode === 'contours') await grid(await shots(['soft', 'normal', 'bold'].flatMap((l) => ['round', 'wide', 'slim'].map((c) => [S({ skin: 3, contour: c, look: l, hair: hairOf('short', 2), ears: 'cat' }), 0, HEAD])), 390, 520, 2), 3, 300, 400, `${out}/human-contours.jpg`);
  if (mode === 'looks') await grid(await shots(['soft', 'normal', 'bold'].flatMap((l) => [1, 5, 10].map((sk) => [S({ skin: sk, look: l, hair: hairOf('bob', 2), ears: 'wolf' }), 0, HEAD])), 390, 520, 2), 3, 300, 400, `${out}/human-looks.jpg`);
  if (mode === 'colours') await grid(await shots(['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'].map((c) => [S({ skin: 5, color: c, look: 'normal', hair: hairOf('long', 1), ears: 'deer' }), 0]), 390, 844, 1), 4, 260, 563, `${out}/human-colours.jpg`);
  if (mode === 'animal') {
    const an = ['dog', 'cat', 'rabbit', 'wolf']; const tiles = [], pa = await open('animal', 390, 844, 1);
    for (const a of an) { const h = await shots([[S({ skin: 5, hair: hairOf('short', 2), ears: a, look: 'normal', color: 'ruri' }), 0]], 390, 844, 1); tiles.push(h[0]); await pa.evaluate((a) => window.__a3d.show(a, 'ruri', 'normal', 0), a); tiles.push(await pa.screenshot()); }
    await grid(tiles, 8, 195, 422, `${out}/human-vs-animal.jpg`);
  }
  if (mode === 'cmp') { const d = process.env.H3D_2D; const names = readFileSync(`${d}/list.txt`, 'utf8').trim().split('\n'); const tiles = []; const specs = JSON.parse(readFileSync(`${d}/specs.json`, 'utf8')); const h3 = await shots(specs.map((s) => [s, 0, {}]), 390, 844, 1);
    for (const [i, n] of names.entries()) { tiles.push(await sharp(`${d}/2d-${n}.png`).flatten({ background: '#e8e0c8' }).resize(390, 585).extend({ bottom: 259, background: '#e8e0c8' }).toBuffer()); tiles.push(h3[i]); }
    await grid(tiles, 6, 260, 563, `${out}/human-vs-2d.jpg`); }
  if (mode === 'ortho') { const d = process.env.H3D_ORTHO; mkdirSync(d, { recursive: true }); const specs = JSON.parse(readFileSync(`${process.env.H3D_2D}/specs.json`, 'utf8')); const names = readFileSync(`${process.env.H3D_2D}/list.txt`, 'utf8').trim().split('\n'); const b = await shots(specs.map((s) => [{ ...s, contour: 'raw' }, 0, { ortho: true }]), 1024, 1536, 1); for (const [i, n] of names.entries()) writeFileSync(`${d}/3d-${n}.png`, b[i]); }
  if (mode === 'uvdump') { const d = process.env.H3D_ORTHO; mkdirSync(d, { recursive: true }); const specs = JSON.parse(readFileSync(`${process.env.H3D_2D}/specs.json`, 'utf8')); const names = readFileSync(`${process.env.H3D_2D}/list.txt`, 'utf8').trim().split('\n'); const p = await open('page', 1024, 1024, 1); for (const [i, n] of names.entries()) { await p.evaluate((s) => window.__h3d.uvdump(s), { ...specs[i], contour: 'raw' }); writeFileSync(`${d}/uv-${n}.png`, await p.screenshot()); } }
  if (mode === 'video') {
    const dir = mkdtempSync(`${tmpdir()}/h3dv-`), N = 36, cols = ['sakura', 'sky', 'wakaba', 'fuji'], sp = [S({ skin: 2, hair: hairOf('long', 1), ears: 'dog', look: 'soft' }), S({ skin: 6, hair: hairOf('curls', 0), ears: 'cat', look: 'normal', beard: { id: 'goatee', c: 'same' } }), S({ skin: 9, cover: { id: 'hijab', c: 'robe' }, ears: 'deer', look: 'bold' }), S({ skin: 0, hair: hairOf('bun', 3), ears: 'sheep', look: 'normal', contour: 'wide' })];
    const jobs = []; for (let i = 0; i < N; i++) jobs.push([{ ...sp[Math.floor(i / 9) % 4], color: cols[Math.floor(i / 9) % 4] }, (i * 360) / N]);
    const b = await shots(jobs, 390, 844, 1); for (const [i, buf] of b.entries()) await sharp(buf).png().toFile(`${dir}/f${String(i).padStart(3, '0')}.png`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${dir}/f%03d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', `${out}/human-turn.mp4`]); rmSync(dir, { recursive: true, force: true }); console.log('wrote', `${out}/human-turn.mp4`);
  }
  if (mode === 'perf') { const p = await open('page', 390, 844, 1); await p.evaluate((s) => window.__h3d.show(s, 20), S({ skin: 4, hair: hairOf('curls', 2), beard: { id: 'full', c: 'same' }, ears: 'koala', look: 'bold' })); console.log('perf-worst', JSON.stringify(await p.evaluate(() => window.__h3d.info()))); await p.evaluate((s) => window.__h3d.show(s, 20), S({ skin: 4, hair: hairOf('short', 2), ears: 'cat', look: 'normal' })); console.log('perf-typical', JSON.stringify(await p.evaluate(() => window.__h3d.info()))); }
}
await browser.close();
