// Left/right symmetry check of the look overlays on the 3D animals (PROFILE-3D.md section 7e). Not shipped.
//   node scripts/profileart/a3d-asym.mjs <animal,animal..|all> [outJson] [--png dir]    env: M3D_TOOLS (sharp), A3D_PORT (harness server, default 8931), A3D_COLOURS (default sakura,ruri,wakaba), A3D_YAWS (default 0,30,45), A3D_W/H/DSF (default 390/560/3)
// Per animal / colour / look / yaw: the head close-up is rendered with the look and without it (same lighting); the pixels that differ are the look region (lashes, brow accents, swirls, blush, cheek clean-up).
// The connected look parts (diff mask components) are measured RELATIVE TO THE LENS OF THEIR OWN SIDE (the sunglasses are the symmetric reference; bbox of the two dark glass components), in lens heights, outwards positive:
//   u = outward distance from the lens centre, v = downward distance, n = area (px at analysis scale), ang = principal-axis angle (mirrored so a perfect pair is equal)
// and each left part is matched to the right part with the nearest (u, v). front: left vs right of the same render; +-a: the left parts of the render at +a against the right parts of the render at -a (and vice versa).
// Output per pair: du / dv = right minus left (units: % of the lens height), area ratio R/L, angle difference (deg); `worst` = max(|du|, |dv|) over the strong pairs (pixels whose colour changed by more than 110 summed over r, g, b = the sprites: brows, lashes, swirls; fur-fill patches and faint blush stay below) with both parts >= 60 px; `lone` = strong parts (>= 150 px) without a partner.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const nreq = createRequire('/opt/node-tools/'); const { chromium } = nreq('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const args = process.argv.slice(2); const pngIdx = args.indexOf('--png'); const pngDir = pngIdx >= 0 ? args.splice(pngIdx, 2)[1] : null; if (pngDir) mkdirSync(pngDir, { recursive: true });
const ALL = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];
const animals = !args[0] || args[0] === 'all' ? ALL : args[0].split(','); const outJson = args[1];
const PORT = process.env.A3D_PORT ?? '8931', COLOURS = (process.env.A3D_COLOURS ?? 'sakura,ruri,wakaba').split(','), YAWS = (process.env.A3D_YAWS ?? '0,30,45').split(',').map(Number);
const VW = +(process.env.A3D_W ?? 390), VH = +(process.env.A3D_H ?? 560), DSF = +(process.env.A3D_DSF ?? 3), LOOKS = ['soft', 'normal', 'bold'];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const DS = 2; // analysis resolution = render / DS
const raw = async (buf) => { const { data, info } = await sharp(buf).removeAlpha().resize(Math.round(VW * DSF / DS), Math.round(VH * DSF / DS), { kernel: 'nearest' }).raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const comps = (mask, w, h, minPx) => { const lab = new Int32Array(w * h), out = []; for (let s = 0; s < w * h; s++) { if (!mask[s] || lab[s]) continue; const id = out.length + 1, st = [s], mem = []; lab[s] = id; while (st.length) { const o = st.pop(); mem.push(o); const x = o % w, y = (o / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (mask[q] && !lab[q]) { lab[q] = id; st.push(q); } } } if (mem.length >= minPx) out.push(mem); else for (const o of mem) lab[o] = -1; } return out; };
const stats = (mem, w) => { let n = mem.length, cx = 0, cy = 0; let bx0 = 1e9, bx1 = -1e9; for (const o of mem) { const x = o % w; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); } for (const o of mem) { cx += o % w; cy += (o / w) | 0; } cx /= n; cy /= n; let sxx = 0, syy = 0, sxy = 0; for (const o of mem) { const dx = (o % w) - cx, dy = ((o / w) | 0) - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; } return { n, cx, cy, bx: (bx0 + bx1) / 2, ang: 0.5 * Math.atan2(2 * sxy, sxx - syy) * 180 / Math.PI, elong: (() => { const t = sxx + syy, d = Math.hypot(sxx - syy, 2 * sxy); return Math.sqrt(Math.max(1e-9, (t + d) / 2) / Math.max(1e-9, (t - d) / 2)); })() }; };
const flipMask = (m, w, h, ax) => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const xs = Math.round(2 * ax - x); if (xs >= 0 && xs < w) o[y * w + x] = m[y * w + xs]; } return o; };
const iouOf = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return u ? i / u : 1; };
const diffMag = (a, b) => { const m = new Float32Array(a.w * a.h); for (let o = 0; o < a.w * a.h; o++) m[o] = Math.abs(a.data[o * 3] - b.data[o * 3]) + Math.abs(a.data[o * 3 + 1] - b.data[o * 3 + 1]) + Math.abs(a.data[o * 3 + 2] - b.data[o * 3 + 2]); return m; };
const diffMask = (a, b, thr = 36) => { const m = new Uint8Array(a.w * a.h); for (let o = 0; o < a.w * a.h; o++) { const d = Math.abs(a.data[o * 3] - b.data[o * 3]) + Math.abs(a.data[o * 3 + 1] - b.data[o * 3 + 1]) + Math.abs(a.data[o * 3 + 2] - b.data[o * 3 + 2]); m[o] = d > thr ? 1 : 0; } return m; };
const darkMask = (a) => { const m = new Uint8Array(a.w * a.h); for (let o = 0; o < a.w * a.h; o++) m[o] = a.data[o * 3] + a.data[o * 3 + 1] + a.data[o * 3 + 2] < 200 ? 1 : 0; return m; };
const bestAxis = (m, w, h, ax0) => { let best = [-1, ax0]; for (let ax = ax0 - 40; ax <= ax0 + 40; ax += 0.5) { const s = iouOf(m, flipMask(m, w, h, ax)); if (s > best[0]) best = [s, ax]; } return best[1]; };
const rows = [];
const parts = (mask, mag, lensS, w, h) => { // lensS: [leftLens, rightLens] stats with bx, cy, h
  const mid = (lensS[0].bx + lensS[1].bx) / 2; const out = [];
  for (const c of comps(mask, w, h, 40)) { const s = stats(c, w); let mg = 0; for (const o of c) mg += mag[o]; mg /= c.length; const strong = true; const side = s.cx < mid ? 0 : 1; const L = lensS[side], hh = L.h; out.push({ side, u: (side === 0 ? L.bx - s.cx : s.cx - L.bx) / hh, v: (s.cy - L.cy) / hh, n: s.n, strong, ang: side === 0 ? -s.ang : s.ang, elong: s.elong }); } return out; };
