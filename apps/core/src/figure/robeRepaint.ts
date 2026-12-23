import { measureFigure } from '../head3d/figureMetrics';
import { robeMasksFromPixels } from './robeMasks';

/**
 * ROBE REPAINT COMPOSITING (stage 3B round 4, approach C of the robe bake-off). The image model repaints the whole finished figure in the member's colour (better than the
 * code recolour: real painted trim, no mask artefacts) but it redraws the picture a little (framing, face). So only the ROBE of the repainted picture is used: it is registered onto the
 * original figure (scale + shift by silhouette overlap), and pasted through a robe mask taken from the ORIGINAL pixels (feathered, skin / outline / outer edge protected). Every pixel
 * outside the mask is the original byte for byte. Pure typed arrays (no DOM, no sharp): the adapter decodes / encodes.
 */
export interface Rgba { data: Uint8Array | Uint8ClampedArray; width: number; height: number }
export interface RepaintStats { iou: number; scale: number; dx: number; dy: number; coverage: number; changedOutside: number; maskedSkin: number }
export interface RepaintResult { out: Uint8ClampedArray; stats: RepaintStats }

const W = 512, H = 768;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** the figure of the repainted picture: everything the white background (flood-filled from the border) does not reach, so a cream-white robe still counts as figure */
function silhouette(img: Rgba): Uint8Array {
  const w = img.width, h = img.height, n = w * h, m = new Uint8Array(n).fill(1), st: number[] = [];
  const white = (i: number) => img.data[i * 4 + 3] < 128 || Math.min(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]) >= 238;
  const push = (i: number) => { if (m[i] && white(i)) { m[i] = 0; st.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (st.length) { const i = st.pop()!, x = i % w, y = (i / w) | 0; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w); }
  return m;
}
function bbox(m: Uint8Array, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}
/** box blur of a float plane, radius r (separable) */
function blur(m: Float32Array, w: number, h: number, r: number): Float32Array {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), k = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += m[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[y * w + x] = s / k; s += m[y * w + Math.min(w - 1, x + r + 1)] - m[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / k; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}
const dilate = (m: Float32Array, w: number, h: number, r: number) => { const b = blur(m, w, h, r), o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = b[i] > 0.001 ? 1 : 0; return o; };

/** bilinear sample of the repainted picture at (x, y) in its own pixel space; returns false outside */
function sample(img: Rgba, x: number, y: number, out: number[]): boolean {
  if (x < 0 || y < 0 || x > img.width - 1 || y > img.height - 1) return false;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(img.width - 1, x0 + 1), y1 = Math.min(img.height - 1, y0 + 1), fx = x - x0, fy = y - y0;
  for (let c = 0; c < 3; c++) {
    const a = img.data[(y0 * img.width + x0) * 4 + c], b = img.data[(y0 * img.width + x1) * 4 + c], d = img.data[(y1 * img.width + x0) * 4 + c], e = img.data[(y1 * img.width + x1) * 4 + c];
    out[c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
  }
  return true;
}

/** the original figure -> repainted picture transform: x_rep = (x_orig - ox) / s + rx ... found by silhouette overlap (coarse to fine). Returns null when they do not overlap (iou < minIou) */
export function register(orig: Rgba, rep: Rgba, minIou = 0.8): { s: number; dx: number; dy: number; iou: number } | null {
  const so = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) so[i] = orig.data[i * 4 + 3] > 128 ? 1 : 0;
  const sr = silhouette(rep), bo = bbox(so, W, H), br = bbox(sr, rep.width, rep.height);
  if (!bo || !br) return null;
  // start: same height, same bottom centre. A map from orig px (x,y) to rep px: xr = br.cx + (x - bo.cx) / s ... s = orig px per rep px
  const s0 = (bo.y1 - bo.y0) / (br.y1 - br.y0), cox = (bo.x0 + bo.x1) / 2, crx = (br.x0 + br.x1) / 2;
  const iou = (s: number, dx: number, dy: number) => {
    let inter = 0, uni = 0;
    for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
      const xr = Math.round(crx + (x - cox - dx) / s), yr = Math.round(br.y1 + (y - bo.y1 - dy) / s);
      const r = xr >= 0 && yr >= 0 && xr < rep.width && yr < rep.height ? sr[yr * rep.width + xr] : 0, o = so[y * W + x];
      if (r && o) inter++; if (r || o) uni++;
    }
    return uni ? inter / uni : 0;
  };
  let best = { s: s0, dx: 0, dy: 0, iou: iou(s0, 0, 0) };
  for (const [ds, step, span] of [[0.06, 4, 16], [0.02, 1, 4]] as const) {
    const c = { ...best };
    for (let ks = -3; ks <= 3; ks++) for (let ix = -span; ix <= span; ix += step) for (let iy = -span; iy <= span; iy += step) {
      const s = c.s * (1 + (ks * ds) / 3), dx = c.dx + ix, dy = c.dy + iy, v = iou(s, dx, dy);
      if (v > best.iou) best = { s, dx, dy, iou: v };
    }
  }
  // the transform is stored with its anchors: return a closure-free form
  (best as { cox?: number; crx?: number; bry?: number; boy?: number }).cox = cox; (best as { crx?: number }).crx = crx; (best as { bry?: number }).bry = br.y1; (best as { boy?: number }).boy = bo.y1;
  return best.iou >= minIou ? best : null;
}

