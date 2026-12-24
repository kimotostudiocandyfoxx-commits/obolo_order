// Default-profile "looks" compositing: PURE core (no IO). TypeScript twin: apps/web/lib/profile/looksOverlay.ts (a unit test compares them pixel for pixel).
// A look = a list of sprite layers (looks.json) placed on the RECOLOURED base: lens-anchored (lashes, brows: one placement per sunglasses lens,
// right lens mirrored), blush-anchored (soft blush at the measured cheek) or swirl-anchored (きりっと swirl cheek marks, tinted by a palette region). Sprites are small
// transparent PNGs shared by all animals; per animal only the anchors (lens centres + radius measured from the art, blush centroids from the region map,
// hand-tuned lash zone / swirl flag) differ. Sampling: bilinear on premultiplied RGBA, source-over in sRGB bytes, bytes rounded after every placement.
import { gamutAB, oklabToRgb } from './recolour-core.mjs';

export const LOOK_IDS = ['soft', 'normal', 'bold'];
export const LOOK_JA = { soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' };

/** the layer placements of one animal's look: [{sprite, tint, cx, cy, scale (px per sprite unit), rot, mirror, opacity}] */
export function placementsFor(anchor, layers) {
  const { lensL, lensR, r } = anchor; const tilt = Math.atan2(lensR.cy - lensL.cy, lensR.cx - lensL.cx);
  const out = [];
  for (const l of layers) {
    const sprite = l.sprite; const base = { sprite, tint: l.tint ?? null, opacity: l.opacity ?? 1 };
    if (l.anchor === 'lens') {
      out.push({ ...base, cx: lensL.cx, cy: lensL.cy, scale: r, rot: tilt, mirror: false });
      out.push({ ...base, cx: lensR.cx, cy: lensR.cy, scale: r, rot: tilt, mirror: true });
    } else if (l.anchor === 'blush') {
      const bl = anchor.blush ?? [null, null];
      for (const [i, lens] of [[0, lensL], [1, lensR]]) {
        const b = bl[i]; const sgn = i === 0 ? -1 : 1;
        const c = b ?? { cx: lens.cx + sgn * 0.9 * r, cy: lens.cy + 1.7 * r, r: 0.6 * r };
        for (let k = 0; k < (anchor.blushPasses ?? 1); k++) out.push({ ...base, tint: anchor.blushTint ?? base.tint, opacity: base.opacity * (anchor.blushStrength ?? 1), cx: c.cx, cy: c.cy, scale: (c.r * 1.35) / 1.5, rot: 0, mirror: false }); // blushPasses: the cat's sprite blush is drawn twice to reach the rabbit's painted pink
      }
    } else if (l.anchor === 'swirl') {
      if (!anchor.swirl) continue; // only the animals whose face suits swirl cheeks (looks.json anchors.<animal>.swirl)
      const bl = anchor.blush ?? [null, null];
      for (const [i, lens] of [[0, lensL], [1, lensR]]) {
        const b = bl[i]; const sgn = i === 0 ? -1 : 1; const c = b ?? { cx: lens.cx + sgn * 0.9 * r, cy: lens.cy + 1.7 * r };
        out.push({ ...base, tint: anchor.swirlTints?.[sprite] ?? base.tint, cx: c.cx + (anchor.swirlDx ?? 0) * sgn * r, cy: c.cy + (anchor.swirlDy ?? 0) * r, scale: (anchor.swirlS ?? 0.55) * r * (l.size ?? 1), rot: 0, mirror: i === 1 });
      }
    }
  }
  return out;
}

/** per-look fixes (looks.json "fixes"): { blushOff, lashOff } */
export const fixesOf = (data, look) => data.fixes?.[look] ?? {};
const BLUSH_ID = 7;
/**
 * palette tints (array by region id, as recolourPixels takes them) for a look: with blushOff the blush region (id 7) is recoloured to the fur around it
 * (anchor.blushFur: { region, L, C, h }; region 'fixed' = the unrecoloured fur colour measured around the cheek, any other region name = that region's palette tint),
 * so no cheek colour is left and the fur texture stays. Returns the same array when nothing changes.
 */
export function lookTints(anchor, fix, tints) {
  if (!(fix?.blushOff || anchor.blushOffAlways) || !anchor.blushFur || !tints[BLUSH_ID]) return tints;
  const f = anchor.blushFur; const names = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
  const t = f.region === 'fixed' ? { L: f.L, C: f.C, h: f.h } : tints[names.indexOf(f.region)] ?? { L: f.L, C: f.C, h: f.h };
  const out = tints.slice(); out[BLUSH_ID] = { L: t.L, C: t.C, h: t.h }; return out;
}

/**
 * Blush-off clean-up (looks with blushOff; the same routine with id 6 and anchor.stripeFill removes the cat's painted cheek stripes in every look). Recolouring the blush region (id 7) to the fur colour leaves the old cheek visible: a faint round ghost of its edge (the soft rim lies outside
 * the region) and, on the cat, a lilac halo. So the cheek is re-filled from the fur AROUND it: the blush mask is grown by `core` px (weight 1) with a smooth fall-off over `fade` px;
 * inside that zone the colour becomes a smooth inpaint (harmonic fill of the clean fur ring, relaxed on a 1/4 grid) PLUS the fur texture (the pixel's own detail above a 2.5 px blur, clamped) so the fur does not go flat. Dark things (outline, whiskers, stripes, mouth: thin dark lines, or > `keep` darker than the fill outside the
 * mask's closure) keep their own colour; unlabelled specks inside the mask (closing, 9 px) are filled, and nothing within 1.1 lens radii of a lens centre (glasses + gold frame) is touched (fade-out to 1.2) or used as a source. Pure, deterministic.
 */
export const BLUSH_CLEAN = { core: 6, fade: 8, tex: 1, texOwn: 0, texMax: 16, keep: 18, inner: 1e6, lite: 0.5, iters: 300, holes: 1, thin: 1, nearEnd: 1.2 };
export function blushClean(rgba, w, h, labels, anchor, id = BLUSH_ID, params = anchor.blushClean) {
  const out = new Uint8ClampedArray(rgba); const P = { ...BLUSH_CLEAN, ...(params ?? {}) };
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let p = 0; p < w * h; p++) if (labels[p] === id) { const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return out;
  const reach = P.core + P.fade, zr = Math.min(90, Math.ceil(Math.max(x1 - x0, y1 - y0) / 2 / 1.6 + reach)), shiftMax = Math.ceil(2.6 * zr + 8), pad = Math.max(Math.ceil(reach + 44), shiftMax);
  const bx0 = Math.max(0, x0 - pad), bx1 = Math.min(w - 1, x1 + pad), by0 = Math.max(0, y0 - pad), by1 = Math.min(h - 1, y1 + pad); const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
  const N = bw * bh, ix = (x, y) => (y - by0) * bw + (x - bx0);
  const luma = (q) => 0.299 * rgba[q] + 0.587 * rgba[q + 1] + 0.114 * rgba[q + 2];
  // distance (chamfer 1 / 1.414) to the seed pixels of a box mask
  const chamfer = (seed) => { const D = new Float32Array(N).fill(1e6); for (let k = 0; k < N; k++) if (seed[k]) D[k] = 0;
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const k = j * bw + i; let d = D[k];
      if (i > 0) d = Math.min(d, D[k - 1] + 1); if (j > 0) { d = Math.min(d, D[k - bw] + 1); if (i > 0) d = Math.min(d, D[k - bw - 1] + 1.4142); if (i < bw - 1) d = Math.min(d, D[k - bw + 1] + 1.4142); } D[k] = d; }
    for (let j = bh - 1; j >= 0; j--) for (let i = bw - 1; i >= 0; i--) { const k = j * bw + i; let d = D[k];
      if (i < bw - 1) d = Math.min(d, D[k + 1] + 1); if (j < bh - 1) { d = Math.min(d, D[k + bw] + 1); if (i < bw - 1) d = Math.min(d, D[k + bw + 1] + 1.4142); if (i > 0) d = Math.min(d, D[k + bw - 1] + 1.4142); } D[k] = d; }
    return D; };
  const seedB = new Uint8Array(N); for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) if (labels[y * w + x] === id) seedB[ix(x, y)] = 1;
  const D0 = chamfer(seedB);
  // holes in the mask (unlabelled specks of old cheek colour inside it): closing = grow 9, shrink 9. inMask = blush region + its holes
  const out9 = new Uint8Array(N); for (let k = 0; k < N; k++) out9[k] = D0[k] > 9 ? 1 : 0; const E = chamfer(out9); const closed = new Uint8Array(N), seedM = new Uint8Array(N), seedO = new Uint8Array(N);
  for (let k = 0; k < N; k++) { closed[k] = P.holes && D0[k] <= 9 && E[k] > 9 ? 1 : 0; seedM[k] = seedB[k] || closed[k] ? 1 : 0; seedO[k] = seedM[k] ? 0 : 1; }
  const D = chamfer(seedM), Din = chamfer(seedO); // D: distance to the mask (outside pixels); Din: distance to the outside (mask pixels, >= 1)
  const { lensL, lensR, r } = anchor; const lensD = (x, y) => Math.min(Math.hypot(x + 0.5 - lensL.cx, y + 0.5 - lensL.cy), Math.hypot(x + 0.5 - lensR.cx, y + 0.5 - lensR.cy)) / r; const nearLens = (x, y) => lensD(x, y) < 1.2; // glasses + gold frame: never a colour source; the zone weight fades out between 1.1 and 1.2 lens radii
  // source regions = the fur regions that dominate the ring just outside the zone
  const cnt = new Float64Array(16); let tot = 0;
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { const d = D[ix(x, y)]; if (d >= reach && d <= reach + 14 && !nearLens(x, y)) { cnt[labels[y * w + x] & 15]++; tot++; } }
  const okLab = new Uint8Array(16); for (let k = 0; k < 16; k++) if (k !== id && tot && cnt[k] / tot >= 0.08) okLab[k] = 1;
  const rl = []; for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { const d = D[ix(x, y)]; if (d >= reach && d <= reach + 14 && okLab[labels[y * w + x] & 15] && !nearLens(x, y)) rl.push(luma((y * w + x) * 4)); }
  if (rl.length < 100) return out; rl.sort((p, q) => p - q); const lmin = rl[Math.floor(rl.length * P.lite)] - 4; // only the lighter part of the ring (muzzle / cheek fur, not the darker fur on the way up to the lens)
  const clean = new Uint8Array(N); // clean fur: outside the zone, a fur region, not dark, away from the glasses
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { const k = ix(x, y); if (D[k] >= reach && okLab[labels[y * w + x] & 15] && !nearLens(x, y) && luma((y * w + x) * 4) >= lmin) clean[k] = 1; }
  // coarse grid (1/4): sums of clean-fur colour and counts
  const S = 4, cw = Math.ceil(bw / S), ch = Math.ceil(bh / S); const cr = new Float64Array(cw * ch), cg = new Float64Array(cw * ch), cb = new Float64Array(cw * ch), cn = new Float64Array(cw * ch);
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { if (!clean[ix(x, y)]) continue; const q = (y * w + x) * 4;
    const c = ((((y - by0) / S) | 0) * cw) + (((x - bx0) / S) | 0); cr[c] += rgba[q]; cg[c] += rgba[q + 1]; cb[c] += rgba[q + 2]; cn[c]++; }
  // harmonic inpaint on the coarse grid: cells holding enough clean fur (>= 4 of 16 pixels) are fixed to their mean colour, every other cell is relaxed to the mean of its 4 neighbours (Gauss-Seidel)
  const known = new Uint8Array(cw * ch), G = [new Float64Array(cw * ch), new Float64Array(cw * ch), new Float64Array(cw * ch)]; let ks = 0, mr = 0, mg = 0, mb = 0;
  for (let c = 0; c < cw * ch; c++) if (cn[c] >= 4) { known[c] = 1; G[0][c] = cr[c] / cn[c]; G[1][c] = cg[c] / cn[c]; G[2][c] = cb[c] / cn[c]; ks++; mr += G[0][c]; mg += G[1][c]; mb += G[2][c]; }
  if (ks < 20) return out;
  for (let c = 0; c < cw * ch; c++) if (!known[c]) { G[0][c] = mr / ks; G[1][c] = mg / ks; G[2][c] = mb / ks; }
  for (let it = 0; it < P.iters; it++) for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const c = j * cw + i; if (known[c]) continue; const l = i > 0 ? c - 1 : c, rr = i < cw - 1 ? c + 1 : c, u = j > 0 ? c - cw : c, dn = j < ch - 1 ? c + cw : c;
    for (let q = 0; q < 3; q++) G[q][c] = (G[q][l] + G[q][rr] + G[q][u] + G[q][dn]) / 4; }
  // fur texture = the detail (luma above a 2.5 px blur) of CLEAN fur elsewhere on the face, shifted into the zone (never the cheek's own pixels: they carry the old rim line)
  const lum = new Float32Array(N); for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) lum[ix(x, y)] = luma((y * w + x) * 4);
  const blurL = (sg) => { const kr = Math.ceil(2.2 * sg), kw = []; for (let t = -kr; t <= kr; t++) kw.push(Math.exp(-(t * t) / (2 * sg * sg))); const t1 = new Float32Array(N), t2 = new Float32Array(N);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { let s = 0, ws = 0; for (let t = -kr; t <= kr; t++) { const ii = i + t; if (ii >= 0 && ii < bw) { s += lum[j * bw + ii] * kw[t + kr]; ws += kw[t + kr]; } } t1[j * bw + i] = s / ws; }
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { let s = 0, ws = 0; for (let t = -kr; t <= kr; t++) { const jj = j + t; if (jj >= 0 && jj < bh) { s += t1[jj * bw + i] * kw[t + kr]; ws += kw[t + kr]; } } t2[j * bw + i] = s / ws; }
    return t2; };
  const lp25 = blurL(2.5), lp6 = blurL(6); const det = new Float32Array(N); for (let k = 0; k < N; k++) det[k] = lum[k] - lp25[k];
  const mid = (lensL.cx + lensR.cx) / 2; const shift = [0, 0, 0, 0]; // per side: dx, dy of the texture source
  const sides = [(x) => x < mid, (x) => x >= mid];
  for (let si = 0; si < 2; si++) {
    const zone = []; for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) if ((seedM[ix(x, y)] || D[ix(x, y)] < reach) && sides[si](x)) zone.push(x, y);
    let best = -1, bdx = 0, bdy = 0;
    for (const f of [1, 1.4]) for (let a = 0; a < 8; a++) { const dx = Math.round(Math.cos((a * Math.PI) / 4) * f * 2 * zr), dy = Math.round(Math.sin((a * Math.PI) / 4) * f * 2 * zr); let ok = 0;
      for (let i = 0; i < zone.length; i += 2) { const x = zone[i] + dx, y = zone[i + 1] + dy; if (x >= bx0 && x <= bx1 && y >= by0 && y <= by1 && clean[ix(x, y)]) ok++; }
      if (ok > best) { best = ok; bdx = dx; bdy = dy; } }
    shift[si * 2] = bdx; shift[si * 2 + 1] = bdy;
  }
  const samp = (arr, fx, fy) => { const x = Math.min(cw - 1, Math.max(0, fx)), y = Math.min(ch - 1, Math.max(0, fy)); const i0 = Math.min(cw - 1, Math.floor(x)), j0 = Math.min(ch - 1, Math.floor(y)); const i1 = Math.min(cw - 1, i0 + 1), j1 = Math.min(ch - 1, j0 + 1); const u = x - i0, v = y - j0;
    return arr[j0 * cw + i0] * (1 - u) * (1 - v) + arr[j0 * cw + i1] * u * (1 - v) + arr[j1 * cw + i0] * (1 - u) * v + arr[j1 * cw + i1] * u * v; };
  const bmean = (x, y) => { let sr = 0, sg = 0, sb = 0, n = 0; for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const xx = x + i, yy = y + j; if (xx < bx0 || xx > bx1 || yy < by0 || yy > by1 || !seedB[ix(xx, yy)]) continue; const q = (yy * w + xx) * 4; sr += rgba[q]; sg += rgba[q + 1]; sb += rgba[q + 2]; n++; } return n ? [sr / n, sg / n, sb / n] : null; };
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const k = ix(x, y); const inM = seedM[k] === 1; const d = D[k]; if (!inM && d >= reach) continue; const ld = lensD(x, y); if (ld <= 1.1) continue;
    let wz = inM ? 1 - Math.min(1, (Din[k] - 1) / P.inner) : d <= P.core ? 1 : 1 - (d - P.core) / P.fade; wz = wz * wz * (3 - 2 * wz); if (ld < P.nearEnd) { const e = (ld - 1.1) / (P.nearEnd - 1.1); wz *= e * e * (3 - 2 * e); } if (wz <= 0) continue;
    const fx = (x - bx0 + 0.5) / S - 0.5, fy = (y - by0 + 0.5) / S - 0.5;
    let est = [samp(G[0], fx, fy), samp(G[1], fx, fy), samp(G[2], fx, fy)];
    const o = (y * w + x) * 4; const hole = inM && !seedB[k]; if (hole) { wz = 1; const bm = bmean(x, y); if (bm) est = bm; } // a speck inside the cheek: the fur colour of the cheek's own recoloured pixels
    const lf = 0.299 * est[0] + 0.587 * est[1] + 0.114 * est[2];
    const si = x < mid ? 0 : 1; const sx = x + shift[si * 2], sy = y + shift[si * 2 + 1]; const tSh = sx >= bx0 && sx <= bx1 && sy >= by0 && sy <= by1 && clean[ix(sx, sy)] ? det[ix(sx, sy)] : 0; const tex = Math.max(-P.texMax, Math.min(P.texMax, (P.texOwn * det[k] + (1 - P.texOwn) * tSh) * P.tex));
    const thin = P.thin * Math.min(1, Math.max(0, (lp6[k] - lum[k] - 22) / 20)); const prot = inM ? thin : Math.max(thin, Math.min(1, Math.max(0, (lf - lum[k] - P.keep) / 30))); const wt = wz * (1 - prot); if (wt <= 0) continue;
    for (let c = 0; c < 3; c++) out[o + c] = rgba[o + c] * (1 - wt) + (est[c] + tex) * wt;
  }
  return out;
}

