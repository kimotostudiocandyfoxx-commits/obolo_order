import sharp from 'sharp';

/**
 * M-R398 (client 2026-12-02): the green key of the Saturn MV's pose pictures — design/mv-art/saturn-mv-production.md,
 * the same steps as the sample cut-outs (scratchpad comp.py / comp2.py `key` / `cut`):
 *  - green strength m = G - max(R, B); opacity a = clamp(1 - (m - 0.10) / 0.05, 0, 1)
 *  - a 3 px erosion, then a 1.2 px blur of the opacity
 *  - the green spill taken out: G = min(G, max(R, B) * 1.05 + 0.02)
 *  - only the biggest blob kept; opacity above 0.55 made 1 (no half-transparent body edges)
 * Then trimmed to the figure (the MV places a picture by its feet and its height) and made at most `maxH` tall, as a
 * WebP with alpha. Null when it is not a usable cut-out: no figure, the background was not green (most of the picture
 * opaque), or the figure touches the picture's edge (a hand or a foot cut by the frame — the notes require margins).
 */
export async function greenKeyCut(input: Buffer, maxH = 1280): Promise<{ png: Buffer; width: number; height: number } | null> {
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const n = w * h;
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 3] / 255;
    const g = data[i * 3 + 1] / 255;
    const b = data[i * 3 + 2] / 255;
    const m = g - Math.max(r, b);
    a[i] = Math.min(1, Math.max(0, 1 - (m - 0.1) / 0.05));
  }
  const eroded = erode(a, w, h, 3);
  const blurred = await blur(eroded, w, h, 1.2);
  // the biggest blob of what is (even a little) there
  const keep = biggestBlob(blurred, w, h, 0.05);
  if (!keep) return null;
  const { mask, x0, y0, x1, y1, size } = keep;
  // most of the picture opaque: the background was not the flat green
  let solid = 0;
  for (let i = 0; i < n; i++) if (blurred[i] > 0.5) solid++;
  if (solid > n * 0.7 || size < n * 0.01) return null;
  if (x0 <= 1 || y0 <= 1 || x1 >= w - 2 || y1 >= h - 2) return null;
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const out = Buffer.alloc(cw * ch * 4);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      const o = ((y - y0) * cw + (x - x0)) * 4;
      const r = data[i * 3];
      const g = data[i * 3 + 1];
      const b = data[i * 3 + 2];
      const al = mask[i] ? (blurred[i] > 0.55 ? 1 : blurred[i]) : 0;
      out[o] = r;
      out[o + 1] = Math.round(Math.min(g, Math.max(r, b) * 1.05 + 0.02 * 255));
      out[o + 2] = b;
      out[o + 3] = Math.round(al * 255);
    }
  }
  let img = sharp(out, { raw: { width: cw, height: ch, channels: 4 } });
  if (ch > maxH) img = img.resize({ height: maxH });
  const png = await img.webp({ quality: 88, alphaQuality: 100 }).toBuffer();
  const meta = await sharp(png).metadata();
  return { png, width: meta.width ?? cw, height: meta.height ?? ch };
}

/** a square min filter of radius `r` (separable) */
export function erode(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(a.length);
  const out = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.min(m, a[y * w + k]);
      tmp[y * w + x] = m;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let m = 1;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.min(m, tmp[k * w + x]);
      out[y * w + x] = m;
    }
  }
  return out;
}

async function blur(a: Float32Array, w: number, h: number, sigma: number): Promise<Float32Array> {
  const bytes = Buffer.alloc(a.length);
  for (let i = 0; i < a.length; i++) bytes[i] = Math.round(a[i] * 255);
  const { data: b, info } = await sharp(bytes, { raw: { width: w, height: h, channels: 1 } }).blur(sigma).raw().toBuffer({ resolveWithObject: true });
  // sharp hands a one-channel picture back as three equal channels
  const ch = info.channels;
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = b[i * ch] / 255;
  return out;
}

/** the biggest 4-connected blob above `th`: its mask and bounding box */
export function biggestBlob(a: Float32Array, w: number, h: number, th: number): { mask: Uint8Array; x0: number; y0: number; x1: number; y1: number; size: number } | null {
  const label = new Int32Array(a.length);
  const queue = new Int32Array(a.length);
  let best = 0;
  let bestSize = 0;
  let next = 0;
  for (let s = 0; s < a.length; s++) {
    if (label[s] || a[s] <= th) continue;
    next++;
    let head = 0;
    let tail = 0;
    queue[tail++] = s;
    label[s] = next;
    while (head < tail) {
      const i = queue[head++];
      const x = i % w;
      const y = (i - x) / w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const j of nb) {
        if (j >= 0 && !label[j] && a[j] > th) {
          label[j] = next;
          queue[tail++] = j;
        }
      }
    }
    if (tail > bestSize) {
      bestSize = tail;
      best = next;
    }
  }
  if (!best) return null;
  const mask = new Uint8Array(a.length);
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let i = 0; i < a.length; i++) {
    if (label[i] !== best) continue;
    mask[i] = 1;
    const x = i % w;
    const y = (i - x) / w;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { mask, x0, y0, x1, y1, size: bestSize };
}
