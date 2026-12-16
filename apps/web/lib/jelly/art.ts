/**
 * Mercury jelly: loading the shared painted jelly and the riders (browser only). One download of the jelly picture
 * for the whole home; a rider is the member's own seated mini when there is one, else a sample (lib/jelly/rider.ts).
 */
import type { BodyDef } from './body';

export const JELLY_BASE = '/mercury-jelly';

export interface RiderArt {
  img: CanvasImageSource;
  w: number;
  h: number;
  /** where the hips rest in the picture (px) and the body's width there */
  seatX: number;
  seatY: number;
  bodyW: number;
  /** the pose this picture shows, and how big to draw it against the standard sitter (lying / curled poses read smaller) */
  pose?: string;
  scale?: number;
}
export interface RiderDef { id: string; src: string; w: number; h: number; seatX: number; seatY: number; bodyW: number; char?: string; pose?: string; scale?: number }
/** one painted master jelly (picture + the brighter copy for the breathing light) */
export interface DesignDef extends BodyDef { id: string; src: string; lit: string }
export interface BodyArt {
  designs: DesignDef[];
  samples: RiderDef[];
}
export interface DesignArt { def: DesignDef; img: CanvasImageSource; lit: CanvasImageSource }

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`image ${src}`));
    im.src = src;
  });

let bodyP: Promise<BodyArt> | null = null;
/** the catalogue: the painted master jellies and the sample riders (defs.json); an older file with the one jelly still loads */
export function loadBody(): Promise<BodyArt> {
  if (!bodyP) {
    bodyP = fetch(`${JELLY_BASE}/defs.json`).then((r) => r.json()).then((defs): BodyArt => {
      const list = (defs.designs ?? (defs.jelly ? [defs.jelly] : [])) as DesignDef[];
      return { designs: list.map((j) => ({ id: j.id, src: j.src, lit: j.lit, w: j.w, h: j.h, bell: j.bell, seat: j.seat })), samples: defs.riders as RiderDef[] };
    });
    bodyP.catch(() => { bodyP = null; });
  }
  return bodyP;
}

const designCache = new Map<string, Promise<DesignArt>>();
/** a design's pictures, hue-turned by `hue` degrees (a member's own tint of the master; cached, made once) */
export function loadDesign(def: DesignDef, hue = 0): Promise<DesignArt> {
  const key = `${def.id}@${Math.round(hue)}`;
  let p = designCache.get(key);
  if (!p) {
    p = Promise.all([loadImage(`${JELLY_BASE}/${def.src}`), loadImage(`${JELLY_BASE}/${def.lit}`)]).then(([img, lit]) => ({
      def,
      img: grade(img, hue),
      lit: grade(lit, hue),
    }));
    p.catch(() => designCache.delete(key));
    designCache.set(key, p);
  }
  return p;
}

/** the hue-rotate matrix of CSS filters, applied once to the pixels (ctx.filter is missing on Safari) */
export function hueMatrix(deg: number): number[] {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
}
/** the master's colours, turned by `deg` and made a little richer once (the painted pastels read paler on the night sea) */
const SATURATE = 1.32;
function grade(im: HTMLImageElement, deg: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data, m = hueMatrix(deg);
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], gg = p[i + 1], b = p[i + 2];
    const r2 = m[0] * r + m[1] * gg + m[2] * b, g2 = m[3] * r + m[4] * gg + m[5] * b, b2 = m[6] * r + m[7] * gg + m[8] * b;
    const l = 0.299 * r2 + 0.587 * g2 + 0.114 * b2;
    p[i] = l + (r2 - l) * SATURATE;
    p[i + 1] = l + (g2 - l) * SATURATE;
    p[i + 2] = l + (b2 - l) * SATURATE;
  }
  g.putImageData(d, 0, 0);
  return c;
}

const riderCache = new Map<string, Promise<RiderArt>>();

/** a rider picture (any url) measured: trimmed to its alpha box, the hips found like scripts/jelly/build2.py does */
export function loadRider(src: string, known?: RiderDef): Promise<RiderArt> {
  let p = riderCache.get(src);
  if (!p) {
    p = loadImage(src).then((im) => {
      if (known) return { img: im, w: known.w, h: known.h, seatX: known.seatX, seatY: known.seatY, bodyW: known.bodyW, pose: known.pose, scale: known.scale };
      return measureRider(im);
    });
    p.catch(() => riderCache.delete(src));
    riderCache.set(src, p);
  }
  return p;
}

export function measureRider(im: HTMLImageElement): RiderArt {
  const H = 420;
  const k = H / im.naturalHeight;
  const c0 = document.createElement('canvas');
  c0.width = Math.max(1, Math.round(im.naturalWidth * k));
  c0.height = H;
  const g0 = c0.getContext('2d', { willReadFrequently: true })!;
  g0.drawImage(im, 0, 0, c0.width, H);
  const px = g0.getImageData(0, 0, c0.width, H).data;
  let x0 = c0.width, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < c0.width; x++) if (px[(y * c0.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return { img: c0, w: c0.width, h: H, seatX: c0.width / 2, seatY: H * 0.66, bodyW: c0.width };
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(c0, x0, y0, w, h, 0, 0, w, h);
  const widths: number[] = [];
  for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) if (px[((y + y0) * c0.width + x + x0) * 4 + 3] > 40) n++; widths.push(n); }
  const sm = widths.map((_, i) => { let s = 0, n = 0; for (let j = i - 4; j <= i + 4; j++) if (j >= 0 && j < h) { s += widths[j]; n++; } return s / n; });
  let seatY = Math.floor(h * 0.5);
  for (let y = Math.floor(h * 0.5); y < Math.floor(h * 0.78); y++) if (sm[y] > sm[seatY]) seatY = y;
  let lo = w, hi = 0;
  for (let x = 0; x < w; x++) if (px[((seatY + y0) * c0.width + x + x0) * 4 + 3] > 40) { if (x < lo) lo = x; if (x > hi) hi = x; }
  return { img: c, w, h, seatX: (lo + hi) / 2, seatY, bodyW: Math.max(1, hi - lo) };
}
