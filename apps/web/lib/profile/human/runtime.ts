import { createHumanComposer, type Assets, type Crop, type HumanComposer, type Img } from './compose';
import type { HumanCatalog } from './catalog';
import type { HumanRender } from './spec';

/**
 * The browser runtime of the human compositor: decode images (fetch + createImageBitmap + a canvas), build the composer once, and turn a render into a webp blob. It runs in a worker when
 * OffscreenCanvas exists (worker.ts) and on the page otherwise (client.ts), with the very same code.
 */
type Canvas2D = OffscreenCanvas | HTMLCanvasElement;
const makeCanvas = (w: number, h: number): Canvas2D => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};
const ctxOf = (c: Canvas2D, willRead = false) => c.getContext('2d', willRead ? { willReadFrequently: true } : undefined) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export const domAssets: Assets = {
  async image(path: string): Promise<Img> {
    const r = await fetch(path); if (!r.ok) throw new Error(`asset ${path} ${r.status}`);
    const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = makeCanvas(bmp.width, bmp.height); const g = ctxOf(c, true); g.drawImage(bmp, 0, 0); bmp.close?.();
    const d = g.getImageData(0, 0, c.width, c.height);
    return { w: c.width, h: c.height, rgba: d.data };
  },
};
export const CATALOG_URL = '/profile-human/catalog.json';
let composerP: Promise<HumanComposer> | null = null;
export function composer(): Promise<HumanComposer> {
  composerP ??= fetch(CATALOG_URL).then((r) => { if (!r.ok) throw new Error('catalog'); return r.json() as Promise<HumanCatalog>; }).then((cat) => createHumanComposer(domAssets, cat));
  composerP.catch(() => { composerP = null; });
  return composerP;
}
const toBlob = async (c: Canvas2D, type: string, q: number): Promise<Blob> => {
  if ('convertToBlob' in c) return c.convertToBlob({ type, quality: q });
  return new Promise<Blob>((ok, no) => (c as HTMLCanvasElement).toBlob((b) => (b ? ok(b) : no(new Error('toBlob'))), type, q));
};
/** compose a render (all of it, or a crop window) and return it as a webp blob scaled to `out` */
export async function renderBlob(r: HumanRender, o: { crop?: Crop; out: { w: number; h: number } }): Promise<Blob> {
  const c = await composer();
  const res = await c.compose(r, { crop: o.crop });
  const full = makeCanvas(res.w, res.h); ctxOf(full).putImageData(new ImageData(res.rgba as Uint8ClampedArray<ArrayBuffer>, res.w, res.h), 0, 0);
  const out = makeCanvas(o.out.w, o.out.h); const g = ctxOf(out); g.imageSmoothingQuality = 'high'; g.drawImage(full as CanvasImageSource, 0, 0, o.out.w, o.out.h);
  return toBlob(out, 'image/webp', 0.92);
}
