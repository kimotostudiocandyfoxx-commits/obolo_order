/**
 * Client 2026-12-08 (クオリティの提案「海王星のホームのコロリンが白い丸に入っていて、シールに見える」): the Neptune figures are
 * painted inside a milky soap bubble. On the new stage-set homes that milk reads as an opaque white sticker. Once per
 * picture, the milk inside the bubble is made see-through — a flood fill from the bubble's inner rim over the light,
 * colourless pixels (the figure's dark outline stops it, so the figure itself stays solid) — and the rim keeps its sheen.
 */

/** a pixel that is the bubble's milk: light and nearly colourless */
export const isMilk = (r: number, g: number, b: number, a: number) => a > 24 && Math.min(r, g, b) > 196 && Math.max(r, g, b) - Math.min(r, g, b) < 46;

/**
 * Clears the milk inside the bubble of an RGBA picture, in place. Returns how many pixels were cleared.
 * `keep` is the alpha factor left on the milk (0.18: a faint glassy haze); the outer rim band (beyond `rim` of the radius)
 * is left as painted so the bubble's edge still shines.
 */
export function clearMilk(px: Uint8ClampedArray, w: number, h: number, keep = 0.18, rim = 0.9): number {
  // the bubble: the box of every visible pixel
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return 0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const R = Math.min(x1 - x0, y1 - y0) / 2;
  if (R < 8) return 0;
  const inside = (x: number, y: number, f: number) => (x - cx) ** 2 + (y - cy) ** 2 <= (R * f) ** 2;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  // seeds: milk on a ring just inside the rim band
  const n = Math.max(64, Math.round(2 * Math.PI * R));
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    for (const f of [rim - 0.02, rim - 0.06]) {
      const x = Math.round(cx + Math.cos(t) * R * f);
      const y = Math.round(cy + Math.sin(t) * R * f);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const k = y * w + x;
      const o = k * 4;
      if (!seen[k] && isMilk(px[o], px[o + 1], px[o + 2], px[o + 3])) {
        seen[k] = 1;
        stack.push(k);
      }
    }
  }
  let cleared = 0;
  while (stack.length) {
    const k = stack.pop()!;
    const x = k % w;
    const y = (k - x) / w;
    const o = k * 4;
    px[o + 3] = Math.round(px[o + 3] * keep);
    cleared++;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = ny * w + nx;
      if (seen[nk] || !inside(nx, ny, rim)) continue;
      const no = nk * 4;
      if (!isMilk(px[no], px[no + 1], px[no + 2], px[no + 3])) continue;
      seen[nk] = 1;
      stack.push(nk);
    }
  }
  return cleared;
}

const cache = new Map<string, Promise<string | null>>();

/** the glass version of a bubble picture as a data URL (null: could not be read — the painted one is used) */
export function glassOf(src: string): Promise<string | null> {
  let p = cache.get(src);
  if (p) return p;
  p = (async () => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = src;
      await img.decode();
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h || w * h > 1_200_000) return null;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (!g) return null;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h);
      // too little milk found: not a milky bubble (leave it as painted)
      if (clearMilk(d.data, w, h) < w * h * 0.04) return null;
      g.putImageData(d, 0, 0);
      return c.toDataURL('image/webp', 0.9);
    } catch {
      return null;
    }
  })();
  cache.set(src, p);
  return p;
}
