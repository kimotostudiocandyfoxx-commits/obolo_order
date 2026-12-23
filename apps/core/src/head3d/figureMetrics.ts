/**
 * Free, code-only measurement of a finished figure (stage 3B): the silhouette box and the SUNGLASSES (every figure wears the same round dark lenses),
 * which are the one landmark all figures share. Pure functions over raw RGBA bytes (no image library here), used to
 *  - measure how much the generated 2D figures vary (head size / position as a fraction of figure height),
 *  - fit the member's 3D head onto the canonical body so it agrees with the member's own 2D picture,
 *  - compare a render of the 3D figure with the 2D picture (acceptance test).
 */
export interface Rgba {
  data: Uint8Array | Uint8ClampedArray | Buffer;
  width: number;
  height: number;
}
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** one lens: centre and size in pixels */
export interface Lens {
  cx: number;
  cy: number;
  w: number;
  h: number;
}
export interface GlassesMetrics {
  left: Lens;
  right: Lens;
  /** centre between the two lenses, pixels */
  cx: number;
  cy: number;
  /** distance between the lens centres, pixels */
  dist: number;
  /** lens width, pixels */
  lensW: number;
}
/** the blue gem of the robe clasp: the centre of the top-most cluster of blue pixels below the face (the body's centre line on the chest) */
export interface Gem {
  cx: number;
  cy: number;
}
export interface FigureMetrics {
  /** the clasp gem, or null (a head-only picture has none) */
  gem: Gem | null;
  /** glasses centre minus gem centre, as a fraction of the figure height: where the head sits sideways relative to the body's own centre line */
  glassesXFromGem: number | null;
  box: Box;
  /** figure height (box), pixels */
  h: number;
  glasses: GlassesMetrics | null;
  /** all fractions are of the figure height; y counts UP from the feet (box bottom) so hair volume above does not move it */
  glassesYUp: number | null;
  glassesXFromCentre: number | null;
  lensDistFrac: number | null;
  lensWFrac: number | null;
}

export function alphaBox(img: Rgba, thr = 128): Box | null {
  const { data, width: W, height: H } = img;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/** the two round dark lenses: dark (max channel < th) round blobs in the upper half, the best similar pair side by side */
export function findGlasses(img: Rgba, box: Box): GlassesMetrics | null {
  const { data, width: W, height: H } = img;
  const lim = Math.round(box.y0 + (box.y1 - box.y0) * 0.88);
  for (const th of [80, 110, 130]) {
    const dark = new Uint8Array(W * H);
    for (let y = box.y0; y < lim; y++) for (let x = box.x0; x <= box.x1; x++) { const i = (y * W + x) * 4; if (data[i + 3] > 200 && Math.max(data[i], data[i + 1], data[i + 2]) < th) dark[y * W + x] = 1; }
    const seen = new Uint8Array(W * H);
    const comps: { n: number; bw: number; bh: number; cx: number; cy: number }[] = [];
    for (let s = 0; s < W * H; s++) {
      if (!dark[s] || seen[s]) continue;
      const st = [s]; seen[s] = 1;
      let n = 0, bx0 = W, bx1 = 0, by0 = H, by1 = 0, sx = 0, sy = 0;
      while (st.length) {
        const p = st.pop()!; n++;
        const x = p % W, y = (p / W) | 0; sx += x; sy += y;
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
        for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && dark[q] && !seen[q]) { seen[q] = 1; st.push(q); }
      }
      const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
      // lens-sized, round, mostly filled (hair is big and ragged)
      const fh = box.y1 - box.y0 + 1;
      if (bw / fh > 0.045 && bw / fh < 0.4 && n > 0.0008 * fh * fh && bw / bh > 0.75 && bw / bh < 1.35 && n / (bw * bh) > 0.6 && n / (bw * bh) < 0.9) comps.push({ n, bw, bh, cx: sx / n, cy: sy / n });
    }
    let best: { a: (typeof comps)[number]; b: (typeof comps)[number]; sc: number } | null = null;
    for (const a of comps) for (const b of comps) {
      if (a.cx >= b.cx) continue;
      const sim = Math.min(a.n, b.n) / Math.max(a.n, b.n), dy = Math.abs(a.cy - b.cy) / a.bw, gap = (b.cx - a.cx) / a.bw;
      if (sim > 0.6 && dy < 0.35 && gap > 1.0 && gap < 2.2 && (!best || sim - dy > best.sc)) best = { a, b, sc: sim - dy };
    }
    if (best) return { left: { cx: best.a.cx, cy: best.a.cy, w: best.a.bw, h: best.a.bh }, right: { cx: best.b.cx, cy: best.b.cy, w: best.b.bw, h: best.b.bh }, cx: (best.a.cx + best.b.cx) / 2, cy: (best.a.cy + best.b.cy) / 2, dist: best.b.cx - best.a.cx, lensW: (best.a.bw + best.b.bw) / 2 };
  }
  return null;
}

