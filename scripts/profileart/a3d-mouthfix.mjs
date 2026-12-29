// Fox mouth (PROFILE-3D.md section 7l): the Tripo albedo has the painted omega mouth line TWICE-ish and dirty: grey ghost arcs outside both mouth corners, a dark blob where the two arcs meet,
// and an uneven (left / right) line weight, because the mirror-repaired head halves (A3D_MIRRORSIDE) meet at a diagonal seam right through the mouth.
// This step runs on the texel buffers of a3d-masks.mjs right after the cheek fix and BEFORE the masks / region stats are measured (the muzzle is fur, not member-tinted):
//  1. ERASE: in the mouth zone (front-facing texels, |x| < 0.08, y 0.652..0.69) every texel darker than the local fur (smooth in the drop of the red channel, gold glass rims excluded) is replaced by fur
//     filled in from the surrounding clean texels (iterated neighbour average restricted to texels that are within 4 mm in 3D, so it never bleeds across charts);
//  2. PAINT: ONE crisp omega taken from the painting itself (a3d-refs/fox-front.jpg: the ink line, alpha from the red-channel drop), made exactly left / right symmetric (the painted left half is mirrored onto
//     the right), placed in the model's front projection (centre x = 0, scale and height = those of the albedo's own dark core, or the explicit env value), ink colour = the albedo's own mouth ink
//     (median of its dark texels) modulated by the painting's tone.
// env A3D_MOUTHFIX = "auto" | "cy,scale"   (model units: the height of the omega's centre; scale in model units per art pixel; the omega is centred at x = 0)
import { createRequire } from 'node:module';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const sharp = req('sharp');
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export async function mouthFix({ W, H, cover, POS, NRM, TD }, spec, artPath) {
  const Y0 = 0.652, Y1 = 0.69, XM = 0.08;
  const inZone = (o) => cover[o] && NRM[o * 3 + 2] > 0.2 && Math.abs(POS[o * 3]) < XM && POS[o * 3 + 1] > Y0 && POS[o * 3 + 1] < Y1;
  const med = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  const rimLike = (r, g, b) => r - b > 85 && r > 170; // the gold glass rim above the mouth
  // ---- sprite: the painted ink line (art x 455..565, y 495..530; the glass rim stays above y 495)
  const { data, info } = await sharp(artPath).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const AW = info.width;
  const X0 = 455, X1 = 566, Y0a = 495, Y1a = 531, SW = X1 - X0, SH = Y1a - Y0a; const al = new Float32Array(SW * SH), cr = new Float32Array(SW * SH * 3);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = ((y + Y0a) * AW + x + X0) * 3, r = data[i]; al[y * SW + x] = sm(0.12, 0.5, (252 - r) / 150); for (let c = 0; c < 3; c++) cr[(y * SW + x) * 3 + c] = data[i + c]; }
  // axis of the painted omega = x of its centre cusp (the highest ink between the two arcs); symmetrise: the painted LEFT half is the truth
  let sx0 = 1e9, sx1 = -1, sy0 = 1e9, sy1 = -1; for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (al[y * SW + x] > 0.5) { sx0 = Math.min(sx0, x); sx1 = Math.max(sx1, x); sy0 = Math.min(sy0, y); sy1 = Math.max(sy1, y); }
  const axis = (sx0 + sx1) / 2; // painted ends 464 / 557 -> axis ~ 510
  const half = (axis - sx0); // half width of the painted line in art px
  const sy = (sy0 + sy1) / 2;
  // ---- albedo ink / fur colours; auto fit from the dark core (R < 125; the grey ghost arcs are lighter)
  const inkR = [], inkG = [], inkB = [], furR = [], furG = [], furB = []; let xmin = 1, xmax = -1, ymin = 1, ymax = -1, nCore = 0;
  for (let o = 0; o < W * H; o++) { if (!inZone(o)) continue; const r = TD[o * 3], g = TD[o * 3 + 1], b = TD[o * 3 + 2]; if (r < 125 && !rimLike(r, g, b)) { inkR.push(r); inkG.push(g); inkB.push(b); if (Math.abs(POS[o * 3]) < 0.046) { xmin = Math.min(xmin, POS[o * 3]); xmax = Math.max(xmax, POS[o * 3]); ymin = Math.min(ymin, POS[o * 3 + 1]); ymax = Math.max(ymax, POS[o * 3 + 1]); nCore++; } } else if (r > 238 && g > 228) { furR.push(r); furG.push(g); furB.push(b); } }
  const ink = [med(inkR), med(inkG), med(inkB)], fur = [med(furR), med(furG), med(furB)];
  let cy, sc; if (spec === 'auto') { sc = (Math.max(xmax, -xmin) * 2) / (2 * half); cy = (ymin + ymax) / 2; } else { [cy, sc] = spec.split(',').map(Number); }
  // art ink reference tone
  const aR = [], aG = [], aB = []; for (let k = 0; k < SW * SH; k++) if (al[k] > 0.9) { aR.push(cr[k * 3]); aG.push(cr[k * 3 + 1]); aB.push(cr[k * 3 + 2]); } const aInk = [med(aR), med(aG), med(aB)];
  // ---- 1. erase (dark texels, dilated by 2 texels so no halo is left), then fill from clean neighbours
  // the nose-bridge strip above the mouth (|x| < 0.03, y 0.69..0.722): the painting has no nose, Tripo left a small grey dab there -> same erase with a lower threshold
  const inNose = (o) => cover[o] && NRM[o * 3 + 2] > 0.2 && Math.abs(POS[o * 3]) < 0.03 && POS[o * 3 + 1] >= Y1 && POS[o * 3 + 1] < 0.722;
  const inAny = (o) => inZone(o) || inNose(o);
  const t0 = new Float32Array(W * H); let nInk = 0;
  for (let o = 0; o < W * H; o++) { const z = inZone(o), nz = inNose(o); if (!z && !nz) continue; const r = TD[o * 3], g = TD[o * 3 + 1], b = TD[o * 3 + 2]; if (rimLike(r, g, b)) continue; const t = z ? sm(14, 40, fur[0] - r) : sm(7, 22, fur[0] - r); if (t > 0) { t0[o] = t; nInk++; } }
  const tm = new Float32Array(W * H);
  for (let o = 0; o < W * H; o++) { if (!inAny(o)) continue; let m = t0[o]; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = o + dy * W + dx; if (cover[q] && t0[q] > m) m = t0[q]; } tm[o] = m; }
  const known = new Uint8Array(W * H), fill = new Float32Array(W * H * 3); const todo = [];
  for (let o = 0; o < W * H; o++) { if (!cover[o]) continue; if (tm[o] > 0.02) todo.push(o); else if (!rimLike(TD[o * 3], TD[o * 3 + 1], TD[o * 3 + 2]) && (inAny(o) || (Math.abs(POS[o * 3]) < XM + 0.01 && POS[o * 3 + 1] > Y0 - 0.012 && POS[o * 3 + 1] < 0.735 && NRM[o * 3 + 2] > 0.2))) { known[o] = 1; for (let c = 0; c < 3; c++) fill[o * 3 + c] = TD[o * 3 + c]; } }
  const near = (a, b) => Math.hypot(POS[a * 3] - POS[b * 3], POS[a * 3 + 1] - POS[b * 3 + 1], POS[a * 3 + 2] - POS[b * 3 + 2]) < 0.004;
  for (const o of todo) for (let c = 0; c < 3; c++) fill[o * 3 + c] = fur[c];
  for (let it = 0; it < 80; it++) for (const o of todo) { let r = 0, g = 0, b = 0, n = 0; for (const q of [o - 1, o + 1, o - W, o + W, o - W - 1, o - W + 1, o + W - 1, o + W + 1]) if (cover[q] && (known[q] || tm[q] > 0.02) && near(o, q)) { r += fill[q * 3]; g += fill[q * 3 + 1]; b += fill[q * 3 + 2]; n++; } if (n) { fill[o * 3] = r / n; fill[o * 3 + 1] = g / n; fill[o * 3 + 2] = b / n; } }
  let nErase = 0; for (const o of todo) { const t = Math.min(1, tm[o] * 1.0); for (let c = 0; c < 3; c++) TD[o * 3 + c] = Math.round(TD[o * 3 + c] * (1 - t) + fill[o * 3 + c] * t); nErase++; }
  // ---- 2. paint ONE symmetric omega. The painted line is re-drawn as a constant-width stroke along its own centre line (thinning of the painted left half, mirrored): the painting's two arcs
  // merge into a filled triangle at the centre cusp at this resolution; a stroke gives the crisp pointed omega of the art.
  const UP = 4, UW = SW * UP, UH = SH * UP; const bin = new Uint8Array(UW * UH);
  const bil1 = (fx, fy) => { const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0; let v = 0; for (const [dx, dy, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) { const xx = Math.max(0, Math.min(SW - 1, x0 + dx)), yy = Math.max(0, Math.min(SH - 1, y0 + dy)); v += w * al[yy * SW + xx]; } return v; };
  for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) { const sx = (x + 0.5) / UP - 0.5; if (sx > axis - 0.5 + 1.5) continue; bin[y * UW + x] = bil1(sx, (y + 0.5) / UP - 0.5) > 0.5 ? 1 : 0; } // left half (+ 1.5 px past the axis so the two branches meet)
  // Zhang-Suen thinning
  const nb = (x, y) => [bin[(y - 1) * UW + x], bin[(y - 1) * UW + x + 1], bin[y * UW + x + 1], bin[(y + 1) * UW + x + 1], bin[(y + 1) * UW + x], bin[(y + 1) * UW + x - 1], bin[y * UW + x - 1], bin[(y - 1) * UW + x - 1]];
  for (let changed = 1; changed;) { changed = 0; for (let pass = 0; pass < 2; pass++) { const del = []; for (let y = 1; y < UH - 1; y++) for (let x = 1; x < UW - 1; x++) { if (!bin[y * UW + x]) continue; const p = nb(x, y); const B = p.reduce((a, b) => a + b, 0); if (B < 2 || B > 6) continue; let A = 0; for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) A++; if (A !== 1) continue; if (pass === 0 ? (p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) : (p[0] * p[2] * p[6] || p[0] * p[4] * p[6])) continue; del.push(y * UW + x); } for (const k of del) bin[k] = 0; if (del.length) changed = 1; } }
  // distance to the ink edge (for the local half width): brute force over the skeleton only
  const sk = []; for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x++) if (bin[y * UW + x]) sk.push([(x + 0.5) / UP - 0.5, (y + 0.5) / UP - 0.5]);
  const edge = []; for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { if (al[y * SW + x] > 0.5 && x <= axis) { let e = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= SW || yy >= SH || al[yy * SW + xx] <= 0.5) e = true; } if (e) edge.push([x, y]); } }
  const hw = []; for (const [x, y] of sk) { if (x > axis - 6) continue; let d = 1e9; for (const [ex, ey] of edge) d = Math.min(d, Math.hypot(ex - x, ey - y)); hw.push(d); } hw.sort((a, b) => a - b); const halfW = hw.length ? hw[hw.length >> 1] + 0.5 : 2.2; // median half width in sprite px
  const skL = sk.filter(([x]) => x <= axis), skAll = skL.concat(skL.map(([x, y]) => [2 * axis - x, y]));
  const AA = 0.55; // sprite px; one texel is about 1.5 of them
  const dist = (fx, fy) => { let d = 1e9; for (const [x, y] of skAll) { const q = (x - fx) * (x - fx) + (y - fy) * (y - fy); if (q < d) d = q; } return Math.sqrt(d); };
  let nPaint = 0; const strokeW = halfW * 2 * sc;
  for (let o = 0; o < W * H; o++) {
    if (!inZone(o)) continue; const px = POS[o * 3], py = POS[o * 3 + 1];
    const fx = axis - Math.abs(px) / sc, fy = sy - (py - cy) / sc; if (fx < -2 || fy < -2 || fx > SW + 2 || fy > SH + 2) continue;
    const a = sm(halfW + AA, halfW - AA, dist(fx, fy)); if (a <= 0.01) continue;
    for (let c = 0; c < 3; c++) TD[o * 3 + c] = Math.round(TD[o * 3 + c] * (1 - a) + ink[c] * a);
    nPaint++;
  }
  // ---- 3. chart padding: the texels just OUTSIDE the covered charts of the mouth (bilinear filtering and mip-maps read them at a chart edge, e.g. along the diagonal seam through the mouth) still carried the old ghost ink:
  // dilate the repaired colours 4 texels outward (average of the already known neighbours) around every texel this step touched
  const seed = new Uint8Array(W * H); let nPad = 0; for (let o = 0; o < W * H; o++) if (cover[o] && (tm[o] > 0.02 || inZone(o) || inNose(o))) seed[o] = 1;
  const reach = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) { if (!seed[o]) continue; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const q = o + dy * W + dx; if (q >= 0 && q < W * H && !cover[q]) reach[q] = 1; } }
  const have = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) if (cover[o]) have[o] = 1;
  for (let it = 0; it < 4; it++) { const add = []; for (let o = 0; o < W * H; o++) { if (!reach[o] || have[o]) continue; let r = 0, g = 0, b = 0, n = 0; for (const q of [o - 1, o + 1, o - W, o + W]) if (have[q]) { r += TD[q * 3]; g += TD[q * 3 + 1]; b += TD[q * 3 + 2]; n++; } if (n) add.push([o, r / n, g / n, b / n]); } for (const [o, r, g, b] of add) { TD[o * 3] = Math.round(r); TD[o * 3 + 1] = Math.round(g); TD[o * 3 + 2] = Math.round(b); have[o] = 1; nPad++; } }
  console.log('mouth fix: ink texels', nInk, 'erased', nErase, 'painted', nPaint, 'core x', xmin.toFixed(4), xmax.toFixed(4), 'y', ymin.toFixed(4), ymax.toFixed(4), 'cy', cy.toFixed(4), 'scale', sc.toFixed(6), 'ink', ink.join(','), 'fur', fur.join(','), 'sprite half', half.toFixed(1), 'stroke half width (art px)', halfW.toFixed(2), '= model', strokeW.toFixed(4), 'skeleton pts', skAll.length, 'padding texels', nPad);
  return nErase + nPaint + nPad;
}
