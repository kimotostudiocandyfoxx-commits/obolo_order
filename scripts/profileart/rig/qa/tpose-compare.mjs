// OLD vs NEW animal, same poses, iPhone 390x844 dsf 3 (CPU skinning + software raster, albedo only, flat light, back faces tinted: folded cloth shows). Contact sheets:  rows = OLD front / NEW front / OLD q34 / NEW q34 ... per pose group.
//   node qa/tpose-compare.mjs <outdir> [--old wolf] [--new wolfT] [--src <dir of the unskinned NEW glb>] [--masks <dir>] [--poses <dir with pg-walk.json pg-idle.json pg-seat.json>] [--dsf 3] [--only stand,T,...] [--weights build|keep]  (keep = the skinned twin <src>/keepw/<new>.glb with the weights it carries: plumbing check of the bind matrices)
//   poses: stand (identity) | T (arm bind of the T body) | salute 1.4 / 1.9 / 2.3 (stagesweep) | walk a / walk b | idle | ride (sit-on-trike bones of qa/seatpose.sh jupiter, bones only) ; qa/posegen.sh / seatpose.sh make the json.
// NEW = build from the unskinned <src>/<new>.glb with the fits.json entry <new> (T / A bind: skeleton.mjs weightFit + bindIbms), i.e. exactly what build.mjs would ship.
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
process.env.NO_MAIN = '1';
const { loadModel, skinPose, raster } = await import('./cpurender.mjs'); const { sharp: getSharp } = await import('../mesh.mjs'); const sharp = getSharp();
const argv = process.argv.slice(2); const out = argv[0]; const opt = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
const OLD = opt('old', 'wolf'), NEW = opt('new', 'wolfT'), SRC = opt('src', '/tmp/claude-0/tpose-syn'), MASKS = opt('masks', SRC), PG = opt('poses', '/tmp/claude-0/tpose-media1'), DSF = +opt('dsf', '3'), WMODE = opt('weights', 'build'), ONLY = opt('only', '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const rd = (f) => (existsSync(f) ? JSON.parse(readFileSync(f)) : []);
const walk = rd(`${PG}/pg-walk.json`), idle = rd(`${PG}/pg-idle.json`), seat = rd(`${PG}/pg-seat.json`);
const TZ = Math.PI / 2 - Math.atan2(0.035, 0.16); // upper-arm z (rad) from the standing arm (12 deg outward) to horizontal
const salute = (a) => ({ upperArmL: [-a, 0, 0.2], foreArmL: [-Math.min(1.2, a * 0.5), 0, 0], upperArmR: [-a * 0.5, 0, -0.1] });
const POSES = [
  ['stand', {}, 'n'], ['T', { upperArmL: [0, 0, TZ], upperArmR: [0, 0, -TZ] }, 'w'],
  ['salute1.4', salute(1.4), 'n'], ['salute1.9', salute(1.9), 'n'], ['salute2.3', salute(2.3), 'n'],
  ['walk-a', walk[0]?.[1], 'n'], ['walk-b', walk[3]?.[1], 'n'], ['idle', idle[0]?.[1], 'n'], ['ride', seat[2]?.[1], 'n'],
].filter((p) => p[1] && (!ONLY.length || ONLY.includes(p[0])));
const CAM = { n: { dist: 3.1, y: 0.5 }, w: { dist: 5.4, y: 0.55 } }; const VIEWS = [['front', 0, 4], ['q34', 38, 10]];
const W = 390 * DSF, H = 844 * DSF, TW = 390; // tiles are stored at 390 px wide (= 1 css px per px), the full-res frames only for --full
const models = {};
process.env.RIG_SRC = WMODE === 'keep' ? `${SRC}/keepw` : SRC; process.env.RIG_MASKS = MASKS; models.new = await loadModel(NEW, WMODE === 'keep' ? 'glb' : 'build'); delete process.env.RIG_SRC; delete process.env.RIG_MASKS; models.old = await loadModel(OLD, 'build');
const label = (t) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="26"><rect width="${TW}" height="26" fill="#1b1530" opacity="0.85"/><text x="8" y="18" font-family="sans-serif" font-size="15" fill="#fff">${t}</text></svg>`);
const cell = async (which, pose, view) => { const M = models[which]; const { pos } = skinPose(M, pose[1]); const c = CAM[pose[2]]; const { buf, w, h } = raster(M, pos, `v:${view[1]}/${view[2]}/${c.dist}/${c.y}`, W, H, 1); return sharp(Buffer.from(buf), { raw: { width: w, height: h, channels: 3 } }).resize(TW, Math.round(TW * 844 / 390)).extract({ left: 0, top: 70, width: TW, height: 640 }).composite([{ input: label(`${which === 'old' ? 'OLD ' + OLD : 'NEW ' + NEW}  ${pose[0]}  ${view[0]}`), left: 0, top: 0 }]).png().toBuffer(); };
const tiles = {}; for (const p of POSES) for (const v of VIEWS) for (const k of ['old', 'new']) { tiles[`${p[0]}|${v[0]}|${k}`] = await cell(k, p, v); console.error(p[0], v[0], k); }
// sheets: one per view, rows OLD / NEW, columns = poses (4-5 per sheet)
const per = 5; for (const v of VIEWS) for (let s = 0; s * per < POSES.length; s++) {
  const ps = POSES.slice(s * per, s * per + per); const comp = []; ps.forEach((p, ci) => ['old', 'new'].forEach((k, ri) => comp.push({ input: tiles[`${p[0]}|${v[0]}|${k}`], left: ci * TW, top: ri * 640 })));
  await sharp({ create: { width: TW * ps.length, height: 1280, channels: 3, background: '#efe6cc' } }).composite(comp).jpeg({ quality: 88 }).toFile(`${out}/compare-${v[0]}-${s + 1}.jpg`);
}
console.log('sheets in', out);
