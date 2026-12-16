/**
 * 3D goods (client 2026-12-16, グッズを3Dで作る魔法): pure helpers with no three.js and no DOM, so they are unit-tested —
 * how a member's art fits a print area, and the die-cut outline of a cut-out art (アクスタ / ステッカー) traced from its
 * alpha. Everything here is self-made (MIT, this repository).
 */

export type Size = { w: number; h: number };

/**
 * The art inside a print area. `contain` keeps the whole art (Tシャツ, トート, マグ: a print never crops a member's
 * work); `cover` fills the area and crops the overflow evenly (缶バッジ, キャンバス, スマホケース: an edge-to-edge
 * print). `uv` is the part of the art that shows, for a texture's repeat/offset (y counted from the bottom, as in GL).
 */
export function fitArt(art: Size, area: Size, mode: 'contain' | 'cover'): { w: number; h: number; uv: { x: number; y: number; w: number; h: number } } {
  const ra = art.w / art.h;
  const rb = area.w / area.h;
  if (mode === 'contain') {
    const w = ra >= rb ? area.w : area.h * ra;
    const h = ra >= rb ? area.w / ra : area.h;
    return { w, h, uv: { x: 0, y: 0, w: 1, h: 1 } };
  }
  // cover: the area is full; the art's longer side is cropped from both ends
  if (ra >= rb) {
    const uw = rb / ra;
    return { w: area.w, h: area.h, uv: { x: (1 - uw) / 2, y: 0, w: uw, h: 1 } };
  }
  const uh = ra / rb;
  return { w: area.w, h: area.h, uv: { x: 0, y: (1 - uh) / 2, w: 1, h: uh } };
}

/** alpha → a 0/1 mask at threshold, grown by `grow` pixels (the die-cut margin round the art) */
export function maskOf(alpha: Uint8Array | Uint8ClampedArray, w: number, h: number, grow: number, threshold = 96): Uint8Array {
  let m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = alpha[i] >= threshold ? 1 : 0;
  // a square-then-diamond grow per step reads as a rounded margin, like a cutter's offset
  for (let s = 0; s < grow; s++) {
    const n = new Uint8Array(m);
    const diag = s % 2 === 1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (m[y * w + x]) continue;
        const at = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < w && yy < h && m[yy * w + xx] === 1;
        if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) || (diag && (at(x - 1, y - 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x + 1, y + 1)))) n[y * w + x] = 1;
      }
    m = n;
  }
  // small holes inside the outline would leave dents in the acrylic: fill everything not reachable from the border
  const out = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!m[i] && !out[i]) {
      out[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) push(x), push((h - 1) * w + x);
  for (let y = 0; y < h; y++) push(y * w), push(y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  for (let i = 0; i < w * h; i++) m[i] = out[i] ? 0 : 1;
  return m;
}

/**
 * The outer outline of the largest blob in a mask, as a closed polygon in pixel units (x right, y down), walked along
 * pixel edges (Moore-style boundary following) and then simplified. Returns [] for an empty mask.
 */
export function outlineOf(mask: Uint8Array, w: number, h: number, tolerance = 1.2): [number, number][] {
  // largest blob first, so stray specks never become a second cutter path
  const label = new Int32Array(w * h).fill(-1);
  let best = -1;
  let bestSize = 0;
  let bestStart = -1;
  for (let i = 0, id = 0; i < w * h; i++) {
    if (!mask[i] || label[i] >= 0) continue;
    let size = 0;
    const st = [i];
    label[i] = id;
    while (st.length) {
      const j = st.pop()!;
      size++;
      const x = j % w;
      const y = (j / w) | 0;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1])
        if (k >= 0 && mask[k] && label[k] < 0) {
          label[k] = id;
          st.push(k);
        }
    }
    if (size > bestSize) {
      bestSize = size;
      best = id;
      bestStart = i;
    }
    id++;
  }
  if (best < 0) return [];
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === best;
  // walk the boundary on the pixel-corner grid, keeping the blob on the right hand
  const sx = bestStart % w;
  const sy = (bestStart / w) | 0;
  const pts: [number, number][] = [];
  let x = sx;
  let y = sy; // corner (x, y) = top-left of the start pixel; the start pixel is the first in scan order, so its top edge is outside
  let dir = 0; // 0 right, 1 down, 2 left, 3 up
  const DX = [1, 0, -1, 0];
  const DY = [0, 1, 0, -1];
  for (let guard = 0; guard < 4 * (w + 1) * (h + 1); guard++) {
    pts.push([x, y]);
    x += DX[dir];
    y += DY[dir];
    if (x === sx && y === sy && pts.length > 2) break;
    // the two pixels ahead of corner (x, y) in the walking direction: left-ahead and right-ahead
    const ahead = (d: number): [boolean, boolean] => {
      switch (d) {
        case 0:
          return [inside(x, y - 1), inside(x, y)];
        case 1:
          return [inside(x, y), inside(x - 1, y)];
        case 2:
          return [inside(x - 1, y), inside(x - 1, y - 1)];
        default:
          return [inside(x - 1, y - 1), inside(x, y - 1)];
      }
    };
    const [l, r] = ahead(dir);
    if (l) dir = (dir + 3) % 4; // blob turns left: follow it
    else if (!r) dir = (dir + 1) % 4; // nothing ahead on the right: turn right
  }
  return simplify(pts, tolerance);
}

/** Ramer–Douglas–Peucker on a closed polygon */
export function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 8) return pts;
  // split the ring at its two farthest-apart points so RDP runs on two open chains
  let far = 0;
  let d0 = -1;
  for (let i = 0; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > d0) (d0 = d), (far = i);
  }
  const rdp = (a: [number, number][]): [number, number][] => {
    if (a.length < 3) return a;
    const [x1, y1] = a[0];
    const [x2, y2] = a[a.length - 1];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    let idx = 0;
    let dm = 0;
    for (let i = 1; i < a.length - 1; i++) {
      const d = Math.abs((y2 - y1) * a[i][0] - (x2 - x1) * a[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > dm) (dm = d), (idx = i);
    }
    if (dm <= tol) return [a[0], a[a.length - 1]];
    const l = rdp(a.slice(0, idx + 1));
    const r = rdp(a.slice(idx));
    return [...l.slice(0, -1), ...r];
  };
  const a = rdp(pts.slice(0, far + 1));
  const b = rdp([...pts.slice(far), pts[0]]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/** signed area (pixel units, y down): > 0 is clockwise on screen */
export const areaOf = (p: [number, number][]) => p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0) / 2;
