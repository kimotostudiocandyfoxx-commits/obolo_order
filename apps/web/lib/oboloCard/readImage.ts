import { oboloCardTokenOf } from '@obolo/shared';
import jsQR from 'jsqr';

/** RGBA pixels (an ImageData, or the same shape) */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** a smaller copy (nearest pixel): jsQR finds the code faster, and a huge photo's code is still many pixels a module */
export function shrink(img: Pixels, maxSide: number): Pixels {
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  if (k >= 1) return img;
  const width = Math.max(1, Math.round(img.width * k));
  const height = Math.max(1, Math.round(img.height * k));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(img.height - 1, Math.floor(y / k));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(img.width - 1, Math.floor(x / k));
      const s = (sy * img.width + sx) * 4;
      const d = (y * width + x) * 4;
      data[d] = img.data[s];
      data[d + 1] = img.data[s + 1];
      data[d + 2] = img.data[s + 2];
      data[d + 3] = img.data[s + 3];
    }
  }
  return { width, height, data };
}

/**
 * M-R366 (D04-S007): someone's オボロカード read from a picture of it that was sent (a saved card PNG, a screenshot, a
 * photo) — the round code is a standard QR code of the card's link (lib/oboloCard/code.ts), so jsQR reads it wherever it
 * is in the picture. Tried at a few sizes (and dark-on-light as well as light-on-dark). The card's token, or null.
 */
export function cardTokenFromPixels(img: Pixels): string | null {
  const sizes = [img.width > 1600 || img.height > 1600 ? 1600 : 0, 1024, 640].filter((s, k, a) => s && a.indexOf(s) === k);
  const tries = [img, ...sizes.map((s) => shrink(img, s))].filter((x, k, a) => a.findIndex((y) => y.width === x.width) === k);
  for (const t of tries) {
    const got = jsQR(t.data, t.width, t.height, { inversionAttempts: 'attemptBoth' });
    const token = oboloCardTokenOf(got?.data);
    if (token) return token;
  }
  return null;
}

/** a picture file → its pixels (in the browser) */
export async function pixelsOfFile(file: Blob): Promise<Pixels | null> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k);
    cv.height = Math.round(bmp.height * k);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    // a white ground under a picture with see-through parts
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    return ctx.getImageData(0, 0, cv.width, cv.height);
  } catch {
    return null;
  }
}

/** a picture file of a card → its token, or null (not a picture, or no オボロカード in it) */
export async function cardTokenFromFile(file: Blob): Promise<string | null> {
  const px = await pixelsOfFile(file);
  return px ? cardTokenFromPixels(px) : null;
}
