import type { MemberColorId } from '@/lib/planet/memberColor';
import { coatTopRow, maskUrlFor, recolourKey, recolourPixels, type RobeMasks, type RobeStyle } from './robeRecolour';

/**
 * DOM side of the robe recolour (imported LAZILY, only when the preview flag is on): loads an art picture and its mask tile, recolours once on a canvas (on idle) and caches
 * the result per art url + colour + style (LRU, 24 pictures; a flat figure is ~1.5 MB raw, a sticker sheet ~9 MB, so the cap keeps this under ~60 MB in the worst case,
 * in practice a few MB). Returns canvases (drawImage sources) and object URLs for <img>.
 */
const CAP = 24;
const canvases = new Map<string, Promise<HTMLCanvasElement | null>>();
const urls = new Map<string, Promise<string | null>>();
const touch = <T,>(m: Map<string, T>, k: string) => { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; };
const trim = <T,>(m: Map<string, T>) => { while (m.size > CAP) { const k = m.keys().next().value as string; m.delete(k); } };
const loadImg = (url: string) => new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
const idle = () => new Promise<void>((res) => { const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }; if (w.requestIdleCallback) w.requestIdleCallback(() => res(), { timeout: 400 }); else setTimeout(res, 30); });
const ctxOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d', { willReadFrequently: true })! }; };

/** the mask arrays of one cell: `mimg` is the mask tile; the left half (RGB = coat, trim, gem) at (lx, ly), the right half (R = tassels + cords) at (rx, ly); each `sw x sh` big, resampled (smoothly) to `w x h` */
function readCell(mimg: HTMLImageElement, lx: number, rx: number, ly: number, sw: number, sh: number, w: number, h: number): RobeMasks {
  const a = ctxOf(w, h), b = ctxOf(w, h);
  a.g.drawImage(mimg, lx, ly, sw, sh, 0, 0, w, h); b.g.drawImage(mimg, rx, ly, sw, sh, 0, 0, w, h);
  const da = a.g.getImageData(0, 0, w, h).data, db = b.g.getImageData(0, 0, w, h).data, n = w * h;
  const coat = new Uint8Array(n), trimM = new Uint8Array(n), gem = new Uint8Array(n), tas = new Uint8Array(n);
  for (let i = 0; i < n; i++) { coat[i] = da[i * 4]; trimM[i] = da[i * 4 + 1]; gem[i] = da[i * 4 + 2]; tas[i] = db[i * 4]; }
  return { w, h, coat, trim: trimM, gem, tas };
}

async function build(srcUrl: string, color: MemberColorId, style: RobeStyle): Promise<HTMLCanvasElement | null> {
  const mk = maskUrlFor(srcUrl); if (!mk) return null;
  const [art, mimg] = await Promise.all([loadImg(srcUrl), loadImg(mk.url)]);
  if (!art || !mimg) return null;
  await idle();
  const W = art.naturalWidth, H = art.naturalHeight; const { c, g } = ctxOf(W, H); g.drawImage(art, 0, 0);
  const hw = mimg.naturalWidth / 2, mh = mimg.naturalHeight;
  if (mk.kind === 'sheet') {
    const cw = W / 6, ch = H / 4, sw = hw / 6, sh = mh / 4; // 6x4 cells; the tile holds the same grid at its own (half) resolution
    for (let k = 0; k < 24; k++) {
      const x = (k % 6) * cw, y = Math.floor(k / 6) * ch;
      const m = readCell(mimg, (k % 6) * sw, hw + (k % 6) * sw, Math.floor(k / 6) * sh, sw, sh, cw, ch); const px = g.getImageData(x, y, cw, ch);
      recolourPixels(px.data, m, color, style, ch / 768); g.putImageData(px, x, y);
      if (k % 8 === 7) await idle();
    }
  } else {
    const m = readCell(mimg, 0, hw, 0, hw, mh, W, H); const px = g.getImageData(0, 0, W, H);
    recolourPixels(px.data, m, color, style, H / 768, coatTopRow(m)); g.putImageData(px, 0, 0);
  }
  return c;
}

/** the recoloured picture as a canvas, or null when the art has no masks / fails to load (the caller keeps the original) */
export function recolouredCanvas(srcUrl: string, color: MemberColorId, style: RobeStyle): Promise<HTMLCanvasElement | null> {
  const key = recolourKey(srcUrl, color, style);
  const hit = touch(canvases, key); if (hit) return hit;
  const p = build(srcUrl, color, style).catch(() => null); canvases.set(key, p); trim(canvases); return p;
}
/** the recoloured picture as an object URL for an <img src> (null = keep the original) */
export function recolouredUrl(srcUrl: string, color: MemberColorId, style: RobeStyle): Promise<string | null> {
  const key = recolourKey(srcUrl, color, style);
  const hit = touch(urls, key); if (hit) return hit;
  const p = recolouredCanvas(srcUrl, color, style).then((c) => (c ? new Promise<string | null>((res) => c.toBlob((b) => res(b ? URL.createObjectURL(b) : null), 'image/webp', 0.92)) : null));
  urls.set(key, p); trim(urls); return p;
}
