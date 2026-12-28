// Round 6 QA sheets of the human 3D (PROFILE-HUMAN-3D.md "Round 6"): COMMON people first, then rare cases, human vs animal, cuteness before / after, turn video. Not shipped.
//   node scripts/profileart/h3q-shots.mjs <outdir> <mode,mode..>     env: H3Q_PORT (harness of the CURRENT build, default 8951), H3Q_PORT_BEFORE (harness of the previous build, default 8952), M3D_TOOLS (sharp)
// modes: common (front / 3-4 / back of 8 ordinary people, iPhone 390x844 dsf 3), sizes (one person at 390 / 360 / 430 / 820), rare, vs (human next to dog / cat / rabbit), cute (before | after heads), hair (hairstyle lineup x 4 natural colours), video (turn mp4), metrics
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, modesArg = 'common'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const PORT = process.env.H3Q_PORT ?? '8951', PORT_B = process.env.H3Q_PORT_BEFORE ?? '8952';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const cache = {};
const open = async (kind, w, h, d, port = PORT) => { const key = `${kind}-${w}-${h}-${d}-${port}`; if (cache[key]) return cache[key];
  const p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d })).newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await p.goto(`http://localhost:${port}/${kind === 'animal' ? 'animal' : 'page'}.html?w=${w}&h=${h}&dsf=${d}`); await p.waitForFunction((k) => (k === 'animal' ? window.__a3d?.ready : window.__h3d?.ready), kind, { timeout: 300000 }); return (cache[key] = p); };
const DS = +(process.env.H3Q_DSF ?? 3); const shoot = async (spec, yaw = 0, o = {}, w = 390, h = 844, d = DS, port = PORT) => { const p = await open('page', w, h, d, port); await p.evaluate(([s, y, oo]) => window.__h3d.show(s, y, oo), [spec, yaw, o]); return p.screenshot(); };
const animal = async (a, colour, yaw = 0, o = {}, w = 390, h = 844, d = DS) => { const p = await open('animal', w, h, d); await p.evaluate(([a, c, y, oo]) => window.__a3d.show(a, c, 'normal', y, oo), [a, colour, yaw, o]); return p.screenshot(); };
const grid = async (tiles, cols, tw, th, file, bg = '#e8e0c8', q = 86) => { const rows = Math.ceil(tiles.length / cols), comps = []; for (const [i, t] of tiles.entries()) comps.push({ input: await sharp(t).resize(tw, th, { fit: 'fill' }).toBuffer(), left: (i % cols) * tw, top: Math.floor(i / cols) * th });
  const buf = await sharp({ create: { width: tw * cols, height: th * rows, channels: 3, background: bg } }).composite(comps).png().toBuffer(); await sharp(buf).jpeg({ quality: q }).toFile(file); console.log('wrote', file); };
