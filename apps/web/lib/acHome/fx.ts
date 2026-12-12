/**
 * Client 2026-12-11 (AC homes, D forms by code only — no picture is painted per member): the portrait forms' effects,
 * made once per picture in the browser and kept (a small canvas, a data URL).
 *  - `stained`: the bust as crystal glass — cells of one colour each (a jittered Voronoi of the picture), dark lead
 *    lines between them, the colours lifted so light seems to pass through;
 *  - `page`: the bust as an engraving in sepia ink — tone turned into fine diagonal hatching on transparent paper, so the
 *    painted page shows through.
 * Pure helpers (cells, hatch) are tested in fx.test.ts; the canvas part only runs in the browser.
 */
export type FxKind = 'stained' | 'lancet' | 'page';

/** the bust: the top `frac` of the figure, centred on the head (fractions of the trimmed picture) */
export const BUST = { stained: 0.34, lancet: 0.5, page: 0.36 } as const;

/** jittered seeds on a grid (deterministic): about one cell per `cell` px */
export function seeds(w: number, h: number, cell: number, seed = 7): [number, number][] {
  let r = seed >>> 0;
  const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out: [number, number][] = [];
  for (let y = cell / 2; y < h + cell / 2; y += cell) for (let x = cell / 2; x < w + cell / 2; x += cell) out.push([x + (rnd() - 0.5) * cell * 0.9, y + (rnd() - 0.5) * cell * 0.9]);
  return out;
}

/** each pixel's nearest seed and whether it lies on a border (the second nearest within `edge` px) */
export function cells(w: number, h: number, pts: readonly [number, number][], edge = 1.3): { lab: Int32Array; border: Uint8Array } {
  const lab = new Int32Array(w * h);
  const border = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let b1 = Infinity;
      let b2 = Infinity;
      let li = 0;
      for (let i = 0; i < pts.length; i++) {
        const dx = pts[i][0] - x;
        const dy = pts[i][1] - y;
        if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue;
        const d = dx * dx + dy * dy;
        if (d < b1) {
          b2 = b1;
          b1 = d;
          li = i;
        } else if (d < b2) b2 = d;
      }
      lab[y * w + x] = li;
      border[y * w + x] = Math.sqrt(b2) - Math.sqrt(b1) < edge ? 1 : 0;
    }
  return { lab, border };
}

/** the hatching's ink at a pixel: darker tone, more lines (two diagonal sets, the second only in the shadows) */
export function hatch(x: number, y: number, lum: number): number {
  const a = Math.abs(((x + y) % 5) - 2.5) / 2.5;
  const b = Math.abs(((x - y + 1000) % 6) - 3) / 3;
  const t1 = lum < 0.82 && a < 1 - lum ? 1 : 0;
  const t2 = lum < 0.42 && b < 0.55 - lum ? 1 : 0;
  return Math.max(t1, t2, lum < 0.16 ? 1 : 0);
}

const JEWELS = [
  [70, 110, 230],
  [150, 90, 210],
  [235, 185, 80],
  [60, 180, 190],
  [220, 100, 150],
  [120, 150, 255],
  [250, 220, 150],
] as const;

const made = new Map<string, Promise<string | null>>();

/** the effect for a picture at about `w`×`h` px (made once, kept) */
export function fxOf(src: string, kind: FxKind, w: number, h: number): Promise<string | null> {
  // drawn at twice the box (sharp on a phone's screen), capped
  const W = Math.max(60, Math.min(360, Math.round(w * 2)));
  const H = Math.max(60, Math.min(520, Math.round(h * 2)));
  const key = `${kind}|${src}|${W}x${H}`;
  let p = made.get(key);
  if (!p) {
    p = make(src, kind, W, H).catch(() => null);
    made.set(key, p);
  }
  return p;
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => ok(im);
    im.onerror = no;
    im.src = src;
  });
}

/** the bust of a figure picture drawn to cover W×H (its head near the top) */
function bust(im: HTMLImageElement, frac: number, W: number, H: number): ImageData {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  // where the head is: the middle of the solid pixels in the picture's top rows
  const t = document.createElement('canvas');
  const tw = 96;
  const th = Math.round((tw * im.naturalHeight) / im.naturalWidth);
  t.width = tw;
  t.height = th;
  const tg = t.getContext('2d', { willReadFrequently: true })!;
  tg.drawImage(im, 0, 0, tw, th);
  const ta = tg.getImageData(0, 0, tw, th).data;
  let top = 0;
  while (top < th && ![...Array(tw).keys()].some((x) => ta[(top * tw + x) * 4 + 3] > 60)) top++;
  let sum = 0;
  let n = 0;
  for (let y = top; y < Math.min(th, top + Math.round(th * 0.08)); y++)
    for (let x = 0; x < tw; x++)
      if (ta[(y * tw + x) * 4 + 3] > 60) {
        sum += x;
        n++;
      }
  const headX = n ? (sum / n / tw) * im.naturalWidth : im.naturalWidth / 2;
  const y0 = Math.max(0, (top / th) * im.naturalHeight - im.naturalHeight * 0.02);
  const sh = im.naturalHeight * frac;
  const sw = Math.min(im.naturalWidth, sh * (W / H));
  const sx = Math.max(0, Math.min(im.naturalWidth - sw, headX - sw / 2));
  g.drawImage(im, sx, y0, sw, sh, 0, 0, W, H);
  return g.getImageData(0, 0, W, H);
}

