/**
 * Robe masks computed FROM THE PIXELS of a generated figure (stage 2B). A TypeScript port of scripts/moonassets/robevariants/rv.py `masks()` (the
 * colour heuristics that find the red coat, the cream trim, the blue gem, the tassels and cords on the approved robe), so a per-user figure needs no
 * offline mask tile: `robeMasksFromPixels(rgba512x768)` -> the same `RobeMasks` that `recolourPixels` takes. PURE (typed arrays, no DOM).
 * Input must be the figure at 512 x 768 (the generated size); other sizes: resample first. Returns null when the coat cannot be found.
 * Checked against the Python masks on generated figures: apps/web/lib/memberColor/robeMasks.test.ts.
 */
/** the masks the recolour takes (0..255 per pixel); `ytop` = the first coat row */
export type RobeMasks = { w: number; h: number; coat: Uint8Array | Uint8ClampedArray; trim: Uint8Array | Uint8ClampedArray; gem: Uint8Array | Uint8ClampedArray; tas: Uint8Array | Uint8ClampedArray; ytop?: number };
/* KEPT IN SYNC with apps/web/lib/memberColor/robeMasks.ts (a copy: the core and the web are separate packages); test/robeRepaint.test.ts holds the two equal on a fixture. */

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** smoothstep, `a` may be larger than `b` (a falling edge) */
const ss = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const angDist = (h: number, centre: number) => Math.abs((((h - centre + 180) % 360) + 360) % 360 - 180);

const LIN = new Float64Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }

/** mean over a (2r+1)^2 window with the edge pixels repeated (numpy `pad(mode='edge')` + cumulative sums, as rv.py `box`) */
function box(m: Float32Array, w: number, h: number, r: number): Float32Array {
  const k = 2 * r + 1, pw = w + 2 * r + 1, ph = h + 2 * r + 1;
  const c = new Float64Array(pw * ph);
  for (let y = 0; y < ph; y++) {
    const sy = Math.min(h - 1, Math.max(0, y - (r + 1)));
    let run = 0;
    for (let x = 0; x < pw; x++) {
      const sx = Math.min(w - 1, Math.max(0, x - (r + 1)));
      run += m[sy * w + sx];
      c[y * pw + x] = run + (y ? c[(y - 1) * pw + x] : 0);
    }
  }
  const out = new Float32Array(w * h), inv = 1 / (k * k);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = (c[(y + k) * pw + x + k] - c[y * pw + x + k] - c[(y + k) * pw + x] + c[y * pw + x]) * inv;
  return out;
}

/** 8-connected components of `mask` (1 = set); each component = the pixel indices (y * w + x) */
function label(mask: Uint8Array, w: number, h: number): number[][] {
  const seen = new Uint8Array(w * h), comps: number[][] = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue;
    const pts: number[] = [], st = [s]; seen[s] = 1;
    while (st.length) {
      const p = st.pop() as number; pts.push(p);
      const y = (p / w) | 0, x = p - y * w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dy && !dx) continue;
        const yy = y + dy, xx = x + dx;
        if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue;
        const q = yy * w + xx;
        if (mask[q] && !seen[q]) { seen[q] = 1; st.push(q); }
      }
    }
    comps.push(pts);
  }
  return comps;
}

export type RobeMasksFull = RobeMasks & { ytop: number };

