/**
 * The numeral 8 on the for-sale coin (R131, owner: "the 8 is sometimes up / down / right, not in the middle of the circle").
 * Every renderer of the 8 (WebGL idle atlas, room atlas + figure-8 coin, the DOM frame) centres the glyph by its INK bounding box
 * (actualBoundingBox*), never by the font's ascent / descent / em box, so it does not depend on the face, its metrics, the fallback
 * that is used while the face loads, the scale or the DPR.
 */
export type InkBox = { left: number; right: number; ascent: number; descent: number };

/** where to put the origin (textAlign left, alphabetic baseline) so that the ink box centre lands on (cx, cy) */
export function originForInkCentre(m: InkBox, cx: number, cy: number) {
  return { x: cx - (m.right - m.left) / 2, y: cy - (m.descent - m.ascent) / 2 };
}

const INK_CACHE = new Map<string, InkBox>();
const SS = 4;
/** the glyph's true ink box in px: rendered 4x on a scratch canvas and scanned (measureText's box is rounded outward by some engines: up to ~1 px off on a small coin) */
function scannedInk(font: string, text: string, scale = 1): InkBox | null {
  const key = font + '|' + text + '|' + scale;
  const hit = INK_CACHE.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  if (!m) return null;
  const px = parseFloat(m[1]), big = font.replace(m[0], `${px * SS * scale}px`);
  const E = px * SS * scale, pad = Math.ceil(E * 0.6), W = Math.ceil(E * 1.6) + 2 * pad, H = Math.ceil(E * 1.6) + 2 * pad;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.font = big;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#000';
  const ox = pad, oy = pad + E;
  g.fillText(text, ox, oy);
  const d = g.getImageData(0, 0, W, H).data;
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const q = SS * scale, box = { left: (ox - x0) / q, right: (x1 + 1 - ox) / q, ascent: (oy - y0) / q, descent: (y1 + 1 - oy) / q };
  INK_CACHE.set(key, box);
  return box;
}

/** fills `text` (the 8) with its ink centred on (cx, cy); `g.font` / `g.fillStyle` are set by the caller; leaves the context state as it found it */
export function fillInkCentred(g: CanvasRenderingContext2D, text: string, cx: number, cy: number) {
  g.save();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  let box = scannedInk(g.font, text, Math.max(1, g.getTransform().a));
  if (!box) {
    const t = g.measureText(text);
    box = { left: t.actualBoundingBoxLeft, right: t.actualBoundingBoxRight, ascent: t.actualBoundingBoxAscent, descent: t.actualBoundingBoxDescent };
  }
  const o = originForInkCentre(box, cx, cy);
  g.fillText(text, o.x, o.y);
  g.restore();
}

/** the ink bounding box centre of an RGBA image, relative to its own centre, as fractions of its width: used by the pixel tests */
export function inkCentreOffset(data: Uint8ClampedArray, w: number, h: number, isInk: (r: number, g: number, b: number, a: number) => boolean) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (isInk(data[i], data[i + 1], data[i + 2], data[i + 3])) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) return null;
  return { dx: ((x0 + x1 + 1) / 2 - w / 2) / w, dy: ((y0 + y1 + 1) / 2 - h / 2) / w };
}
