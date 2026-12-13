import { labToRgb, rgbToLab } from '@obolo/shared';

/**
 * Persona v7 (client 2026-12-13): the small image toolbox of the composite — planes of floats, binary masks, box sums
 * (integral images), morphology, a Gaussian made of three box blurs, connected parts, Lab, Kuwahara. Plain TypeScript on
 * typed arrays (one 1024×1536 picture is ~1.5 M pixels; every step works on the head crop only, a few hundred thousand).
 * The OpenCV steps of design/style-ac/persona-system/concepts7/tools/pipe.py, ported.
 */

export type Mask = Uint8Array; // 0 / 1
export type Plane = Float32Array;

/** an RGB(A) picture's pixels as Lab planes (L 0–100, a, b) */
export function toLab(px: Uint8Array | Buffer, w: number, h: number, ch: 3 | 4): [Plane, Plane, Plane] {
  const n = w * h;
  const L = new Float32Array(n);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  const cache = new Map<number, [number, number, number]>();
  for (let i = 0; i < n; i++) {
    const o = i * ch;
    const key = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2];
    let v = cache.get(key);
    if (!v) {
      v = rgbToLab(px[o], px[o + 1], px[o + 2]);
      if (cache.size < 400_000) cache.set(key, v);
    }
    L[i] = v[0];
    A[i] = v[1];
    B[i] = v[2];
  }
  return [L, A, B];
}
/** Lab planes back into RGB pixels (3 channels) */
export function fromLab(L: Plane, A: Plane, B: Plane): Uint8Array {
  const out = new Uint8Array(L.length * 3);
  for (let i = 0; i < L.length; i++) {
    const [r, g, b] = labToRgb(L[i], A[i], B[i]);
    out[i * 3] = r;
    out[i * 3 + 1] = g;
    out[i * 3 + 2] = b;
  }
  return out;
}

/** the integral image of a plane (w+1 × h+1, float64) */
export function integral(p: ArrayLike<number>, w: number, h: number): Float64Array {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += p[y * w + x];
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
    }
  }
  return I;
}
/** the sum of a window [x0, x1) × [y0, y1) (clamped to the picture) */
export function boxSum(I: Float64Array, w: number, h: number, x0: number, y0: number, x1: number, y1: number): number {
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(w, x1);
  y1 = Math.min(h, y1);
  if (x1 <= x0 || y1 <= y0) return 0;
  const W = w + 1;
  return I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
}

/** binary dilation by a k×k square */
export function dilate(m: Mask, w: number, h: number, k: number): Mask {
  const I = integral(m, w, h);
  const r = Math.floor(k / 2);
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = boxSum(I, w, h, x - r, y - r, x + k - r, y + k - r) > 0 ? 1 : 0;
  return out;
}
/** binary erosion by a k×k square (outside the picture counts as empty) */
export function erode(m: Mask, w: number, h: number, k: number): Mask {
  const I = integral(m, w, h);
  const r = Math.floor(k / 2);
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = x - r >= 0 && y - r >= 0 && x + k - r <= w && y + k - r <= h;
      out[y * w + x] = inside && boxSum(I, w, h, x - r, y - r, x + k - r, y + k - r) >= k * k ? 1 : 0;
    }
  return out;
}
export const open = (m: Mask, w: number, h: number, k: number) => dilate(erode(m, w, h, k), w, h, k);
export const close = (m: Mask, w: number, h: number, k: number) => erode(dilate(m, w, h, k), w, h, k);

/** a box blur of a plane (window k×k, normalised by the pixels inside the picture) */
export function boxBlur(p: ArrayLike<number>, w: number, h: number, k: number): Plane {
  const I = integral(p, w, h);
  const r = Math.floor(k / 2);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + k - r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + k - r);
      out[y * w + x] = boxSum(I, w, h, x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}
