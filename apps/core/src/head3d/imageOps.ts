import type { Head3dImageOps, RgbaImage } from './types';

/** the sharp calls the head job needs (typed loosely: sharp is a core dependency, but its types are not imported here so tests can fake it) */
/* eslint-disable @typescript-eslint/no-explicit-any */
/** share of the figure height kept for the head reference: 0.68 so long hair and braids are inside it (0.42 cut them) */
const HEAD_CROP_H = 0.68;
export type SharpLike = (input?: any, opts?: any) => any;

/** image operations of the REAL modeller (everything is local and free) */
export interface ModelOps extends Head3dImageOps {
  /** the head and upper shoulders of the figure, enlarged and flattened on white (1024 square JPEG): the detail reference for the head-only pictures */
  headCrop(figure: Buffer): Promise<Buffer>;
  /** any picture flattened on white into a 1024 square JPEG */
  flatSquare(img: Buffer): Promise<Buffer>;
  toJpeg(img: Buffer): Promise<Buffer>;
  /** longest side 640, JPEG, for the critic */
  small(img: Buffer): Promise<Buffer>;
  /** free gate on a cut-out head: one piece, a head-like box, no shoulders */
  alphaGate(png: Buffer): Promise<{ ok: boolean; why: string }>;
  /** the four clean 1024 views for Tripo (right = mirror of left), the same height and the same base line */
  cleanViews(v: { front: Buffer; left: Buffer; back: Buffer }): Promise<{ front: Buffer; left: Buffer; back: Buffer; right: Buffer }>;
  /** a cut-out as webp with alpha (the stored front view) */
  webp(png: Buffer): Promise<Buffer>;
}

export function sharpOps(sharp: SharpLike): ModelOps {
  const flat = async (buf: Buffer, w = 1024, h = 1024) => {
    const fit = await sharp(buf).flatten({ background: '#ffffff' }).resize(Math.round(w * 0.86), Math.round(h * 0.86), { fit: 'inside' }).png().toBuffer();
    return sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer();
  };
  return {
    async rgba(img, maxSide = 1024): Promise<RgbaImage> {
      const { data, info } = await sharp(img).ensureAlpha().resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
      return { data: new Uint8Array(data), width: info.width, height: info.height };
    },
    async card(front) {
      const tr = await sharp(front).ensureAlpha().trim({ threshold: 10 }).resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 85, alphaQuality: 95 }).toBuffer();
      return tr;
    },
    async headCrop(figure) {
      const m = await sharp(figure).ensureAlpha().trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
      const top = await sharp(m.data).extract({ left: 0, top: 0, width: m.info.width, height: Math.round(m.info.height * HEAD_CROP_H) }).toBuffer();
      return flat(top);
    },
    flatSquare: (b) => flat(b),
    toJpeg: (b) => sharp(b).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer(),
    small: (b) => sharp(b).flatten({ background: '#ffffff' }).resize({ width: 640, height: 640, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer(),
    webp: (b) => sharp(b).webp({ quality: 90, alphaQuality: 95 }).toBuffer(),
    async alphaGate(png) {
      const { data, info } = await sharp(png).ensureAlpha().resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
      const W = info.width, H = info.height, A = new Uint8Array(W * H);
      let n = 0;
      for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] > 128) { A[i] = 1; n++; }
      if (n < 2000) return { ok: false, why: 'nothing left after the cut' };
      const seen = new Uint8Array(W * H);
      let best = 0;
      for (let s = 0; s < W * H; s++) {
        if (!A[s] || seen[s]) continue;
        let c = 0;
        const st = [s];
        seen[s] = 1;
        while (st.length) {
          const p = st.pop()!;
          c++;
          const x = p % W, y = (p / W) | 0;
          for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && A[q] && !seen[q]) { seen[q] = 1; st.push(q); }
        }
        best = Math.max(best, c);
      }
      let y0 = H, y1 = 0, x0 = W, x1 = 0, maxW = 0;
      const rowW = new Array<number>(H).fill(0);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (A[y * W + x]) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); rowW[y]++; }
      for (const w of rowW) maxW = Math.max(maxW, w);
      const aspect = (y1 - y0 + 1) / (x1 - x0 + 1);
      const bottom = rowW[Math.max(y0, y1 - Math.round((y1 - y0) * 0.04))] / maxW;
      const fails: string[] = [];
      if (best / n < 0.97) fails.push(`pieces (largest ${((best / n) * 100).toFixed(1)} %)`);
      if (aspect < 0.6 || aspect > 1.9) fails.push(`aspect ${aspect.toFixed(2)}`);
      if (bottom > 0.8) fails.push(`wide bottom ${bottom.toFixed(2)} (shoulders / clothes?)`);
      return { ok: !fails.length, why: fails.join('; ') };
    },
    async cleanViews(v) {
      const size = 1024, base = Math.round(size * 0.93);
      let shrink = 1;
      for (const s of [v.front, v.left, v.back]) {
        const m = await sharp(s).ensureAlpha().trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
        shrink = Math.min(shrink, (size * 0.94) / ((m.info.width * size * 0.86) / m.info.height));
      }
      const one = async (s: Buffer, flop = false) => {
        let img = sharp(s).ensureAlpha();
        if (flop) img = img.flop();
        const tr = await img.trim({ threshold: 10 }).png().toBuffer({ resolveWithObject: true });
        const k = ((size * 0.86) / tr.info.height) * shrink;
        const w = Math.max(1, Math.round(tr.info.width * k)), h = Math.max(1, Math.round(tr.info.height * k));
        const fit = await sharp(tr.data).resize(w, h).png().toBuffer();
        return sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } }).composite([{ input: fit, left: Math.round((size - w) / 2), top: base - h }]).jpeg({ quality: 94 }).toBuffer() as Promise<Buffer>;
      };
      return { front: await one(v.front), left: await one(v.left), back: await one(v.back), right: await one(v.left, true) };
    },
  };
}