async function make(src: string, kind: FxKind, W: number, H: number): Promise<string> {
  const im = await load(src);
  const d = bust(im, BUST[kind], W, H);
  const px = d.data;
  const out = new ImageData(W, H);
  const o = out.data;
  if (kind !== 'page') {
    const pts = seeds(W, H, kind === 'lancet' ? Math.max(6, Math.round(W / 11)) : Math.max(7, Math.round(W / 15)));
    const { lab, border } = cells(W, H, pts, 1.1);
    // each cell's colour over the glass's own (deep blue to violet where the figure is not)
    const sum = new Float64Array(pts.length * 3);
    const cnt = new Float64Array(pts.length);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const a = px[i * 4 + 3] / 255;
        const t = y / H;
        const bg = [42 + 50 * t, 62 - 10 * t, 150 + 10 * t];
        const L = lab[i];
        for (let k = 0; k < 3; k++) sum[L * 3 + k] += px[i * 4 + k] * a + bg[k] * (1 - a);
        cnt[L]++;
      }
    for (let i = 0; i < W * H; i++) {
      const L = lab[i];
      const n = Math.max(1, cnt[L]);
      // the cell's colour with some of the picture's own detail kept (the face stays readable)
      const a0 = px[i * 4 + 3] / 255;
      const t0 = ((i / W) | 0) / H;
      const own = [px[i * 4] * a0 + (42 + 50 * t0) * (1 - a0), px[i * 4 + 1] * a0 + (62 - 10 * t0) * (1 - a0), px[i * 4 + 2] * a0 + (160) * (1 - a0)];
      // the lancet (a small window, client 2026-12-12): the figure keeps more of its own picture so it reads at a glance
      const keep = kind === 'lancet' ? (a0 > 0.5 ? 0.72 : 0.15) : 0.45;
      let r = (sum[L * 3] / n) * (1 - keep) + own[0] * keep;
      let g = (sum[L * 3 + 1] / n) * (1 - keep) + own[1] * keep;
      let b = (sum[L * 3 + 2] / n) * (1 - keep) + own[2] * keep;
      // lifted and saturated: light through coloured glass
      const m = (r + g + b) / 3;
      r = m + (r - m) * 1.45 + 18;
      g = m + (g - m) * 1.45 + 18;
      b = m + (b - m) * 1.45 + 26;
      // each pane a little toward one of the glass's jewel colours (blue, violet, gold, teal, rose)
      const jw = JEWELS[L % JEWELS.length];
      const tint = kind === 'lancet' ? (a0 > 0.5 ? 0.08 : 0.35) : 0.2;
      r = r * (1 - tint) + jw[0] * tint;
      g = g * (1 - tint) + jw[1] * tint;
      b = b * (1 - tint) + jw[2] * tint;
      const x = i % W;
      const y = (i / W) | 0;
      const glow = 0.9 + 0.45 * Math.exp(-(((x - W / 2) / (W * 0.55)) ** 2 + ((y - H * 0.35) / (H * 0.6)) ** 2));
      if (border[i]) {
        o[i * 4] = 24;
        o[i * 4 + 1] = 20;
        o[i * 4 + 2] = 40;
      } else {
        o[i * 4] = Math.min(255, r * glow * 1.05);
        o[i * 4 + 1] = Math.min(255, g * glow * 1.05);
        o[i * 4 + 2] = Math.min(255, b * glow * 1.1);
      }
      o[i * 4 + 3] = 255;
    }
  } else {
    // tone: luminance stretched to the figure's own range
    let lo = 255;
    let hi = 0;
    for (let i = 0; i < W * H; i++) {
      if (px[i * 4 + 3] < 60) continue;
      const l = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2];
      lo = Math.min(lo, l);
      hi = Math.max(hi, l);
    }
    const span = Math.max(30, hi - lo);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const a = px[i * 4 + 3] / 255;
        if (a < 0.2) continue;
        const lum = (0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2] - lo) / span;
        // tone in ink, the hatching cut into it (lines in the mid tones, solid in the deepest), faded at the edges
        const tone = Math.pow(1 - lum, 1.25);
        const lines = hatch(x >> 1, y >> 1, lum) ? 1 : 0.45;
        const fade = Math.min(1, Math.max(0, 1.35 - Math.hypot((x - W / 2) / (W * 0.52), (y - H * 0.45) / (H * 0.62))));
        o[i * 4] = 64;
        o[i * 4 + 1] = 40;
        o[i * 4 + 2] = 20;
        o[i * 4 + 3] = Math.round(255 * a * fade * Math.min(0.9, tone * lines * 1.05));
      }
  }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  c.getContext('2d')!.putImageData(out, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * CSS matrix3d that maps a w×h box onto a quad (TL, TR, BR, BL in px): the theater's screen seen at an angle
 */
export function quadMatrix(w: number, h: number, q: readonly (readonly [number, number])[]): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  // the unit square → quad (Heckbert)
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const hh = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + hh * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + hh * y3;
  const f = y0;
  // compose with the box → unit square scale
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, hh / h, 0, 0, 1, 0, c, f, 0, 1];
  return `matrix3d(${m.map((v) => +v.toFixed(8)).join(',')})`;
}