/**
 * Leftover painted marks (anchor.remnantFill, the cat's faint lilac strokes above / beside the sunglasses): the unlabelled (label 0) pixels of a lilac colour (blue >= red - 8 and blue - green >= 4)
 * in a ring 1.12 .. 3.4 lens radii around each lens centre, down to 1.0 lens radii below it, become a mask (id 9) that blushClean fills with fur like the other cat stripes. Returns a labels copy.
 */
const REMNANT_ID = 9;
/** is a pixel with label `id` on a row >= minY within `rad` px of (x, y)? (the cat's kept lower stripes) */
function nearLabel(labels, w, h, x, y, rad, id, minY) {
  for (let dy = -rad; dy <= rad; dy++) { const yy = y + dy; if (yy < minY || yy >= h) continue; for (let dx = -rad; dx <= rad; dx++) { const xx = x + dx; if (xx >= 0 && xx < w && labels[yy * w + xx] === id) return true; } }
  return false;
}

export function remnantLabels(rgba, w, h, labels, anchor) {
  const out = new Uint8Array(labels); const { lensL, lensR, r } = anchor;
  const rf = anchor.remnantFill ?? {}; const below = rf.below ?? 1.0, skip = rf.skip ?? 0, keepY = anchor.stripeFill?.maxY ?? h;
  for (const lens of [lensL, lensR]) {
    const x0 = Math.max(0, Math.floor(lens.cx - 3.4 * r)), x1 = Math.min(w - 1, Math.ceil(lens.cx + 3.4 * r)), y0 = Math.max(0, Math.floor(lens.cy - 3.4 * r)), y1 = Math.min(h - 1, Math.ceil(lens.cy + below * r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const p = y * w + x; if (labels[p] !== 0) continue; const d = Math.hypot(x + 0.5 - lens.cx, y + 0.5 - lens.cy) / r; if (d < 1.12 || d > 3.4) continue;
      const q = p * 4; if (!(rgba[q + 2] >= rgba[q] - 8 && rgba[q + 2] - rgba[q + 1] >= 4)) continue;
      if (skip > 0 && y >= keepY - skip && nearLabel(labels, w, h, x, y, skip, 6, keepY)) continue; // beside the kept (recoloured) lower cheek stripes
      out[p] = REMNANT_ID;
    }
  }
  return out;
}

/** region 6 labels with the rows from anchor.stripeFill.maxY down (the cat's lower two cheek stripes, which are kept and recoloured with the forehead tint) renamed to 10 so the stripe fill leaves them alone; labels unchanged without maxY */
export function stripeLabels(labels, w, anchor) {
  const maxY = anchor.stripeFill?.maxY; if (maxY == null) return labels;
  const out = new Uint8Array(labels); for (let p = Math.max(0, maxY * w); p < out.length; p++) if (out[p] === 6) out[p] = 10; return out;
}

/** the cheek clean-up of a look: the cat's painted cheek stripes (anchor.stripeFill: region 6) are filled with fur in every look, then (blushOff looks) the old blush (region 7) */
export function cleanCheeks(rgba, w, h, labels, anchor, fix) {
  let px = rgba; if (anchor.stripeFill) px = blushClean(px, w, h, stripeLabels(labels, w, anchor), anchor, 6, anchor.stripeFill);
  if (anchor.remnantFill) px = blushClean(px, w, h, remnantLabels(px, w, h, labels, anchor), anchor, REMNANT_ID, anchor.remnantFill);
  return fix?.blushOff || anchor.blushOffAlways ? blushClean(px, w, h, labels, anchor) : px;
}

/**
 * Paint out the lashes drawn into the base art of some animals (anchor.paintedLash). Per lens: the glasses (dark connected component holding the lens centre) grown by the
 * frame width (anchor.lashZone.frame, in lens radii) is protected; in the wedge outside it (lashZone: r1 = reach in lens radii, a0..a1 = degrees above the outward horizontal,
 * head tilt followed; hand-tuned per animal) every pixel far darker than the fur (min(80th percentile luma - 55, 120)) is replaced by the mean of the light fur pixels around it
 * (11 x 11 window, wedge + a margin). Mask grown 2 px (full) + 1 px (half strength). Pure, deterministic.
 */
export function eraseLashes(rgba, w, h, anchor) {
  const out = new Uint8ClampedArray(rgba); if (!anchor.paintedLash) return out;
  const { lensL, lensR, r } = anchor; const tilt = Math.atan2(lensR.cy - lensL.cy, lensR.cx - lensL.cx); const co = Math.cos(tilt), si = Math.sin(tilt);
  const z = anchor.lashZone ?? { r1: 1.9, a0: 10, a1: 70, frame: 0.22 };
  const luma = (q) => 0.299 * rgba[q] + 0.587 * rgba[q + 1] + 0.114 * rgba[q + 2];
  for (const [side, lens] of [[-1, lensL], [1, lensR]]) {
    const R = Math.ceil((z.r1 + 0.4) * r + 8); const x0 = Math.max(0, Math.floor(lens.cx - R)), x1 = Math.min(w - 1, Math.ceil(lens.cx + R)), y0 = Math.max(0, Math.floor(lens.cy - R)), y1 = Math.min(h - 1, Math.ceil(lens.cy + R));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; const at = (i, j) => ((y0 + j) * w + x0 + i) * 4;
    // 1. the glasses = the dark connected component (luma < 95, within 1.6 lens radii of the centre, opened by 6 px) holding the lens centre, grown by the frame width (gold rim + its outline) = protected
    const glass = new Uint8Array(bw * bh); const c0 = Math.round(lens.cx) - x0, c1 = Math.round(lens.cy) - y0; const stack = [c1 * bw + c0]; glass[c1 * bw + c0] = 1;
    while (stack.length) { const k = stack.pop(); const i = k % bw, j = (k - i) / bw; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= bw || jj >= bh || glass[jj * bw + ii]) continue; if (Math.hypot(ii + x0 + 0.5 - lens.cx, jj + y0 + 0.5 - lens.cy) <= 1.6 * r && luma(at(ii, jj)) < 95) { glass[jj * bw + ii] = 1; stack.push(jj * bw + ii); } } }
    { // opening (disc, 6 px): drops the thin dark outline / lash strokes that hang on the lens, keeps the lens disc whatever its (off-centre, slightly oval) true shape
      const ro = 6, er = new Uint8Array(bw * bh); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { if (!glass[j * bw + i]) continue; let ok = 1; for (let dj = -ro; dj <= ro && ok; dj++) for (let di = -ro; di <= ro; di++) { if (di * di + dj * dj > ro * ro) continue; const jj = j + dj, ii = i + di; if (jj < 0 || jj >= bh || ii < 0 || ii >= bw || !glass[jj * bw + ii]) { ok = 0; break; } } er[j * bw + i] = ok; }
      glass.fill(0); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { if (!er[j * bw + i]) continue; for (let dj = -ro; dj <= ro; dj++) for (let di = -ro; di <= ro; di++) { const jj = j + dj, ii = i + di; if (di * di + dj * dj <= ro * ro && jj >= 0 && jj < bh && ii >= 0 && ii < bw) glass[jj * bw + ii] = 1; } } }
    const P = Math.round(z.frame * r); const prot = new Uint8Array(bw * bh);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { if (!glass[j * bw + i]) continue; for (let dj = -P; dj <= P; dj++) for (let di = -P; di <= P; di++) { const jj = j + dj, ii = i + di; if (di * di + dj * dj <= P * P && jj >= 0 && jj < bh && ii >= 0 && ii < bw) prot[jj * bw + ii] = 1; } }
    // 1b. the frame outline. From the glass centroid, along 120 rays: ge = where the glass ends, and (on the rays away from the lashes and the arm) the distance from there to the outer edge of the frame's dark outline
    // (glass, pale gold rim, dark outline). That thickness is smooth around a lens, so it is interpolated (circularly) over the rays that cannot be measured; the protected area is everything closer to the centroid than
    // ge(angle) + thickness(angle) + 0.7 px, so no outline is ever eaten and no root hiding inside a too-wide band survives. Fewer than 12 measured rays: the grown-glass band above stays.
    {
      let gx = 0, gy = 0, gn = 0; for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (glass[j * bw + i]) { gx += i + x0 + 0.5; gy += j + y0 + 0.5; gn++; }
      if (gn > 200) { gx /= gn; gy /= gn; const NB = 120, ge = new Float64Array(NB), tk = new Float64Array(NB).fill(-1);
        for (let bI = 0; bI < NB; bI++) { const an = ((bI * 3) * Math.PI) / 180, dx0 = Math.cos(an), dy0 = Math.sin(an); const lx0 = side * (dx0 * co + dy0 * si), ly0 = -dx0 * si + dy0 * co; const up0 = (Math.atan2(-ly0, lx0) * 180) / Math.PI;
          let g = 0; for (let t = 0; t <= 2 * r; t += 0.5) { const xx = Math.floor(gx + t * dx0), yy = Math.floor(gy + t * dy0); if (xx < x0 || xx > x1 || yy < y0 || yy > y1) break; if (glass[(yy - y0) * bw + (xx - x0)]) g = t; } ge[bI] = g;
          if (up0 > -32 && up0 < z.a1 + 16) continue; // lash side / arm side: not measured
          let phase = 0, last = -1, first = 0;
          for (let t = g + 0.5; t <= g + 0.5 * r; t += 0.5) { const xx = Math.floor(gx + t * dx0), yy = Math.floor(gy + t * dy0); if (xx < x0 || xx > x1 || yy < y0 || yy > y1) break; const L = luma(at(xx - x0, yy - y0));
            if (phase === 0) { if (L >= 130) phase = 1; } else if (phase === 1) { if (L < 105) { phase = 2; last = t; first = t; } else if (t > g + 0.35 * r) break; } else if (L < 105 && t < first + 0.2 * r) last = t; else if (t > last + 1.5) break; }
          if (phase === 2) tk[bI] = last - g; }
        const ge0 = Float64Array.from(ge); for (let bI = 0; bI < NB; bI++) { let m = 0; for (let k = -9; k <= 9; k++) m = Math.max(m, ge0[(bI + k + NB) % NB]); ge[bI] = m; } // glass is convex: a notch (lens highlight) must not pull the protected edge into the lens
        const vi = []; for (let bI = 0; bI < NB; bI++) if (tk[bI] >= 0) vi.push(bI);
        if (process.env.LDBG) console.error('frame', side, vi.length, JSON.stringify(vi.map((q) => +tk[q].toFixed(1))));
        if (vi.length >= 12) {
          const med = vi.map((q) => tk[q]).sort((p, q) => p - q)[vi.length >> 1]; const ok = vi.filter((q) => Math.abs(tk[q] - med) <= 3.5); const tt = new Float64Array(NB);
          for (let bI = 0; bI < NB; bI++) { // circular linear interpolation between the nearest valid rays on each side
            let lo = -1, hi = -1, dl = 0, dh = 0; for (let k = 0; k < NB; k++) { const q = (bI - k + NB) % NB; if (ok.includes(q)) { lo = q; dl = k; break; } } for (let k = 0; k < NB; k++) { const q = (bI + k) % NB; if (ok.includes(q)) { hi = q; dh = k; break; } }
            tt[bI] = dl === 0 ? tk[lo] : dh === 0 ? tk[hi] : (tk[lo] * dh + tk[hi] * dl) / (dl + dh); }
          prot.fill(0);
          for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const dx = i + x0 + 0.5 - gx, dy = j + y0 + 0.5 - gy; const d = Math.hypot(dx, dy); let an = Math.atan2(dy, dx) * 60 / Math.PI; if (an < 0) an += 120; const b0 = Math.floor(an) % NB, b1 = (b0 + 1) % NB, f = an - Math.floor(an);
            const rho = (ge[b0] * (1 - f) + ge[b1] * f) + (tt[b0] * (1 - f) + tt[b1] * f) - 0.4; if (d <= rho || glass[j * bw + i]) prot[j * bw + i] = 1; } }
      }
    }
    if (globalThis.__lashDbg) globalThis.__lashDbg[side] = { x0, y0, bw, bh, prot: prot.slice(), glass: glass.slice() };
    // 2. zone: 1 = wedge outside the glasses (candidate lash pixels), 2 = margin fur allowed as a colour source
    const zone = new Uint8Array(bw * bh); const ys = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = x - x0, j = y - y0; if (prot[j * bw + i]) continue;
      const dx = x + 0.5 - lens.cx, dy = y + 0.5 - lens.cy; const lx = side * (dx * co + dy * si), ly = -dx * si + dy * co; // lx outward, ly down
      const d = Math.hypot(lx, ly), up = (Math.atan2(-ly, lx) * 180) / Math.PI; // degrees above the outward horizontal
      if (d <= z.r1 * r && up >= z.a0 && up <= z.a1) { zone[j * bw + i] = 1; ys.push(luma(at(i, j))); }
      else if (d <= (z.r1 + 0.35) * r && up >= z.a0 - 4 && up <= z.a1 + 12) zone[j * bw + i] = 2;
    }
    if (ys.length < 50) continue; ys.sort((p, q) => p - q); const fur = ys[Math.floor(ys.length * 0.8)]; const thr = Math.min(fur - 55, 120); // lashes are far darker than the fur around them
    const dark = new Uint8Array(bw * bh); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (zone[j * bw + i] === 1 && luma(at(i, j)) < thr) dark[j * bw + i] = 1;
    const grow = (src, n) => { const g = new Uint8Array(src); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { if (!src[j * bw + i]) continue; for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) { const jj = j + dj, ii = i + di; if (jj >= 0 && jj < bh && ii >= 0 && ii < bw && zone[jj * bw + ii]) g[jj * bw + ii] = 1; } } return g; };
    const m2 = grow(dark, 2), m3 = grow(dark, 3); const srcOk = new Uint8Array(bw * bh);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const k = j * bw + i; srcOk[k] = zone[k] && !m3[k] && luma(at(i, j)) >= thr + 20 ? 1 : 0; }
    // fill = mean of the light fur pixels in the 11 x 11 window; where a thick bundle of strokes leaves none in reach (lash roots by the frame) it is peeled from the outside: pixels filled in one pass are sources for the next (<= 8 passes)
    const have = new Uint8Array(srcOk), fc = new Float32Array(bw * bh * 3); for (let k = 0; k < bw * bh; k++) if (have[k]) { const q = at(k % bw, (k / bw) | 0); fc[k * 3] = rgba[q]; fc[k * 3 + 1] = rgba[q + 1]; fc[k * 3 + 2] = rgba[q + 2]; }
    let todo = []; for (let k = 0; k < bw * bh; k++) if (m3[k]) todo.push(k);
    for (let pass = 0; pass < 8 && todo.length; pass++) {
      const next = [], res = [];
      for (const k of todo) { const i = k % bw, j = (k - i) / bw; let sr = 0, sg = 0, sb = 0, n = 0;
        for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) { const jj = j + dj, ii = i + di; if (jj < 0 || jj >= bh || ii < 0 || ii >= bw) continue; const q = jj * bw + ii; if (!have[q]) continue; sr += fc[q * 3]; sg += fc[q * 3 + 1]; sb += fc[q * 3 + 2]; n++; }
        if (n) res.push(k, sr / n, sg / n, sb / n); else next.push(k); }
      for (let t = 0; t < res.length; t += 4) { const k = res[t]; fc[k * 3] = res[t + 1]; fc[k * 3 + 1] = res[t + 2]; fc[k * 3 + 2] = res[t + 3]; have[k] = 1; }
      todo = next;
    }
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const k = j * bw + i; if (!m3[k] || !have[k]) continue; const wgt = m2[k] ? 1 : 0.5; const o = at(i, j); const ia = 1 - wgt;
      out[o] = rgba[o] * ia + fc[k * 3] * wgt; out[o + 1] = rgba[o + 1] * ia + fc[k * 3 + 1] * wgt; out[o + 2] = rgba[o + 2] * ia + fc[k * 3 + 2] * wgt;
    }
  }
  return out;
}