const pairUp = (Lp, Rp) => { const pairs = [], usedR = new Set(); for (const l of Lp) { let best = -1, bd = 1e9; Rp.forEach((r, i) => { if (usedR.has(i)) return; const d = Math.hypot(l.u - r.u, l.v - r.v); if (d < bd) { bd = d; best = i; } }); if (best >= 0 && bd < 0.9) { usedR.add(best); const r = Rp[best]; let da = r.ang - l.ang; da = ((da + 270) % 180) - 90; pairs.push({ strong: l.strong && r.strong, v: +l.v.toFixed(2), du: Math.round((r.u - l.u) * 100), dv: Math.round((r.v - l.v) * 100), area: +(r.n / l.n).toFixed(2), dAng: Math.round(da), nL: l.n, nR: r.n }); } else if (l.n >= 150 && l.strong) pairs.push({ v: +l.v.toFixed(2), lone: 'L', nL: l.n }); } Rp.forEach((r, i) => { if (!usedR.has(i) && r.n >= 150 && r.strong) pairs.push({ v: +r.v.toFixed(2), lone: 'R', nR: r.n }); }); return pairs; };
const lensStats = (g) => { const cs = comps(darkMask(g), g.w, g.h, 60).sort((a, b) => b.length - a.length).slice(0, 2).map((m) => { const s = stats(m, g.w); let y0 = 1e9, y1 = -1e9; for (const o of m) { const y = (o / g.w) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { ...s, cy: (y0 + y1) / 2, h: y1 - y0 }; }).sort((a, b) => a.bx - b.bx); return cs.length === 2 ? cs : null; };
for (const animal of animals) {
  const page = await (await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DSF })).newPage();
  await page.goto(`http://localhost:${PORT}/page.html?base=data&animal=${animal}&w=${VW}&h=${VH}&dsf=${DSF}`); await page.waitForFunction(() => window.__a3d?.ready, null, { timeout: 120000 });
  const shot = async (colour, yaw, look) => { await page.evaluate((j) => window.__a3d.show(j.colour, j.yaw, { dist: 4.6, fov: 10.5, y: 0.78, x: 0, look: j.look }), { colour, yaw, look }); return raw(await page.screenshot()); };
  for (const colour of COLOURS) {
    const yaws = [...new Set(YAWS.flatMap((y) => [y, -y]))]; const base = {}, lens = {}; for (const yaw of yaws) { base[yaw] = await shot(colour, yaw, null); lens[yaw] = lensStats(base[yaw]); }
    for (const look of LOOKS) {
      const P = {}; for (const yaw of yaws) { const g = await shot(colour, yaw, look); const m = diffMask(g, base[yaw], 110); if (lens[yaw]) P[yaw] = parts(m, diffMag(g, base[yaw]), lens[yaw], g.w, g.h); if (pngDir && yaw === 0) { const w = g.w, h = g.h, buf = Buffer.alloc(w * h * 3); for (let o = 0; o < w * h; o++) { const v = m[o] ? 255 : 0; buf[o * 3] = v; buf[o * 3 + 1] = m[o] ? 60 : 0; buf[o * 3 + 2] = v; } await sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toFile(`${pngDir}/${animal}-${colour}-${look}-mask.png`); } }
      for (const yaw of YAWS) {
        if (!P[yaw] || !P[-yaw]) { rows.push({ animal, colour, look, view: yaw ? `+-${yaw}` : 'front', error: 'no lenses' }); continue; }
        const pairs = yaw === 0 ? pairUp(P[0].filter((p) => p.side === 0), P[0].filter((p) => p.side === 1)) : [...pairUp(P[yaw].filter((p) => p.side === 0), P[-yaw].filter((p) => p.side === 1)), ...pairUp(P[-yaw].filter((p) => p.side === 0), P[yaw].filter((p) => p.side === 1))];
        const big = pairs.filter((p) => !p.lone && p.strong && p.nL >= 60 && p.nR >= 60); const worst = Math.max(0, ...big.map((p) => Math.max(Math.abs(p.du), Math.abs(p.dv)))); const lone = pairs.filter((p) => p.lone).length;
        rows.push({ animal, colour, look, view: yaw ? `+-${yaw}` : 'front', worst, lone, pairs });
      }
    }
  }
  await page.context().close(); console.log(animal, 'done');
}
await browser.close();
const fmt = (r) => r.error ? `${r.animal} ${r.colour} ${r.look} ${r.view} ${r.error}` : `${r.animal.padEnd(8)} ${r.colour.padEnd(7)} ${r.look.padEnd(6)} ${r.view.padEnd(5)} worst ${String(r.worst).padStart(3)}%  lone ${r.lone}  ` + r.pairs.map((p) => (p.lone ? `[v${p.v} ONLY-${p.lone} ${p.nL ?? p.nR}px]` : `[${p.strong ? '' : '~'}v${p.v} du${p.du} dv${p.dv} A${p.area} a${p.dAng} n${p.nL}/${p.nR}]`)).join(' ');
for (const r of rows) console.log(fmt(r));
if (outJson) writeFileSync(outJson, JSON.stringify(rows, null, 1));