export function robeMasksFromPixels(rgba: Uint8ClampedArray | Uint8Array, w = 512, h = 768): RobeMasksFull | null {
  const n = w * h;
  const L = new Float32Array(n), C = new Float32Array(n), H = new Float32Array(n), al = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const R = LIN[rgba[i * 4]], G = LIN[rgba[i * 4 + 1]], B = LIN[rgba[i * 4 + 2]];
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    L[i] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; C[i] = Math.hypot(a, b); H[i] = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; al[i] = rgba[i * 4 + 3] / 255;
  }
  const row = (i: number) => (i / w) | 0;
  const red0 = new Float32Array(n), strict = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    red0[i] = (1 - ss(16, 30, angDist(H[i], 30))) * ss(0.06, 0.09, C[i]) * al[i] * ss(0.3, 0.34, row(i) / h);
    strict[i] = red0[i] > 0.5 && C[i] > 0.105 && L[i] < 0.6 ? 1 : 0;
  }
  const bm = new Float32Array(n);
  for (const c of label(strict, w, h)) {
    if (c.length <= 400) continue;
    let sum = 0; for (const p of c) sum += row(p);
    if (sum / c.length > 0.45 * h) for (const p of c) bm[p] = 1;
  }
  let ytop = -1;
  for (let y = 0; y < h && ytop < 0; y++) { let s = 0; for (let x = 0; x < w; x++) s += bm[y * w + x]; if (s > 3) ytop = y; }
  if (ytop < 0) return null;
  const ycut = (y: number) => ss(ytop - 42, ytop - 34, y);
  const b13 = box(bm, w, h, 13), b18 = box(bm, w, h, 18), b45 = box(bm, w, h, 45);
  const red = new Float32Array(n), wide = new Float32Array(n), cream = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const yc = ycut(row(i));
    red[i] = red0[i] * (b13[i] > 0.004 ? 1 : 0) * yc; wide[i] = (b18[i] > 0.004 ? 1 : 0) * yc;
    cream[i] = ss(0.7, 0.78, L[i]) * ss(0.012, 0.03, C[i]) * (1 - ss(0.066, 0.082, C[i])) * (1 - ss(30, 45, angDist(H[i], 72))) * wide[i] * al[i];
  }
  const nearred = box(red, w, h, 11);
  for (let i = 0; i < n; i++) cream[i] *= ss(0.03, 0.1, nearred[i]);
  const zone = box(cream, w, h, 8);
  const trim = new Float32Array(n), coat = new Float32Array(n);
  for (let i = 0; i < n; i++) { zone[i] = ss(0.05, 0.1, zone[i]); trim[i] = Math.max(Math.max(cream[i], red[i]) * zone[i], cream[i]); coat[i] = red[i] * (1 - zone[i]); }
  // blue: the gem and the tassels
  const blue = new Uint8Array(n), blueloose = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const db = angDist(H[i], 258);
    blue[i] = (1 - ss(22, 36, db)) * ss(0.05, 0.075, C[i]) * (b13[i] > 0.004 ? 1 : 0) * ycut(row(i)) * (1 - ss(0.62, 0.7, row(i) / h)) * al[i] > 0.5 ? 1 : 0;
    blueloose[i] = (1 - ss(38, 55, db)) * ss(0.02, 0.04, C[i]) * al[i];
  }
  const comps = label(blue, w, h).filter((c) => c.length > 12);
  const gem = new Float32Array(n), tas = new Float32Array(n), cord = new Float32Array(n);
  if (comps.length) {
    const cy = comps.map((c) => c.reduce((s, p) => s + row(p), 0) / c.length), y0g = Math.min(...cy);
    const gcs = comps.filter((_, k) => cy[k] < y0g + 0.02 * h), tcs = comps.filter((_, k) => cy[k] >= y0g + 0.02 * h);
    let gy0 = h, gy1 = -1, gx0 = w, gx1 = -1;
    const gm = new Float32Array(n);
    for (const c of gcs) for (const p of c) { const y = row(p), x = p - y * w; gm[p] = 1; if (y < gy0) gy0 = y; if (y > gy1) gy1 = y; if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; }
    const cyg = (gy0 + gy1) / 2, cxg = (gx0 + gx1) / 2, ry = (gy1 - gy0) / 2 + 1.5, rx = (gx1 - gx0) / 2 + 1.5;
    const gb = box(gm, w, h, 4);
    for (let i = 0; i < n; i++) {
      const y = row(i), x = i - y * w;
      const ell = ((y - cyg) / ry) ** 2 + ((x - cxg) / rx) ** 2 <= 1 ? 1 : 0;
      gem[i] = Math.max(ell, (gb[i] > 0.02 ? 1 : 0) * blueloose[i]) * al[i];
    }
    const tm = new Float32Array(n);
    for (const c of tcs) {
      const rows = new Map<number, [number, number]>();
      for (const p of c) { const y = row(p), x = p - y * w, r = rows.get(y); if (!r) rows.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; } }
      for (const [y, [x0, x1]] of rows) for (let x = x0; x <= x1; x++) tm[y * w + x] = 1;
    }
    const tb = box(tm, w, h, 4);
    for (let i = 0; i < n; i++) tas[i] = clamp01(Math.max(tm[i], (tb[i] > 0.02 ? 1 : 0) * blueloose[i]) * al[i] * (1 - gem[i]));
    if (tcs.length) {
      const dist = new Float32Array(n).fill(1e9);
      for (const c of tcs) {
        let minY = h; for (const p of c) minY = Math.min(minY, row(p));
        let sy = 0, sx = 0, k = 0;
        for (const p of c) { const y = row(p); if (y <= minY + 3) { sy += y; sx += p - y * w; k++; } }
        const d0 = sy / k - cyg, d1 = sx / k - cxg, dd = d0 * d0 + d1 * d1 + 1e-6;
        for (let i = 0; i < n; i++) {
          const y = row(i), x = i - y * w;
          const t = clamp01(((y - cyg) * d0 + (x - cxg) * d1) / dd);
          const d = Math.hypot(y - (cyg + t * d0), x - (cxg + t * d1));
          if (d < dist[i]) dist[i] = d;
        }
      }
      for (let i = 0; i < n; i++) {
        const pale = ss(0.5, 0.65, L[i]) * (1 - ss(0.05, 0.075, C[i]));
        cord[i] = (1 - ss(5, 8, dist[i])) * pale * al[i] * (1 - Math.max(gem[i], tas[i])) * (1 - red[i]);
        trim[i] *= 1 - cord[i];
      }
    }
  }
  const outCoat = new Uint8Array(n), outTrim = new Uint8Array(n), outGem = new Uint8Array(n), outTas = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const y = row(i);
    const ink = ss(0.52, 0.4, L[i]) * ss(0.045, 0.065, C[i]) * (1 - ss(25, 50, angDist(H[i], 30))) * (b45[i] > 0.002 ? 1 : 0) * ss(ytop - 27, ytop - 21, y) * al[i] * (1 - Math.max(gem[i], tas[i]));
    let c = clamp01(Math.max(coat[i], ink * (1 - zone[i])));
    const t = clamp01(Math.max(trim[i], ink * zone[i]));
    const lining = (1 - ss(10, 18, angDist(H[i], 26))) * ss(0.055, 0.075, C[i]) * ss(0.56, 0.48, L[i]) * ss(ytop - 62, ytop - 50, y) * (1 - ss(ytop + 12, ytop + 24, y)) * (b45[i] > 0.002 ? 1 : 0) * al[i];
    c = clamp01(Math.max(c, lining * (1 - t)));
    outCoat[i] = Math.round(c * 255); outTrim[i] = Math.round(t * 255); outGem[i] = Math.round(gem[i] * 255); outTas[i] = Math.round(Math.max(tas[i], cord[i]) * 255);
  }
  return { w, h, coat: outCoat, trim: outTrim, gem: outGem, tas: outTas, ytop };
}
