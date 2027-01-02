// EXTRACT the face marks of an original animal picture as clean RGBA crops (exact shapes + soft watercolour tone), never redrawn:
//   node extract-marks.mjs <animal> <image> <measure.json> <outDir>      -> <outDir>/<animal>-<mark>.png + <outDir>/<animal>.marks.json (position / size in head-width units, origin = face centre on the eye line, dy down)
// method: window around the expected place -> local background colour (ring median) -> alpha = projection of (pixel - background) on the mark colour direction (Lab) -> crop. Lenses, rims, temples are masked out.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const sharp = createRequire(process.env.SHARP_FROM ?? '/tmp/claude-0/m3d-tools/')('sharp');
const [animal, file, mfile, outDir] = process.argv.slice(2); fs.mkdirSync(outDir, { recursive: true });
const M = JSON.parse(fs.readFileSync(mfile)); const { HW, eyeY, cx, lens, rimOuter } = M.px;
const { data, info } = await sharp(file).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
const rgb = (x, y) => { const i = (y * W + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
const lab = (r, g, b) => { const f = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; }; const R = f(r), G = f(g), B = f(b); const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883; const g3 = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * g3(Y) - 16, 500 * (g3(X) - g3(Y)), 200 * (g3(Y) - g3(Z))]; };
const inLens = (x, y) => lens.some((l) => Math.hypot(x - l.cx, y - l.cy) < rimOuter + 4) || (Math.abs(y - eyeY) < rimOuter * 0.55 && x > lens[0].cx && x < lens[1].cx) || (Math.abs(y - eyeY) < rimOuter * 0.35 && (x < lens[0].cx || x > lens[1].cx));
const P = (u, dy) => [cx + u * HW, eyeY + dy * HW];
// what to extract per animal: [name, kind, centre u, centre dy, w, h, options]   kinds: soft (blush / swirl tone), ink (dark strokes), spots (several small blobs)
const BLUSH = { wolf: null, fox: null };
const C = (name, kind, u, dy, w, h, o = {}) => ({ name, kind, u, dy, w, h, ...o });
const mouthW = M.px.mouth ? { u: (M.px.mouth.cx - cx) / HW, dy: (M.px.mouth.cy - eyeY) / HW } : { u: 0, dy: 0.16 };
const sets = {
  wolf: [C('swirlL', 'soft', -0.32, 0.15, 0.2, 0.2), C('swirlR', 'soft', 0.32, 0.15, 0.2, 0.2), C('moon', 'soft', 0.0, -0.24, 0.2, 0.2), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.24, 0.12)],
  fox: [C('swirlL', 'soft', -0.33, 0.17, 0.2, 0.2), C('swirlR', 'soft', 0.33, 0.17, 0.2, 0.2), C('petals', 'soft', 0.0, -0.24, 0.24, 0.22), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.24, 0.12)],
  dog: [C('blushL', 'soft', -0.3, 0.17, 0.26, 0.2), C('blushR', 'soft', 0.3, 0.17, 0.26, 0.2), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.26, 0.12)],
  cat: [C('blushL', 'soft', -0.3, 0.17, 0.2, 0.17), C('blushR', 'soft', 0.3, 0.17, 0.2, 0.17), C('lashL', 'ink', -0.3, -0.03, 0.12, 0.16), C('lashR', 'ink', 0.3, -0.03, 0.12, 0.16), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.2, 0.12), C('whiskersL', 'ink', -0.43, 0.16, 0.2, 0.2), C('whiskersR', 'ink', 0.43, 0.16, 0.2, 0.2)],
  rabbit: [C('blushL', 'soft', -0.3, 0.17, 0.26, 0.2), C('blushR', 'soft', 0.3, 0.17, 0.26, 0.2), C('lashL', 'ink', -0.3, -0.03, 0.12, 0.16), C('lashR', 'ink', 0.3, -0.03, 0.12, 0.16), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.24, 0.12)],
  hamster: [C('blushL', 'soft', -0.3, 0.17, 0.26, 0.2), C('blushR', 'soft', 0.3, 0.17, 0.26, 0.2), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.24, 0.12), C('whiskersL', 'ink', -0.45, 0.14, 0.2, 0.2), C('whiskersR', 'ink', 0.45, 0.14, 0.2, 0.2)],
  koala: [C('blushL', 'soft', -0.3, 0.17, 0.26, 0.2), C('blushR', 'soft', 0.3, 0.17, 0.26, 0.2), C('lashL', 'ink', -0.3, -0.03, 0.12, 0.16), C('lashR', 'ink', 0.3, -0.03, 0.12, 0.16), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.2, 0.12)],
  deer: [C('blushL', 'soft', -0.3, 0.17, 0.26, 0.2), C('blushR', 'soft', 0.3, 0.17, 0.26, 0.2), C('lashL', 'ink', -0.3, -0.03, 0.12, 0.16), C('lashR', 'ink', 0.3, -0.03, 0.12, 0.16), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.24, 0.12)],
  sheep: [C('blushL', 'soft', -0.3, 0.17, 0.18, 0.15), C('blushR', 'soft', 0.3, 0.17, 0.18, 0.15), C('spiral', 'soft', 0.0, -0.3, 0.2, 0.2), C('mouth', 'ink', mouthW.u, mouthW.dy, 0.24, 0.16)],
}; void BLUSH;
const out = { animal, HW, eyeY, cx, marks: [] };
for (const m of sets[animal] ?? []) {
  const [wx, wy] = P(m.u, m.dy); const hw2 = Math.round((m.w * HW) / 2), hh2 = Math.round((m.h * HW) / 2); const x0 = Math.max(0, Math.round(wx) - hw2), x1 = Math.min(W - 1, Math.round(wx) + hw2), y0 = Math.max(0, Math.round(wy) - hh2), y1 = Math.min(H - 1, Math.round(wy) + hh2);
  // background = median Lab over the window border ring (pixels not masked)
  const ring = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const edge = x - x0 < 4 || x1 - x < 4 || y - y0 < 4 || y1 - y < 4; if (edge && !inLens(x, y)) ring.push(lab(...rgb(x, y))); }
  if (ring.length < 30) { console.error('skip', animal, m.name); continue; } const med = [0, 1, 2].map((k) => ring.map((v) => v[k]).sort((a, b) => a - b)[Math.floor(ring.length / 2)]);
  const dev = []; const de = new Float32Array((x1 - x0 + 1) * (y1 - y0 + 1)); let k = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++, k++) { if (inLens(x, y)) { de[k] = 0; continue; } const v = lab(...rgb(x, y)); de[k] = Math.hypot((v[0] - med[0]) * 0.8, v[1] - med[1], v[2] - med[2]); dev.push(de[k]); }
  dev.sort((a, b) => a - b); const p95 = dev[Math.floor(dev.length * 0.97)] ?? 0; const thr = Math.max(7, p95 * 0.3); if (p95 < 9) { console.error('no mark found', animal, m.name, 'p97', p95.toFixed(1)); continue; }
  // mark colour = mean of the strongest 8 % of the deviating pixels; alpha = projection on that direction
  const cols = []; k = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++, k++) if (de[k] >= p95 * 0.9 && !inLens(x, y)) cols.push([x, y]); let cr = 0, cg = 0, cb = 0; for (const [x, y] of cols) { const c = rgb(x, y); cr += c[0]; cg += c[1]; cb += c[2]; } cr /= cols.length; cg /= cols.length; cb /= cols.length; const cl = lab(cr, cg, cb); const dir = [cl[0] - med[0], cl[1] - med[1], cl[2] - med[2]]; const dn = dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2];
  const al = new Float32Array(de.length); let bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1; k = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++, k++) { if (inLens(x, y)) continue; const v = lab(...rgb(x, y)); const a = ((v[0] - med[0]) * dir[0] + (v[1] - med[1]) * dir[1] + (v[2] - med[2]) * dir[2]) / dn; const aa = Math.max(0, Math.min(1, a)); al[k] = aa < 0.07 ? 0 : aa; if (de[k] > thr && al[k] > 0.1) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); } }
  // keep only the main component(s) of the alpha: one blob (largest alpha mass) for soft / ink marks, all blobs near the window centre for lashes / petals / spots
  { const w = x1 - x0 + 1, h = y1 - y0 + 1; const lab_ = new Int32Array(w * h).fill(-1); const comps_ = []; for (let i = 0; i < w * h; i++) { if (lab_[i] >= 0 || al[i] <= 0.1) continue; const st = [i]; lab_[i] = comps_.length; let mass = 0, sx = 0, sy = 0; const cells = []; while (st.length) { const p = st.pop(); cells.push(p); mass += al[p]; sx += (p % w) * al[p]; sy += ((p / w) | 0) * al[p]; const px_ = p % w, py_ = (p / w) | 0; for (const q of [px_ > 0 ? p - 1 : -1, px_ < w - 1 ? p + 1 : -1, py_ > 0 ? p - w : -1, py_ < h - 1 ? p + w : -1]) if (q >= 0 && lab_[q] < 0 && al[q] > 0.1) { lab_[q] = comps_.length; st.push(q); } } comps_.push({ mass, cx: sx / mass, cy: sy / mass, cells }); }
    comps_.sort((p, q) => q.mass - p.mass); const multi = m.name.startsWith('lash') || m.name.startsWith('whisk') || m.name === 'petals' || m.name === 'spots'; const keep = new Uint8Array(w * h); const top = comps_[0]; for (const c of comps_) { const near = Math.hypot(c.cx - w / 2, c.cy - h / 2) < 0.45 * Math.max(w, h); if (c === top || (multi && near && c.mass > top.mass * 0.04)) for (const p of c.cells) keep[p] = 1; }
    // soft edge pixels next to a kept blob stay (alpha 0.02-0.1 halo is dropped), everything else cleared
    for (let i = 0; i < w * h; i++) if (!keep[i]) al[i] = 0; bx0 = 1e9; bx1 = -1; by0 = 1e9; by1 = -1; for (let i = 0; i < w * h; i++) if (al[i] > 0.1) { const x = x0 + (i % w), y = y0 + ((i / w) | 0); bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); } }
  if (bx1 < 0) continue; const mg = 4; const X0 = Math.max(x0, bx0 - mg), X1 = Math.min(x1, bx1 + mg), Y0 = Math.max(y0, by0 - mg), Y1 = Math.min(y1, by1 + mg); const cw = X1 - X0 + 1, ch = Y1 - Y0 + 1; const buf = Buffer.alloc(cw * ch * 4);
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const a = al[(y - y0) * (x1 - x0 + 1) + (x - x0)]; const o = ((y - Y0) * cw + (x - X0)) * 4; // colour: the pixel itself un-premultiplied over the background where alpha is solid (keeps the painted tone), else the mark colour
    let r = cr, g = cg, b = cb; if (a > 0.6) { const p = rgb(x, y); r = p[0]; g = p[1]; b = p[2]; } buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = Math.round(a * 255); }
  await sharp(buf, { raw: { width: cw, height: ch, channels: 4 } }).png().toFile(`${outDir}/${animal}-${m.name}.png`);
  out.marks.push({ name: m.name, kind: m.kind, u: +(((X0 + X1) / 2 - cx) / HW).toFixed(4), dy: +(((Y0 + Y1) / 2 - eyeY) / HW).toFixed(4), w: +(cw / HW).toFixed(4), h: +(ch / HW).toFixed(4), px: [X0, Y0, cw, ch], colour: [Math.round(cr), Math.round(cg), Math.round(cb)], bg: med.map((v) => +v.toFixed(1)), file: `${animal}-${m.name}.png` });
}

