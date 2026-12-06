/**
 * The layered mini's pixels (port of compose.py compose), in plain TypeScript so the residents' bake (scripts) and each
 * member's (api look.mini) draw exactly the same: the boat, a soft contact shadow on the booth top, the chibi scaled and
 * placed by rule (mercuryLayer placeChibi) with a light tint and a rim glow in the boat's colour, shown only where the
 * rig lets it (above the occluders' edge, outside the in-front pieces; 4 samples a pixel for a clean edge).
 */
import { LAYER_CHAR_SCALE, analyseChibi, placeChibi, shrinkAlpha, showsAt, lineY, type Alpha, type LayerRig, type Placement, type ChibiMetrics } from './mercuryLayer';

export interface Rgba {
  w: number;
  h: number;
  /** RGBA, 4 bytes a pixel, straight (not premultiplied) alpha */
  data: Uint8Array;
}

const hex = (h: string): [number, number, number] => {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) || 0) as [number, number, number];
};

export const alphaOf = (im: Rgba): Alpha => {
  const a = new Uint8Array(im.w * im.h);
  for (let i = 0; i < a.length; i++) a[i] = im.data[i * 4 + 3];
  return { w: im.w, h: im.h, a };
};

/** box-shrink by an integer factor (premultiplied) */
function boxShrink(src: Rgba, k: number): Rgba {
  const w = Math.max(1, Math.floor(src.w / k));
  const h = Math.max(1, Math.floor(src.h / k));
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < k; dy++) {
        for (let dx = 0; dx < k; dx++) {
          const i = ((y * k + dy) * src.w + (x * k + dx)) * 4;
          const al = src.data[i + 3];
          r += src.data[i] * al;
          g += src.data[i + 1] * al;
          b += src.data[i + 2] * al;
          a += al;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
      }
      out[o + 3] = a / (k * k);
    }
  }
  return { w, h, data: out };
}