/**
 * What must never be repainted: the FACE (an ellipse around the sunglasses: whatever colour is in it) and the HANDS (saturated skin tones out beside the body, below the clasp). Skin-coloured
 * trim (peach cream) is NOT skin: the hands rule needs a deeper saturation than the trim has.
 */
function protectMask(orig: Rgba): Float32Array | null {
  const m = measureFigure({ data: orig.data as Uint8Array, width: W, height: H });
  if (!m || !m.glasses || !m.gem) return null;
  const g = m.glasses, d = g.dist, cx = (g.left.cx + g.right.cx) / 2, cy = (g.left.cy + g.right.cy) / 2, gem = m.gem;
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (((x - cx) / (1.25 * d)) ** 2 + ((y - cy) / (0.8 * d)) ** 2 <= 1) { out[i] = 1; continue; }
    if (y > gem.cy || orig.data[i * 4 + 3] < 128) {
      const r = orig.data[i * 4], gg = orig.data[i * 4 + 1], b = orig.data[i * 4 + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      if (y > gem.cy + 0.12 * m.h && y < gem.cy + 0.5 * m.h && Math.abs(x - gem.cx) > 0.17 * m.h && mx - mn > 18) {
        const sat = (mx - mn) / mx, hue = mx === r ? (((gg - b) / (mx - mn)) % 6) * 60 : 99;
        if (sat > 0.36 && hue > 10 && hue < 45 && mx / 255 > 0.25) out[i] = 1;
      }
    }
  }
  return out;
}

