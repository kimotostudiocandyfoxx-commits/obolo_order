/**
 * Legibility metric for painted words (R131: outlines were filling the counters of メ カ ペ ン 画 ス ケ ボ ー).
 * ref   = 1 where the bare glyph fill is (w*h)       light = 1 where the final render is paper-light (cream face)
 * The "counters" are the background pixels of the bare glyphs that a morphological closing of radius r fills: the holes and the narrow gaps between strokes.
 * openness = the share of them that is still paper-light in the final render (1 = every counter open, 0 = all filled in).
 */
function boxMax(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r) && !m; k++) m = src[y * w + k]; tmp[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r) && !m; k++) m = tmp[k * w + x]; out[y * w + x] = m; }
  return out;
}
export function counterOpenness(ref: Uint8Array, light: Uint8Array, w: number, h: number, r: number): { openness: number; counters: number } {
  const dil = boxMax(ref, w, h, r);
  const inv = dil.map((v) => 1 - v);
  const ero = boxMax(inv, w, h, r).map((v) => 1 - v); // closing = erode(dilate)
  let n = 0, open = 0;
  for (let i = 0; i < w * h; i++) if (ero[i] && !ref[i]) { n++; if (light[i]) open++; }
  return { openness: n ? open / n : 1, counters: n };
}
