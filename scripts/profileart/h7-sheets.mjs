// Hair round 7 QA sheets (PROFILE-HUMAN-3D.md "Round 7"): node h7-sheets.mjs <outdir> <modes>   env H7_PORT (current build, default 8962), H7_PORT_OLD (round-6 build, default 8961), M3D_TOOLS (sharp)
// modes: common (8 ordinary people before | after, iPhone 390x844 dsf 3), compare (same style: round 6 | procedural v2 | sheet hull | Tripo estimate), vs (human next to dog / cat / rabbit), turn (mp4), colours (natural + other colours), phone (4 people at native size)
import { createRequire } from 'node:module'; import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, modesArg = 'common'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const PORT = process.env.H7_PORT ?? '8962', OLD = process.env.H7_PORT_OLD ?? '8961', DS = +(process.env.H7_DSF ?? 3);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const cache = {}; const open = async (kind, w, h, d, port) => { const k = `${kind}-${w}-${h}-${d}-${port}`; if (cache[k]) return cache[k]; const p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d })).newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await p.goto(`http://localhost:${port}/${kind === 'animal' ? 'animal' : 'page'}.html?w=${w}&h=${h}&dsf=${d}`); await p.waitForFunction((x) => (x === 'animal' ? window.__a3d?.ready : window.__h3d?.ready), kind, { timeout: 300000 }); return (cache[k] = p); };
const shoot = async (spec, yaw = 0, o = {}, w = 390, h = 844, d = DS, port = PORT) => { const p = await open('page', w, h, d, port); await p.evaluate(([s, y, oo]) => window.__h3d.show(s, y, oo), [spec, yaw, o]); return p.screenshot(); };
const animal = async (a, colour, yaw = 0, o = {}, w = 390, h = 844, d = DS) => { const p = await open('animal', w, h, d, PORT); await p.evaluate(([a, c, y, oo]) => window.__a3d.show(a, c, 'normal', y, oo), [a, colour, yaw, o]); return p.screenshot(); };
const label = (t, w, h = 40, fs = 22, bg = '#3b2f2f', fg = '#fff') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/><text x="${w / 2}" y="${h / 2 + fs / 3}" font-size="${fs}" font-family="sans-serif" fill="${fg}" text-anchor="middle">${t}</text></svg>`);
const grid = async (tiles, cols, tw, th, file, bg = '#e8e0c8', labels = null) => { const lh = labels ? 36 : 0, rows = Math.ceil(tiles.length / cols), comps = [];
  for (const [i, t] of tiles.entries()) { const l = (i % cols) * tw, tp = Math.floor(i / cols) * (th + lh); comps.push({ input: await sharp(t).resize(tw, th, { fit: 'fill' }).toBuffer(), left: l, top: tp + lh }); if (labels?.[i]) comps.push({ input: label(labels[i], tw, lh, 17), left: l, top: tp }); }
  await sharp({ create: { width: tw * cols, height: (th + lh) * rows, channels: 3, background: bg } }).composite(comps).jpeg({ quality: 88 }).toFile(file); console.log('wrote', file); };
const P = (skin, hair, hc, ears, color, extra = {}) => ({ skin, hair: hair ? { id: hair, c: hc } : null, beard: null, cover: null, ears, color, look: 'normal', ...extra });
// the 8 ordinary people: natural black / dark brown / brown / light brown, short .. long, women and men; `old` = the nearest round-6 style id
export const COMMON = [
  [P(1, 'long', 0, 'cat', 'sakura', { look: 'soft' }), 'long'], [P(3, 'bob', 1, 'rabbit', 'mint', { look: 'soft' }), 'bob'], [P(0, 'ponytail', 2, 'dog', 'tamago', { look: 'soft' }), 'ponytail'], [P(6, 'pixie', 3, 'koala', 'wakaba', { look: 'soft' }), 'pixie'],
  [P(2, 'sidepart', 1, 'dog', 'sky'), 'short'], [P(5, 'undercut', 0, 'wolf', 'ruri', { beard: { id: 'stubble', c: 'same' } }), 'short'], [P(4, 'curly', 2, 'cat', 'coral'), 'wavy'], [P(7, 'crop', 1, 'deer', 'fuji'), 'short'],
];
const HEAD = { y: 0.86, span: 0.5 };
const olds = (s, old) => ({ ...s, hair: s.hair ? { ...s.hair, id: old } : null });
for (const mode of modesArg.split(',')) {
  if (mode === 'common') { for (const [yaw, nm] of [[0, 'front'], [35, '3q'], [180, 'back']]) { const t = [], lb = []; for (const [s, o] of COMMON) { t.push(await shoot(olds(s, o), yaw, {}, 390, 844, DS, OLD)); lb.push(`before ${s.hair.id}`); } for (const [s] of COMMON) { t.push(await shoot(s, yaw)); lb.push(`after ${s.hair.id}`); } await grid(t, 8, 195, 422, `${out}/h7-common-${nm}.jpg`, '#e8e0c8', lb); }
    const h = []; for (const [s, o] of COMMON) h.push(await shoot(olds(s, o), 0, HEAD, 390, 520, DS, OLD)); for (const [s] of COMMON) h.push(await shoot(s, 0, HEAD, 390, 520, DS)); await grid(h, 8, 195, 260, `${out}/h7-common-heads.jpg`); }
  if (mode === 'phone') { const t = []; for (const [i, y] of [[0, 0], [1, 25], [4, 0], [6, 150]]) t.push(await shoot(COMMON[i][0], y)); await grid(t, 4, 390, 844, `${out}/h7-phone-390x844.jpg`); }
  if (mode === 'compare') { const rows = [[P(1, 'long', 1, 'cat', 'sakura', { look: 'soft' }), 'long', 'long'], [P(2, 'sidepart', 1, 'dog', 'ruri'), 'short', 'male side part'], [P(3, 'bob', 1, 'rabbit', 'mint', { look: 'soft' }), 'bob', 'bob']]; const t = [], lb = [];
    for (const [s, old, nm] of rows) for (const yaw of [0, 40]) { t.push(await shoot(olds(s, old), yaw, {}, 390, 844, 2, OLD)); lb.push(`${nm}: round 6 shell`); t.push(await shoot({ ...s, hairMode: 'shell' }, yaw, {}, 390, 844, 2)); lb.push('(c) shells v2 ¥0'); t.push(await shoot(s, yaw, {}, 390, 844, 2)); lb.push('(b) sheet+hull ¥8.6'); }
    await grid(t, 6, 195, 422, `${out}/h7-method-compare.jpg`, '#e8e0c8', lb); }
  if (mode === 'vs') { const pairs = [[P(2, 'sidepart', 1, 'dog', 'ruri'), 'dog'], [P(1, 'long', 0, 'cat', 'ruri', { look: 'soft' }), 'cat'], [P(3, 'bob', 1, 'rabbit', 'ruri', { look: 'soft' }), 'rabbit']]; const t = [];
    for (const [s, a] of pairs) { t.push(await shoot(s, 0)); t.push(await animal(a, 'ruri', 0)); } await grid(t, 6, 195, 422, `${out}/h7-vs-animal.jpg`);
    const h = []; for (const [s, a] of pairs) { h.push(await shoot(s, 0, HEAD, 390, 520, 3)); h.push(await animal(a, 'ruri', 0, { y: 0.79, dist: 0.5 / (2 * Math.tan((22 * Math.PI) / 360)) }, 390, 520, 3)); } await grid(h, 6, 195, 260, `${out}/h7-vs-animal-heads.jpg`); }
  if (mode === 'colours') { const ids = ['long', 'bob', 'sidepart', 'curly'], t = [], lb = []; for (const c of [0, 1, 2, 3, 8, 10, 12]) for (const id of ids) { t.push(await shoot(P(2, id, c, null, 'sakura', { look: 'soft' }), 0, { y: 0.8, span: 0.75 }, 390, 520, 2)); lb.push(`${id} colour ${c}`); } await grid(t, 8, 150, 200, `${out}/h7-hair-colours.jpg`, '#e8e0c8', lb); }
  if (mode === 'turn') { const dir = mkdtempSync(`${tmpdir()}/h7v-`), N = +(process.env.H7_FRAMES ?? 12); let k = 0; for (const [s] of COMMON) for (let i = 0; i < N; i++, k++) await sharp(await shoot(s, (i * 360) / N, {}, 390, 844, 1)).png().toFile(`${dir}/f${String(k).padStart(3, '0')}.png`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${dir}/f%03d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', `${out}/h7-common-turn.mp4`]); rmSync(dir, { recursive: true, force: true }); console.log('wrote video'); }
}
await browser.close();