/** tints that do not depend on the robe colour (looks.json layer tint name): 'pink' = the natural warm pink of the soft blush, used by the ふつう round swirl in every colour */
export const FIXED_TINTS = { pink: { L: 0.77, C: 0.11, h: 7 } };
/** a layer tint name -> {L,C,h}: a palette region ('boot' ...), a fixed tint, or 'swirl' = the きりっと swirl colour derived from the robe's boot tint (the same value the dog's / rabbit's 'cheek' palette tint has, for every animal) */
export function resolveTint(name, tints) {
  if (name === 'swirl') { const b = tints.boot; return b ? { L: b.L + 0.01, C: b.C * 0.73, h: b.h } : null; }
  return tints[name] ?? FIXED_TINTS[name] ?? null;
}
/** grey shading (0..1) + palette tint {L,C,h} -> sRGB bytes */
export function tintColour(t, g) {
  const L = Math.min(0.99, Math.max(0.3, t.L + (g - 0.9) * 0.6)); const hr = (t.h * Math.PI) / 180;
  const ab = gamutAB(L, t.C, t.h); void hr;
  return oklabToRgb(L, ab[0], ab[1]);
}

/**
 * rgba: base pixels (already recoloured); sprites: { name: { w, h, data (non-premultiplied RGBA bytes) } }; ppu: sprite pixels per unit;
 * tints: { boot: {L,C,h}, ... } palette tints by region name. Returns a new Uint8ClampedArray.
 */