/** a Gaussian of sigma s, as three box blurs */
export function gauss(p: ArrayLike<number>, w: number, h: number, s: number): Plane {
  if (s <= 0.3) return Float32Array.from(p);
  const k = Math.max(1, Math.round(Math.sqrt((12 * s * s) / 3 + 1)) | 1);
  return boxBlur(boxBlur(boxBlur(p, w, h, k), w, h, k), w, h, k);
}

/** connected parts (4-neighbours): labels (0 = none) and each part's size */
export function components(m: Mask, w: number, h: number): { labels: Int32Array; sizes: number[] } {
  const labels = new Int32Array(m.length);
  const sizes = [0];
  const stack = new Int32Array(m.length);
  let n = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || labels[i]) continue;
    n++;
    let top = 0;
    let size = 0;
    stack[top++] = i;
    labels[i] = n;
    while (top) {
      const j = stack[--top];
      size++;
      const x = j % w;
      const y = (j - x) / w;
      if (x > 0 && m[j - 1] && !labels[j - 1]) (labels[j - 1] = n), (stack[top++] = j - 1);
      if (x < w - 1 && m[j + 1] && !labels[j + 1]) (labels[j + 1] = n), (stack[top++] = j + 1);
      if (y > 0 && m[j - w] && !labels[j - w]) (labels[j - w] = n), (stack[top++] = j - w);
      if (y < h - 1 && m[j + w] && !labels[j + w]) (labels[j + w] = n), (stack[top++] = j + w);
    }
    sizes.push(size);
  }
  return { labels, sizes };
}

/** a filled ellipse as a mask */
export function ellipse(w: number, h: number, cx: number, cy: number, rx: number, ry: number): Mask {
  const m = new Uint8Array(w * h);
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(h - 1, Math.ceil(cy + ry)); y++)
    for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(w - 1, Math.ceil(cx + rx)); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) m[y * w + x] = 1;
    }
  return m;
}

/** the median of a list */
export function median(v: number[]): number {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}
export function percentile(v: number[], q: number): number {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((q / 100) * (s.length - 1))))];
}

/**
 * Kuwahara (4 quadrants, radius r) on an RGB float picture (0–1, 3 channels): each pixel takes the mean of its calmest
 * quadrant (lowest luma variance) — fine photographic detail becomes painted planes, edges kept
 */
export function kuwahara(rgb: Float32Array, w: number, h: number, r: number): Float32Array {
  const n = w * h;
  const lum = new Float32Array(n);
  const lum2 = new Float32Array(n);
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const l = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
    lum[i] = l;
    lum2[i] = l * l;
    ch[0][i] = rgb[i * 3];
    ch[1][i] = rgb[i * 3 + 1];
    ch[2][i] = rgb[i * 3 + 2];
  }
  const Il = integral(lum, w, h);
  const Il2 = integral(lum2, w, h);
  const Ic = ch.map((c) => integral(c, w, h));
  const out = new Float32Array(n * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let bestV = Infinity;
      let bx0 = 0;
      let by0 = 0;
      let bx1 = 0;
      let by1 = 0;
      for (const [qx0, qy0] of [
        [x - r, y - r],
        [x, y - r],
        [x - r, y],
        [x, y],
      ]) {
        const x0 = Math.max(0, qx0);
        const y0 = Math.max(0, qy0);
        const x1 = Math.min(w, qx0 + r + 1);
        const y1 = Math.min(h, qy0 + r + 1);
        const a = (x1 - x0) * (y1 - y0);
        if (a <= 0) continue;
        const m = boxSum(Il, w, h, x0, y0, x1, y1) / a;
        const v = boxSum(Il2, w, h, x0, y0, x1, y1) / a - m * m;
        if (v < bestV) {
          bestV = v;
          bx0 = x0;
          by0 = y0;
          bx1 = x1;
          by1 = y1;
        }
      }
      const a = (bx1 - bx0) * (by1 - by0);
      const o = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = boxSum(Ic[c], w, h, bx0, by0, bx1, by1) / a;
    }
  return out;
}

/** a small seeded random (the touch's stroke offsets and grain are the same every time) */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}
/** a normal sample from a uniform source */
export function normal(r: () => number): number {
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}