/** the clasp gem: blue pixels (b > r + 50, b > g + 20) below the glasses; the top-most cluster (within 6 % of the figure height of the highest blue row) */
export function findGem(img: Rgba, box: Box, minY: number): Gem | null {
  const { data, width: W } = img;
  const pts: Array<[number, number]> = [];
  for (let y = Math.max(box.y0, Math.round(minY)); y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) { const i = (y * W + x) * 4; if (data[i + 3] > 200 && data[i + 2] > data[i] + 50 && data[i + 2] > data[i + 1] + 20) pts.push([x, y]); }
  if (pts.length < 20) return null;
  const top = Math.min(...pts.map((p) => p[1])), g = pts.filter((p) => p[1] < top + (box.y1 - box.y0) * 0.06);
  return { cx: g.reduce((s, p) => s + p[0], 0) / g.length, cy: g.reduce((s, p) => s + p[1], 0) / g.length };
}

export function measureFigure(img: Rgba): FigureMetrics | null {
  const box = alphaBox(img);
  if (!box) return null;
  const h = box.y1 - box.y0 + 1;
  const g = findGlasses(img, box);
  const gem = g ? findGem(img, box, g.cy + g.dist * 0.5) : null;
  return {
    box, h, glasses: g, gem,
    glassesXFromGem: g && gem ? (g.cx - gem.cx) / h : null,
    glassesYUp: g ? (box.y1 - g.cy) / h : null,
    glassesXFromCentre: g ? (g.cx - (box.x0 + box.x1) / 2) / h : null,
    lensDistFrac: g ? g.dist / h : null,
    lensWFrac: g ? g.lensW / h : null,
  };
}

/** the horizontal centre of the feet: the mean x of the opaque pixels in the bottom 12 % of the box (hair, ears and a leaning pose do not move it) */
export function feetCentreX(img: Rgba, box: Box): number {
  let sx = 0, n = 0;
  for (let y = box.y1 - Math.round((box.y1 - box.y0) * 0.12); y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) if (img.data[(y * img.width + x) * 4 + 3] > 128) { sx += x; n++; }
  return n ? sx / n : (box.x0 + box.x1) / 2;
}

/** silhouette IoU of two same-size alpha images after aligning the feet (box bottom and feet centre) and scaling `b` to `a`'s box height */
export function silhouetteIoU(a: Rgba, b: Rgba): number {
  const ba = alphaBox(a), bb = alphaBox(b);
  if (!ba || !bb) return 0;
  const k = (ba.y1 - ba.y0 + 1) / (bb.y1 - bb.y0 + 1);
  const cxa = feetCentreX(a, ba), cxb = feetCentreX(b, bb);
  let inter = 0, uni = 0;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const A = a.data[(y * a.width + x) * 4 + 3] > 128;
    // inverse map into b
    const bx = Math.round((x - cxa) / k + cxb), by = Math.round(bb.y1 - (ba.y1 - y) / k);
    const B = bx >= 0 && bx < b.width && by >= 0 && by < b.height && b.data[(by * b.width + bx) * 4 + 3] > 128;
    if (A && B) inter++;
    if (A || B) uni++;
  }
  return uni ? inter / uni : 0;
}
