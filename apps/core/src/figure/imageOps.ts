import { FigureError, type FigureFiles, type ImageOps } from './types';

/** the subset of `sharp` used here (the module is loaded by the caller, so core itself does not import it) */
type Sharp = (input?: Buffer | { create: { width: number; height: number; channels: 3 | 4; background: unknown } }) => any; // eslint-disable-line @typescript-eslint/no-explicit-any

const WHITE = '#ffffff';
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** ImageOps on top of `sharp`. `sharp` is NOT a dependency of core yet (owner decision); the caller passes the loaded module. */
export function sharpImageOps(sharp: Sharp): ImageOps {
  const square = async (img: Buffer, inner: number): Promise<Buffer> => {
    const fit = await sharp(img).rotate().flatten({ background: WHITE }).resize(inner, inner, { fit: 'inside' }).png().toBuffer();
    return sharp({ create: { width: 1024, height: 1024, channels: 3, background: WHITE } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer();
  };
  return {
    async photoForModel(photo) {
      try {
        // rotate() applies the EXIF orientation; the output carries no metadata (sharp drops it unless withMetadata is called)
        return await square(photo, 1024);
      } catch {
        throw new FigureError('bad_photo', 'The file is not a usable picture', false);
      }
    },
    flatSquare: (img) => square(img, 880),
    toJpeg: (img) => sharp(img).flatten({ background: WHITE }).jpeg({ quality: 92 }).toBuffer(),
    small: (img) => sharp(img).flatten({ background: WHITE }).resize({ width: 512, height: 512, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer(),
    async alphaGate(png) {
      const { data, info } = await sharp(png).ensureAlpha().resize(256, 256, { fit: 'contain', background: CLEAR }).raw().toBuffer({ resolveWithObject: true });
      const W: number = info.width;
      const H: number = info.height;
      let x0 = W, x1 = -1, y0 = H, y1 = -1, n = 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (data[(y * W + x) * 4 + 3] > 128) {
            n++;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (n < 3000) return { ok: false, why: 'nothing left after the cut' };
      if (y1 - y0 < 1.25 * (x1 - x0)) return { ok: false, why: `not a standing figure (${x1 - x0}x${y1 - y0})` };
      if (y0 <= 1 || y1 >= H - 2) return { ok: false, why: 'cut at the edge' };
      // one main piece: the biggest connected blob must hold nearly all the figure's pixels (a second figure / stray chunk fails)
      const seen = new Uint8Array(W * H);
      const stack: number[] = [];
      let biggest = 0;
      for (let s = 0; s < W * H; s++) {
        if (seen[s] || data[s * 4 + 3] <= 128) continue;
        let size = 0;
        stack.push(s);
        seen[s] = 1;
        while (stack.length) {
          const p = stack.pop() as number;
          size++;
          const px = p % W, py = (p / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const qx = px + dx, qy = py + dy;
            if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
            const q = qy * W + qx;
            if (!seen[q] && data[q * 4 + 3] > 128) { seen[q] = 1; stack.push(q); }
          }
        }
        if (size > biggest) biggest = size;
      }
      if (biggest < 0.93 * n) return { ok: false, why: `more than one piece (${Math.round((100 * biggest) / n)}% in the biggest)` };
      return { ok: true, why: 'gate ok' };
    },
    async finish(png): Promise<FigureFiles> {
      const trimmed = await sharp(png).ensureAlpha().trim({ threshold: 1 }).png().toBuffer();
      const fig = await sharp(trimmed).resize(472, 736, { fit: 'inside' }).png().toBuffer();
      const meta = await sharp(fig).metadata();
      const left = Math.round((512 - meta.width) / 2);
      const top = 768 - 16 - meta.height;
      const canvas = sharp({ create: { width: 512, height: 768, channels: 4, background: CLEAR } }).composite([{ input: fig, left, top }]);
      const full: Buffer = await canvas.webp({ quality: 88, alphaQuality: 90 }).toBuffer();
      const thumb: Buffer = await sharp(full).resize(256, 384).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
      return { full, thumb };
    },
  };
}