// lens discs (the painted sheen of the original glasses) as round RGBA crops, radius = measured lens radius (+1 px soft edge)
out.lens = [];
for (const [i, side] of [[0, 'L'], [1, 'R']]) { const l = lens[i]; const r = Math.round(l.r); const S = 2 * r + 2; const buf = Buffer.alloc(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const px_ = Math.round(l.cx) - r - 1 + x, py_ = Math.round(l.cy) - r - 1 + y; const d = Math.hypot(px_ - l.cx, py_ - l.cy); const a = Math.max(0, Math.min(1, r - d + 0.5)); const c = rgb(Math.min(W - 1, Math.max(0, px_)), Math.min(H - 1, Math.max(0, py_))); const o = (y * S + x) * 4; buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2]; buf[o + 3] = Math.round(a * 255); }
  await sharp(buf, { raw: { width: S, height: S, channels: 4 } }).png().toFile(`${outDir}/${animal}-lens${side}.png`); out.lens.push({ side, file: `${animal}-lens${side}.png`, u: +((l.cx - cx) / HW).toFixed(4), dy: +((l.cy - eyeY) / HW).toFixed(4), r: +(l.r / HW).toFixed(4) }); }
fs.writeFileSync(`${outDir}/${animal}.marks.json`, JSON.stringify(out, null, 1)); console.log(animal, out.marks.map((m) => `${m.name}[${m.px.slice(2).join('x')}]`).join(' '));
