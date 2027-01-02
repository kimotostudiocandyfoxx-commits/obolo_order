// WHISKERS (cat, hamster): thin dark lines found with a black top-hat (closing - gray), not with colour rules.
//   node whiskers.mjs trace  <animal> <original.jpg> <measure.json> <marksDir>     -> adds a `whiskersL/R` mark with tapered strokes (points in head-width units) to <marksDir>/<animal>.marks.json
//   node whiskers.mjs remove <animal> <front.jpg> <measure.json> <out.jpg>         -> the same lines inpainted away (for the bare-body picture: whiskers stick out past the head outline and Tripo would smear them)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const sharp = createRequire(process.env.SHARP_FROM ?? '/tmp/claude-0/m3d-tools/')('sharp');
const [mode, animal, img, mfile, out] = process.argv.slice(2); const M = JSON.parse(fs.readFileSync(mfile)); const { HW, eyeY, cx } = M.px;
const { data, info } = await sharp(img).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
const gray = new Float32Array(W * H); for (let i = 0; i < W * H; i++) gray[i] = 0.3 * data[i * 3] + 0.59 * data[i * 3 + 1] + 0.11 * data[i * 3 + 2];
// bounds of the search window (head widths): below the eye line, outside the muzzle centre
const y0 = Math.round(eyeY + 0.0 * HW), y1 = Math.round(eyeY + 0.27 * HW), xin = Math.round(0.17 * HW), xout = Math.round(0.78 * HW);
// grey closing radius 2 (dilate then erode, 5x5) -> top-hat
const dil = new Float32Array(W * H), clo = new Float32Array(W * H); const R = 2;
for (let y = y0 - 6; y <= y1 + 6; y++) for (let x = Math.round(cx - xout) - 6; x <= Math.round(cx + xout) + 6; x++) { let m = -1; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) m = Math.max(m, gray[(y + dy) * W + x + dx]); dil[y * W + x] = m; }
for (let y = y0 - 3; y <= y1 + 3; y++) for (let x = Math.round(cx - xout) - 3; x <= Math.round(cx + xout) + 3; x++) { let m = 999; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) m = Math.min(m, dil[(y + dy) * W + x + dx]); clo[y * W + x] = m; }
const thr = +(process.env.THR ?? 22); const cand = new Uint8Array(W * H);
// silhouette: not near-white connected to the border (for the outline guard)
const bg = new Uint8Array(W * H); const st = []; for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1); while (st.length) { const i = st.pop(); if (bg[i] || Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) < 232) continue; bg[i] = 1; const x = i % W, y = (i / W) | 0; if (x > 0) st.push(i - 1); if (x < W - 1) st.push(i + 1); if (y > 0) st.push(i - W); if (y < H - 1) st.push(i + W); }
const dbg = new Int16Array(W * H).fill(99); { let q = []; for (let i = 0; i < W * H; i++) if (bg[i]) { dbg[i] = 0; q.push(i); } for (let k = 0; k < 6; k++) { const nq = []; for (const i of q) { const x = i % W, y = (i / W) | 0; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && dbg[j] === 99) { dbg[j] = k + 1; nq.push(j); } } q = nq; } }
for (let y = y0; y <= y1; y++) for (let x = Math.round(cx - xout); x <= Math.round(cx + xout); x++) { const u = Math.abs(x - cx); if (u < xin) continue; if (mode === 'trace' && M.px.lens.some((l) => Math.hypot((x - l.cx) / (l.rx + 0.03 * HW), (y - l.cy) / (l.ry + 0.03 * HW)) < 1)) continue; const i = y * W + x; if (clo[i] - gray[i] > thr && dbg[i] > 9) cand[i] = 1; }
// whiskers beyond the head outline (on the white): per row find the outline as the first run of >= 4 non-background pixels seen from outside, everything non-background outside it is whisker
const outside = new Uint8Array(W * H); for (let y = y0 - 4; y <= y1 + 8; y++) for (const dir of [-1, 1]) { let x = dir < 0 ? 2 : W - 3; let run = 0, edge = null; const xs = []; while (x > 1 && x < W - 2) { const nb = !bg[y * W + x]; if (nb) { run++; xs.push(x); if (run >= 4) { edge = x - dir * 3; break; } } else { run = 0; xs.length = 0; } x += dir === -1 ? 1 : -1; } if (edge === null) continue; let xx = dir < 0 ? 2 : W - 3; while (dir < 0 ? xx < edge : xx > edge) { if (!bg[y * W + xx]) outside[y * W + xx] = 1; xx += dir < 0 ? 1 : -1; } }
for (let i = 0; i < W * H; i++) if (outside[i]) cand[i] = 1;
// components (8-neighbour), keep the long thin ones
const seen = new Uint8Array(W * H); const comps = []; for (let i = 0; i < W * H; i++) { if (!cand[i] || seen[i]) continue; const stk = [i]; seen[i] = 1; const pts = []; while (stk.length) { const p = stk.pop(); pts.push(p); const px = p % W, py = (p / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = (py + dy) * W + px + dx; if (q >= 0 && q < W * H && cand[q] && !seen[q]) { seen[q] = 1; stk.push(q); } } } let a = 1e9, b = -1; for (const p of pts) { const x = p % W; a = Math.min(a, x); b = Math.max(b, x); } if (b - a > 0.05 * HW && pts.length > 20) comps.push({ pts, len: b - a }); }
console.error(animal, 'whisker components', comps.length, comps.map((c) => c.len).join(','));
if (mode === 'remove') {
  const mask = new Uint8Array(W * H); for (const c of comps) for (const p of c.pts) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = p + dy * W + dx; if (q >= 0 && q < W * H && dbg[q] > 2) mask[q] = 1; }
  const f = Float32Array.from(data); const idx = []; for (let i = 0; i < W * H; i++) if (mask[i]) idx.push(i); for (const i of idx) { const y = (i / W) | 0; let xx = i % W; while (xx > 0 && mask[y * W + xx]) xx--; for (let k = 0; k < 3; k++) f[i * 3 + k] = f[(y * W + xx) * 3 + k]; }
  for (let it = 0; it < 300; it++) for (const i of idx) for (let k = 0; k < 3; k++) f[i * 3 + k] = (f[(i - 1) * 3 + k] + f[(i + 1) * 3 + k] + f[(i - W) * 3 + k] + f[(i + W) * 3 + k]) / 4;
  const buf = Buffer.alloc(W * H * 3); for (let i = 0; i < W * H * 3; i++) buf[i] = Math.max(0, Math.min(255, Math.round(f[i]))); await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 96 }).toFile(out); console.error('removed', idx.length, 'px');
} else {
  // trace: each component -> centre line (8 bins along its PCA axis) with width from the local thickness, ends tapered by the renderer
  const file = `${out}/${animal}.marks.json`; const K = JSON.parse(fs.readFileSync(file)); K.marks = K.marks.filter((m) => !m.name.startsWith('whisk')); const strokes = { L: [], R: [] };
  for (const c of comps) { let mx = 0, my = 0; for (const p of c.pts) { mx += p % W; my += (p / W) | 0; } mx /= c.pts.length; my /= c.pts.length; let sxx = 0, syy = 0, sxy = 0; for (const p of c.pts) { const dx = (p % W) - mx, dy = ((p / W) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; } const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy); const ax = Math.cos(ang), ay = Math.sin(ang);
    const tt = c.pts.map((p) => ((p % W) - mx) * ax + (((p / W) | 0) - my) * ay); const t0 = Math.min(...tt), t1 = Math.max(...tt); const NB = 9; const line = []; for (let b = 0; b < NB; b++) { const lo = t0 + ((t1 - t0) * b) / NB, hi = t0 + ((t1 - t0) * (b + 1)) / NB; const ps = []; c.pts.forEach((p, j) => { if (tt[j] >= lo && tt[j] <= hi) ps.push(((p % W) - mx) * -ay + (((p / W) | 0) - my) * ax); }); if (!ps.length) continue; const cen = ps.reduce((s_, v) => s_ + v, 0) / ps.length; const tm = (lo + hi) / 2; line.push({ x: mx + ax * tm - ay * cen, y: my + ay * tm + ax * cen }); }
    // darkness -> colour
    let cr = 0, cg = 0, cb = 0; for (const p of c.pts) { cr += data[p * 3]; cg += data[p * 3 + 1]; cb += data[p * 3 + 2]; } cr /= c.pts.length; cg /= c.pts.length; cb /= c.pts.length; const wpx = c.pts.length / Math.max(1, t1 - t0);
    const side = mx < cx ? 'L' : 'R'; strokes[side].push({ pts: line.map((q, i) => ({ u: +((q.x - cx) / HW).toFixed(4), dy: +((q.y - eyeY) / HW).toFixed(4), w: +(Math.max(1.2, wpx) / HW).toFixed(4) })), colour: [Math.round(cr), Math.round(cg), Math.round(cb)], len: +((t1 - t0) / HW).toFixed(4) }); }
  for (const s of ['L', 'R']) K.marks.push({ name: `whiskers${s}`, kind: 'strokes', u: 0, dy: 0, w: 0, h: 0, file: '', px: [0, 0, 1, 1], colour: [60, 40, 30], bg: [0, 0, 0], strokes: strokes[s] });
  fs.writeFileSync(file, JSON.stringify(K, null, 1)); console.error('traced', strokes.L.length, strokes.R.length);
}