/** resize with premultiplied bilinear sampling (an integer box shrink first when shrinking a lot) */
export function resizeRgba(src0: Rgba, nw: number, nh: number): Rgba {
  let src = src0;
  const k = Math.floor(Math.min(src.w / nw, src.h / nh));
  if (k >= 2) src = boxShrink(src, k);
  const out = new Uint8Array(nw * nh * 4);
  const sx = src.w / nw;
  const sy = src.h / nh;
  for (let y = 0; y < nh; y++) {
    const fy = Math.min(src.h - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(src.h - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < nw; x++) {
      const fx = Math.min(src.w - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(src.w - 1, x0 + 1);
      const tx = fx - x0;
      let r = 0, g = 0, b = 0, a = 0;
      const acc = (xx: number, yy: number, wt: number) => {
        const i = (yy * src.w + xx) * 4;
        const al = src.data[i + 3] * wt;
        r += src.data[i] * al;
        g += src.data[i + 1] * al;
        b += src.data[i + 2] * al;
        a += al;
      };
      acc(x0, y0, (1 - tx) * (1 - ty));
      acc(x1, y0, tx * (1 - ty));
      acc(x0, y1, (1 - tx) * ty);
      acc(x1, y1, tx * ty);
      const o = (y * nw + x) * 4;
      if (a > 0) {
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
      }
      out[o + 3] = Math.round(a);
    }
  }
  return { w: nw, h: nh, data: out };
}

/** a separable box blur of a one-channel picture */
function blur1(a: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r < 1) return a;
  const tmp = new Float32Array(a.length);
  const out = new Float32Array(a.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += a[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s / n;
      s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / n;
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

/** draw `top` (straight alpha, with an extra alpha factor per pixel) over `dst` at (ox, oy) */
function over(dst: Rgba, top: Rgba, ox: number, oy: number, k?: Float32Array): void {
  for (let y = 0; y < top.h; y++) {
    const dy = y + oy;
    if (dy < 0 || dy >= dst.h) continue;
    for (let x = 0; x < top.w; x++) {
      const dx = x + ox;
      if (dx < 0 || dx >= dst.w) continue;
      const i = (y * top.w + x) * 4;
      const sa = (top.data[i + 3] / 255) * (k ? k[y * top.w + x] : 1);
      if (sa <= 0) continue;
      const o = (dy * dst.w + dx) * 4;
      const da = dst.data[o + 3] / 255;
      const oa = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) dst.data[o + c] = Math.round((top.data[i + c] * sa + dst.data[o + c] * da * (1 - sa)) / oa);
      dst.data[o + 3] = Math.round(oa * 255);
    }
  }
}

export interface ComposeResult {
  out: Rgba;
  p: Placement;
  m: ChibiMetrics;
}

/**
 * the layered mini: `boat` is the full frame (rig coordinates; any size, scaled), `chibi` the person's cut-out chibi
 * (any size), `glow` the boat's light colour, `key` a resident's key (their size tuning)
 */
export function composeMini(boat: Rgba, chibi: Rgba, rig: LayerRig, glow: string, key?: string | null): ComposeResult | null {
  const F = boat.w / 1024;
  // measure on a copy at most 600 px tall, place in the 1024 frame
  const full = alphaOf(chibi);
  const { al, k } = shrinkAlpha(full, 600);
  const m0 = analyseChibi(al);
  if (!m0) return null;
  const { m, p } = placeChibi(rig, al, m0, LAYER_CHAR_SCALE[key ?? ''] ?? 1);
  // the chibi at its size in the boat's frame (from the full-size picture)
  const s = (p.s / k) * F;
  const cw = Math.max(1, Math.round(chibi.w * s));
  const ch = Math.max(1, Math.round(chibi.h * s));
  const cs = resizeRgba(chibi, cw, ch);
  const ox = Math.round(p.ox * F);
  const oy = Math.round(p.oy * F);
  const g = hex(glow);
  // rim: the chibi's alpha minus its 5-px erosion (scaled)
  const n = cw * ch;
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = cs.data[i * 4 + 3] / 255;
  const er = Math.max(1, Math.round(2 * F));
  const ero = new Float32Array(n);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      let mn = 1;
      for (let dy = -er; dy <= er && mn > 0; dy++) {
        const yy = y + dy;
        for (let dx = -er; dx <= er; dx++) {
          const xx = x + dx;
          const v = yy < 0 || yy >= ch || xx < 0 || xx >= cw ? 0 : a[yy * cw + xx];
          if (v < mn) mn = v;
        }
      }
      ero[y * cw + x] = mn;
    }
  }
  const vis = new Float32Array(n);
  const sub = [-0.25, 0.25];
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = y * cw + x;
      if (a[i] <= 0) continue;
      let v = 0;
      for (const sy of sub) for (const sx of sub) if (showsAt(rig, (ox + x + 0.5 + sx) / F, (oy + y + 0.5 + sy) / F)) v++;
      vis[i] = v / 4;
      const e = Math.max(0, a[i] - ero[i]);
      const o = i * 4;
      for (let c = 0; c < 3; c++) {
        const t = cs.data[o + c] * 0.9 + g[c] * 0.1;
        cs.data[o + c] = Math.round(t * (1 - 0.35 * e) + g[c] * 0.35 * e);
      }
    }
  }
  const out: Rgba = { w: boat.w, h: boat.h, data: new Uint8Array(boat.data) };
  // contact shadow on the booth top under the edge, where the body meets it
  const cols: number[] = [];
  for (let x = 0; x < cw; x++) {
    let any = false;
    for (let y = 0; y < ch && !any; y++) if (vis[y * cw + x] > 0.5 && a[y * cw + x] > 0.24) any = true;
    if (any) cols.push(ox + x);
  }
  const [xl, xr] = [rig.booth[0] * F, rig.booth[1] * F];
  const inBooth = cols.filter((x) => x >= xl && x <= xr);
  if (inBooth.length) {
    const x0 = Math.min(...inBooth);
    const x1 = Math.max(...inBooth);
    const sh = new Float32Array(boat.w * boat.h);
    const depth = 10 * F;
    for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      const y0 = lineY(rig.edge, x / F) * F;
      for (let y = Math.floor(y0); y < y0 + depth && y < boat.h; y++) if (x >= 0 && x < boat.w && y >= 0) sh[y * boat.w + x] = 110 / 255;
    }
    const bl = blur1(blur1(sh, boat.w, boat.h, Math.max(1, Math.round(4 * F))), boat.w, boat.h, Math.max(1, Math.round(2 * F)));
    for (let i = 0; i < bl.length; i++) {
      if (bl[i] <= 0.004) continue;
      const o = i * 4;
      if (out.data[o + 3] === 0) continue;
      const t = bl[i];
      out.data[o] = Math.round(out.data[o] * (1 - t) + 10 * t);
      out.data[o + 1] = Math.round(out.data[o + 1] * (1 - t) + 5 * t);
      out.data[o + 2] = Math.round(out.data[o + 2] * (1 - t) + 20 * t);
    }
  }
  over(out, cs, ox, oy, vis);
  return { out, p, m };
}