const P = (skin, hair, hc, ears, color, extra = {}) => ({ skin, hair: hair ? { id: hair, c: hc } : null, beard: null, cover: null, ears, color, look: 'normal', ...extra });
// the 8 COMMON people: natural black / dark brown / brown / light brown hair, short / pixie / wavy / bob / long / ponytail, a few ordinary beards, ordinary skin tones (0-7)
export const COMMON = [
  P(1, 'long', 0, 'cat', 'sakura', { look: 'soft' }), P(2, 'short', 0, 'dog', 'sky'), P(3, 'bob', 1, 'rabbit', 'mint', { look: 'soft' }), P(5, 'short', 1, 'wolf', 'ruri', { beard: { id: 'full', c: 'same' } }),
  P(0, 'ponytail', 2, 'dog', 'tamago', { look: 'soft' }), P(4, 'wavy', 2, 'cat', 'coral', { beard: { id: 'moustache', c: 'same' } }), P(7, 'long', 1, 'deer', 'fuji', { look: 'soft' }), P(6, 'pixie', 3, 'koala', 'wakaba', { beard: { id: 'stubble', c: 'same' } }),
];
export const RARE = [
  P(3, null, 0, 'cat', 'sakura'), P(8, 'curls', 0, 'dog', 'sky'), P(2, 'bun', 10, 'rabbit', 'mint', { look: 'soft' }), P(4, null, 0, 'deer', 'fuji', { cover: { id: 'hijab', c: 'robe' } }),
  P(6, null, 0, 'hamster', 'tamago', { cover: { id: 'turban', c: 4 } }), P(1, 'long', 13, 'sheep', 'coral', { look: 'soft' }), P(9, 'short', 9, 'koala', 'wakaba', { beard: { id: 'goatee', c: 'same' } }), P(5, 'wavy', 11, 'wolf', 'ruri', { look: 'bold' }),
];
const HEAD = { y: 0.86, span: 0.5 };
if (process.env.H3Q_LIB) { await browser.close(); process.exit(0); }
for (const mode of modesArg.split(',')) {
  if (mode === 'common' || mode === 'rare') { const L = mode === 'common' ? COMMON : RARE;
    const f = []; for (const s of L) f.push(await shoot(s, 0)); await grid(f, 4, 292, 632, `${out}/h6-${mode}-front.jpg`);
    const q = []; for (const s of L) q.push(await shoot(s, 35)); await grid(q, 4, 292, 632, `${out}/h6-${mode}-3q.jpg`);
    const bk = []; for (const s of L) bk.push(await shoot(s, 180)); await grid(bk, 4, 292, 632, `${out}/h6-${mode}-back.jpg`);
    const hd = []; for (const s of L) hd.push(await shoot(s, 0, HEAD, 390, 520, 3)); await grid(hd, 4, 292, 390, `${out}/h6-${mode}-heads.jpg`); }
  if (mode === 'phone') { const t = []; for (const [s, y] of [[COMMON[0], 0], [COMMON[1], 25], [COMMON[3], 0], [COMMON[2], 150]]) t.push(await shoot(s, y)); await grid(t, 4, 390, 844, `${out}/h6-phone-390x844.jpg`, '#e8e0c8', 88); }
  if (mode === 'sizes') { const s = COMMON[1], t = []; for (const [w, h, d] of [[390, 844, 3], [360, 780, 3], [430, 932, 3], [820, 1180, 2]]) { const b = await shoot(s, 25, {}, w, h, d); t.push(await sharp(b).resize(Math.round((h > 1000 ? 400 : 330) * w / h), h > 1000 ? 400 : 330).toBuffer()); } await grid(t, 4, 280, 640, `${out}/h6-common-sizes.jpg`); }
  if (mode === 'vs') { const pairs = [[P(2, 'short', 1, 'dog', 'ruri'), 'dog'], [P(1, 'long', 0, 'cat', 'ruri', { look: 'soft' }), 'cat'], [P(3, 'bob', 1, 'rabbit', 'ruri'), 'rabbit']]; const t = [];
    for (const [s, a] of pairs) { t.push(await shoot(s, 0)); t.push(await animal(a, 'ruri', 0)); } await grid(t, 6, 195, 422, `${out}/h6-vs-animal.jpg`);
    const h = []; for (const [s, a] of pairs) { h.push(await shoot(s, 0, HEAD, 390, 520, 3)); h.push(await animal(a, 'ruri', 0, { y: 0.79, dist: 0.5 / (2 * Math.tan((22 * Math.PI) / 360)) }, 390, 520, 3)); } await grid(h, 6, 195, 260, `${out}/h6-vs-animal-heads.jpg`); }
  if (mode === 'cute') { const specs = [COMMON[1], COMMON[2], COMMON[0]], t = []; for (const s of specs) for (const port of [PORT_B, PORT]) t.push(await shoot(s, 0, HEAD, 390, 520, 3, port)); for (const s of specs.slice(0, 2)) for (const port of [PORT_B, PORT]) t.push(await shoot(s, 40, HEAD, 390, 520, 3, port)); await grid(t, 4, 292, 390, `${out}/h6-cute-before-after.jpg`); }
  if (mode === 'hair') { const ids = ['short', 'pixie', 'wavy', 'bob', 'long', 'ponytail'], t = []; for (const c of [0, 1, 2, 3]) for (const id of ids) t.push(await shoot(P(2, id, c, null, 'sakura', { look: 'soft' }), 0, { y: 0.8, span: 0.75 }, 390, 520, 2)); await grid(t, 6, 260, 347, `${out}/h6-hair-colours.jpg`); }
  if (mode === 'video') { const dir = mkdtempSync(`${tmpdir()}/h3qv-`), N = +(process.env.H3Q_FRAMES ?? 12); let k = 0; for (const s of COMMON) for (let i = 0; i < N; i++, k++) await sharp(await shoot(s, (i * 360) / N, {}, 390, 844, 1)).png().toFile(`${dir}/f${String(k).padStart(3, '0')}.png`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${dir}/f%03d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', `${out}/h6-common-turn.mp4`]); rmSync(dir, { recursive: true, force: true }); console.log('wrote video'); }
}
await browser.close();