export function compositePlacements(rgba, w, h, placements, sprites, ppu, tints) {
  const out = new Uint8ClampedArray(rgba);
  for (const pl of placements) {
    const sp = sprites[pl.sprite]; if (!sp) continue; const tint = pl.tint ? resolveTint(pl.tint, tints) : null;
    const halfSprite = Math.hypot(sp.w, sp.h) / 2 / ppu * pl.scale; // dest radius covering the rotated sprite
    const x0 = Math.max(0, Math.floor(pl.cx - halfSprite)), x1 = Math.min(w - 1, Math.ceil(pl.cx + halfSprite));
    const y0 = Math.max(0, Math.floor(pl.cy - halfSprite)), y1 = Math.min(h - 1, Math.ceil(pl.cy + halfSprite));
    const co = Math.cos(pl.rot), si = Math.sin(pl.rot), k = ppu / pl.scale;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - pl.cx, dy = y + 0.5 - pl.cy;
      let lx = dx * co + dy * si; const ly = -dx * si + dy * co; if (pl.mirror) lx = -lx;
      const u = lx * k + sp.w / 2 - 0.5, v = ly * k + sp.h / 2 - 0.5;
      const iu = Math.floor(u), iv = Math.floor(v); const fu = u - iu, fv = v - iv;
      let pr = 0, pg = 0, pb = 0, pa = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const xx = iu + i, yy = iv + j; if (xx < 0 || yy < 0 || xx >= sp.w || yy >= sp.h) continue;
        const wt = (i ? fu : 1 - fu) * (j ? fv : 1 - fv); const q = (yy * sp.w + xx) * 4; const a = (sp.data[q + 3] / 255) * wt;
        pr += sp.data[q] * a; pg += sp.data[q + 1] * a; pb += sp.data[q + 2] * a; pa += a;
      }
      const alpha = pa * pl.opacity; if (alpha <= 0.002) continue;
      let sr, sg, sb;
      if (tint) { const c = tintColour(tint, pr / pa / 255); sr = c[0]; sg = c[1]; sb = c[2]; } else { sr = pr / pa; sg = pg / pa; sb = pb / pa; }
      const o = (y * w + x) * 4; const ia = 1 - alpha;
      out[o] = out[o] * ia + sr * alpha; out[o + 1] = out[o + 1] * ia + sg * alpha; out[o + 2] = out[o + 2] * ia + sb * alpha;
    }
  }
  return out;
}