export function compositeRobe(orig: Rgba, rep: Rgba, opts: { minIou?: number } = {}): RepaintResult | null {
  if (orig.width !== W || orig.height !== H) throw new Error('the figure must be 512 x 768');
  const T = register(orig, rep, opts.minIou ?? 0.8) as ({ s: number; dx: number; dy: number; iou: number; cox: number; crx: number; bry: number; boy: number } | null);
  if (!T) return null;
  const masks = robeMasksFromPixels(orig.data, W, H);
  if (!masks) return null;
  const n = W * H, M = new Float32Array(n);
  for (let i = 0; i < n; i++) M[i] = Math.max(masks.coat[i], masks.trim[i], masks.gem[i], masks.tas[i]) / 255;
  // skin (face, hands) protected, one pixel wider
  const prot = protectMask(orig); if (!prot) return null;
  const skin = dilate(prot, W, H, 1);
  // the figure's outer edge stays the original outline: no robe pixels within 2 px of the alpha edge
  const outside = new Float32Array(n); for (let i = 0; i < n; i++) outside[i] = orig.data[i * 4 + 3] < 128 ? 1 : 0;
  const edge = dilate(outside, W, H, 2);
  // the repainted picture's validity (its robe must really be there): non-background, 1 px inside
  const sr = silhouette(rep);
  const wr = new Float32Array(n), warped = new Float32Array(n * 3), px = [0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const xr = T.crx + (x - T.cox - T.dx) / T.s, yr = T.bry + (y - T.boy - T.dy) / T.s, i = y * W + x;
    if (!sample(rep, xr, yr, px)) continue;
    const ix = Math.round(xr), iy = Math.round(yr);
    if (!sr[iy * rep.width + ix]) continue;
    wr[i] = 1; warped[i * 3] = px[0]; warped[i * 3 + 1] = px[1]; warped[i * 3 + 2] = px[2];
  }
  const wrE = new Float32Array(n); { const inv = new Float32Array(n); for (let i = 0; i < n; i++) inv[i] = 1 - wr[i]; const d = dilate(inv, W, H, 1); for (let i = 0; i < n; i++) wrE[i] = 1 - d[i]; }
  // the mask: robe pixels of the original, a little grown (the outline between robe and background / skin belongs to the robe's paint), feathered
  const core = new Float32Array(n);
  for (let i = 0; i < n; i++) core[i] = M[i] > 0.35 && !skin[i] && !edge[i] ? 1 : 0;
  // close the pin-holes the colour rules leave inside the trim (a pixel that is no robe in the middle of robe pixels is robe), then grow one pixel and feather
  { const near = dilate(core, W, H, 3); // reddish paint of the robe (coat, outline ink) just beside the mask that the colour rules missed
    for (let i = 0; i < n; i++) { if (core[i] || !near[i] || skin[i] || edge[i]) continue; const r = orig.data[i * 4], g = orig.data[i * 4 + 1], b = orig.data[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx > 0 && r === mx && r > g * 1.3 && r > b * 1.45 && (mx - mn) / mx > 0.42) core[i] = 1; } }
  const closed = (() => { const g = dilate(core, W, H, 2), inv = new Float32Array(n); for (let i = 0; i < n; i++) inv[i] = 1 - g[i]; const e = dilate(inv, W, H, 2), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (1 - e[i]) * (1 - skin[i]) * (1 - edge[i]); return o; })();
  const soft = blur(dilate(closed, W, H, 1), W, H, 1);
  const out = new Uint8ClampedArray(orig.data);
  let cover = 0, maskedSkin = 0, changedOutside = 0;
  const maskA = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const m = clamp01(soft[i]) * (1 - skin[i]) * (1 - edge[i]) * wrE[i];
    maskA[i] = m;
    if (m <= 0) continue;
    cover += m >= 0.5 ? 1 : 0; if (skinLikeAt(orig, i)) maskedSkin++;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(orig.data[i * 4 + c] * (1 - m) + warped[i * 3 + c] * m);
  }
  for (let i = 0; i < n; i++) if (maskA[i] <= 0) for (let c = 0; c < 4; c++) if (out[i * 4 + c] !== orig.data[i * 4 + c]) changedOutside++;
  return { out, stats: { iou: +T.iou.toFixed(3), scale: +T.s.toFixed(3), dx: T.dx, dy: T.dy, coverage: +(cover / n).toFixed(3), changedOutside, maskedSkin } };
}
function skinLikeAt(orig: Rgba, i: number): boolean { const r = orig.data[i * 4], g = orig.data[i * 4 + 1], b = orig.data[i * 4 + 2]; return r > 150 && g > 100 && b > 70 && r - b > 40 && g - b > 20 && r > g && Math.abs(r - g) < 90 && g > b + 20 && r < 245; }
