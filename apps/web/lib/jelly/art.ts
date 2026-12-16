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
}
export interface RiderDef { id: string; src: string; w: number; h: number; seatX: number; seatY: number; bodyW: number }
export interface BodyArt {
  def: BodyDef;
  img: HTMLImageElement;
  lit: HTMLImageElement;
  samples: RiderDef[];
}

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
export function loadBody(): Promise<BodyArt> {
  if (!bodyP) {
    bodyP = (async () => {
      const defs = await fetch(`${JELLY_BASE}/defs.json`).then((r) => r.json());
      const [img, lit] = await Promise.all([loadImage(`${JELLY_BASE}/${defs.jelly.src}`), loadImage(`${JELLY_BASE}/${defs.jelly.lit}`)]);
      const j = defs.jelly;
      return { def: { w: j.w, h: j.h, bell: j.bell, seat: j.seat }, img, lit, samples: defs.riders as RiderDef[] };
    })();
    bodyP.catch(() => { bodyP = null; });
  }
  return bodyP;
}

const riderCache = new Map<string, Promise<RiderArt>>();

/** a rider picture (any url) measured: trimmed to its alpha box, the hips found like scripts/jelly/build2.py does */
export function loadRider(src: string, known?: RiderDef): Promise<RiderArt> {
  let p = riderCache.get(src);
  if (!p) {
    p = loadImage(src).then((im) => {
      if (known) return { img: im, w: known.w, h: known.h, seatX: known.seatX, seatY: known.seatY, bodyW: known.bodyW };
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
