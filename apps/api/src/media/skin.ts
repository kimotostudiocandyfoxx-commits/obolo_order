import { Logger } from '@nestjs/common';
import { createWriteStream } from 'node:fs';
import { access, mkdir, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type * as Ort from 'onnxruntime-node';
import sharp from 'sharp';
import { gaussian, label } from './matte';

/**
 * Client 2026-12-01 (「命令文A + ローカル補正」): the free local skin filter of the flash tuning
 * (scripts/look-lab/flash-sheets.py skin_filter), ported to the API — same steps, same numbers:
 *  1. the face: YuNet (OpenCV Zoo face_detection_yunet_2023mar, MIT, 230 KB ONNX) on onnxruntime-node — the box and its
 *     five landmarks (eyes, nose, mouth corners);
 *  2. the skin: the colour of the cheeks and the forehead (sampled beside the landmarks) in Lab, every pixel within a
 *     Mahalanobis distance of it, kept around the head and in small pieces elsewhere (hands, ears);
 *  3. protected: the eyes and brows, the mouth, the outlines (edges of the lightness) and dark pixels;
 *  4. smoothed: a guided filter per channel guided by the lightness (pores and grain out, shading shapes kept), a soft
 *     cel banding of the lightness mixed in by `bands`.
 * Only the skin changes. No face found (a mask, a back view, a mascot): the picture as it is. About 0.2–0.6 s for a
 * 768 px cut-out on one CPU. Behind the flag LOOK_SKIN_FILTER (config.ts); its model is fetched once per instance.
 */
const DEFAULT_URL = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx';
const DET = 640; // the detector's input (a multiple of 32), the picture letterboxed into it
const log = new Logger('SkinFilter');

export interface Face {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  /** right eye, left eye, nose, right mouth corner, left mouth corner (picture px) */
  lm: [number, number][];
}

export class SkinFilter {
  private session: Promise<Ort.InferenceSession> | null = null;
  constructor(private readonly url: string = DEFAULT_URL) {}

  private load() {
    this.session ??= (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as typeof Ort;
      const dir = join(tmpdir(), 'obolo-models');
      await mkdir(dir, { recursive: true });
      const file = this.url.startsWith('/') ? this.url : join(dir, `yunet-${Buffer.from(this.url).toString('base64url').slice(-24)}.onnx`);
      const have = await access(file).then(
        () => true,
        () => false,
      );
      if (!have) {
        const res = await fetch(this.url, { signal: AbortSignal.timeout(60_000) });
        if (!res.ok || !res.body) throw new Error(`face model download ${res.status}`);
        const part = `${file}.part`;
        await pipeline(Readable.fromWeb(res.body as never), createWriteStream(part));
        await rename(part, file);
      }
      return ort.InferenceSession.create(file, { graphOptimizationLevel: 'all' });
    })();
    this.session.catch(() => (this.session = null));
    return this.session;
  }

  /** the most confident face of an RGBA picture (on mid grey where it is transparent), or null */
  async face(px: Uint8Array, W: number, H: number): Promise<Face | null> {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ort = require('onnxruntime-node') as typeof Ort;
    const session = await this.load();
    const s = DET / Math.max(W, H);
    const w = Math.round(W * s);
    const h = Math.round(H * s);
    const flat = await sharp(Buffer.from(px.buffer, px.byteOffset, px.length), { raw: { width: W, height: H, channels: 4 } })
      .flatten({ background: { r: 128, g: 128, b: 128 } })
      .resize(w, h)
      .raw()
      .toBuffer();
    const n = DET * DET;
    const input = new Float32Array(3 * n);
    // BGR, 0..255, the rest of the square grey
    input.fill(128);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        const o = y * DET + x;
        input[o] = flat[i + 2];
        input[n + o] = flat[i + 1];
        input[2 * n + o] = flat[i];
      }
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, DET, DET]) });
    let best: Face | null = null;
    for (const st of [8, 16, 32]) {
      const cls = out[`cls_${st}`].data as Float32Array;
      const obj = out[`obj_${st}`].data as Float32Array;
      const box = out[`bbox_${st}`].data as Float32Array;
      const kps = out[`kps_${st}`].data as Float32Array;
      const cols = DET / st;
      for (let k = 0; k < cls.length; k++) {
        const score = Math.sqrt(Math.min(1, Math.max(0, cls[k])) * Math.min(1, Math.max(0, obj[k])));
        if (score < 0.6 || (best && score <= best.score)) continue;
        const r = Math.floor(k / cols);
        const c = k % cols;
        const cx = (c + box[k * 4]) * st;
        const cy = (r + box[k * 4 + 1]) * st;
        const bw = Math.exp(box[k * 4 + 2]) * st;
        const bh = Math.exp(box[k * 4 + 3]) * st;
        const lm: [number, number][] = [];
        for (let j = 0; j < 5; j++) lm.push([((kps[k * 10 + 2 * j] + c) * st) / s, ((kps[k * 10 + 2 * j + 1] + r) * st) / s]);
        best = { x: (cx - bw / 2) / s, y: (cy - bh / 2) / s, w: bw / s, h: bh / s, score, lm };
      }
    }
    return best;
  }

  /** the filter on a cut-out PNG: the PNG with only its skin smoothed (the same PNG when no face is found or it fails) */
  async apply(png: Buffer, strength = 1, bands = 0.5): Promise<{ png: Buffer; face: boolean; skin: number; ms: number }> {
    const t0 = Date.now();
    try {
      const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const px = new Uint8Array(data.buffer, data.byteOffset, data.length).slice();
      const f = await this.face(px, info.width, info.height);
      if (!f) return { png, face: false, skin: 0, ms: Date.now() - t0 };
      const skin = smoothSkin(px, info.width, info.height, f, strength, bands);
      if (!skin) return { png, face: true, skin: 0, ms: Date.now() - t0 };
      const out = await sharp(Buffer.from(px.buffer, px.byteOffset, px.length), { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
      return { png: out, face: true, skin, ms: Date.now() - t0 };
    } catch (e) {
      log.warn(`skin filter skipped: ${String(e).slice(0, 160)}`);
      return { png, face: false, skin: 0, ms: Date.now() - t0 };
    }
  }
}

// --- the colour space of OpenCV's 8-bit Lab (L 0..255, a / b + 128) ---------------------------------------------------

const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
const fLab = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fInv = (t: number) => (t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787);
const enc = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function toLab8(r: number, g: number, b: number, out: Float32Array, o: number) {
  const R = LIN[r];
  const G = LIN[g];
  const B = LIN[b];
  const X = (0.412453 * R + 0.35758 * G + 0.180423 * B) / 0.950456;
  const Y = 0.212671 * R + 0.71516 * G + 0.072169 * B;
  const Z = (0.019334 * R + 0.119193 * G + 0.950227 * B) / 1.088754;
  const fy = fLab(Y);
  out[o] = (Y > 0.008856 ? 116 * fy - 16 : 903.3 * Y) * (255 / 100);
  out[o + 1] = 500 * (fLab(X) - fy) + 128;
  out[o + 2] = 200 * (fy - fLab(Z)) + 128;
}
export function fromLab8(L: number, a: number, b: number): [number, number, number] {
  const fy = (L * (100 / 255) + 16) / 116;
  const fx = fy + (a - 128) / 500;
  const fz = fy - (b - 128) / 200;
  const X = fInv(fx) * 0.950456;
  const Y = fInv(fy);
  const Z = fInv(fz) * 1.088754;
  const R = 3.240479 * X - 1.53715 * Y - 0.498535 * Z;
  const G = -0.969256 * X + 1.875991 * Y + 0.041556 * Z;
  const B = 0.055648 * X - 0.204043 * Y + 1.057311 * Z;
  const cl = (v: number) => Math.min(255, Math.max(0, Math.round(enc(Math.min(1, Math.max(0, v))))));
  return [cl(R), cl(G), cl(B)];
}

/** a box filter (radius r, edges repeated) through a summed-area table */
function box(v: Float32Array, W: number, H: number, r: number): Float32Array {
  const S = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += v[y * W + x];
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
    }
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(W, x + r + 1);
      const sum = S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0];
      out[y * W + x] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}
/** He's guided filter: `p` smoothed along the edges of `I` */
function guided(I: Float32Array, p: Float32Array, W: number, H: number, r: number, eps: number): Float32Array {
  const N = W * H;
  const mI = box(I, W, H, r);
  const mp = box(p, W, H, r);
  const Ip = new Float32Array(N);
  const II = new Float32Array(N);
  for (let i = 0; i < N; i++) (Ip[i] = I[i] * p[i]), (II[i] = I[i] * I[i]);
  const mIp = box(Ip, W, H, r);
  const mII = box(II, W, H, r);
  const a = new Float32Array(N);
  const b = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps);
    b[i] = mp[i] - a[i] * mI[i];
  }
  const ma = box(a, W, H, r);
  const mb = box(b, W, H, r);
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) out[i] = ma[i] * I[i] + mb[i];
  return out;
}

const inEllipse = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

/**
 * flash-sheets.py skin_filter on raw RGBA pixels (changed in place) with the face found: returns the share of the figure
 * that is skin and was smoothed (0: nothing done)
 */
export function smoothSkin(px: Uint8Array, W: number, H: number, f: Face, strength = 1, bands = 0.5): number {
  const N = W * H;
  const lab = new Float32Array(N * 3);
  const alpha = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    toLab8(px[i * 4], px[i * 4 + 1], px[i * 4 + 2], lab, i * 3);
    alpha[i] = px[i * 4 + 3] / 255;
  }
  const [[rex, rey], [lex, ley], , [rmx, rmy], [lmx, lmy]] = f.lm;
  const ed = Math.hypot(lex - rex, ley - rey);
  if (ed < 6) return 0;
  // the skin sample: the cheeks (between the eyes and the mouth) and the forehead (above the brows)
  const spots: [number, number, number][] = [
    [rex, (rey + rmy) / 2 + ed * 0.05, Math.max(2, ed * 0.18)],
    [lex, (ley + lmy) / 2 + ed * 0.05, Math.max(2, ed * 0.18)],
    [(rex + lex) / 2, Math.min(rey, ley) - ed * 0.55, Math.max(2, ed * 0.15)],
  ];
  const samp: number[][] = [[], [], []];
  for (const [cx, cy, r] of spots)
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
        const i = y * W + x;
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && alpha[i] > 0.9) for (let c = 0; c < 3; c++) samp[c].push(lab[i * 3 + c]);
      }
  if (samp[0].length < 30) return 0;
  const med = samp.map((v) => [...v].sort((a, b) => a - b)[v.length >> 1]);
  // the sample's covariance (+ a floor: lightness varies more than hue across a painted face)
  const n = samp[0].length;
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const mean = samp.map((v) => v.reduce((a, b) => a + b, 0) / n);
  for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i * 3 + j] += ((samp[i][k] - mean[i]) * (samp[j][k] - mean[j])) / (n - 1);
  cov[0] += 60;
  cov[4] += 6;
  cov[8] += 6;
  const [a, b, c, d, e, g, h, i2, k2] = cov;
  const det = a * (e * k2 - g * i2) - b * (d * k2 - g * h) + c * (d * i2 - e * h);
  if (!(Math.abs(det) > 1e-9)) return 0;
  const inv = [(e * k2 - g * i2) / det, (c * i2 - b * k2) / det, (b * g - c * e) / det, (g * h - d * k2) / det, (a * k2 - c * h) / det, (c * d - a * g) / det, (d * i2 - e * h) / det, (b * h - a * i2) / det, (a * e - b * d) / det];
  const skin = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    if (alpha[p] <= 0.6) continue;
    const dl = lab[p * 3] - med[0];
    const da = lab[p * 3 + 1] - med[1];
    const db = lab[p * 3 + 2] - med[2];
    const md = dl * (inv[0] * dl + inv[1] * da + inv[2] * db) + da * (inv[3] * dl + inv[4] * da + inv[5] * db) + db * (inv[6] * dl + inv[7] * da + inv[8] * db);
    skin[p] = Math.min(1, Math.max(0, 1 - (Math.sqrt(Math.max(0, md)) - 2.2) / 1.6));
  }
  // only around the person's skin: the head (its box widened) and what is connected to it, or small pieces (hands, ears)
  const hcx = f.x + f.w / 2;
  const hcy = f.y + f.h / 2;
  const hrx = f.w * 0.85;
  const hry = f.h * 1.0;
  const sk = new Uint8Array(N);
  for (let p = 0; p < N; p++) sk[p] = skin[p] > 0.5 ? 1 : 0;
  const lb = label(sk, W, H);
  const keep = new Uint8Array(lb.sizes.length);
  for (let p = 0; p < N; p++) if (lb.lab[p] && inEllipse(p % W, (p / W) | 0, hcx, hcy, hrx, hry)) keep[lb.lab[p]] = 1;
  for (let q = 1; q < lb.sizes.length; q++) if (lb.sizes[q] < f.w * f.h * 0.6) keep[q] = 1;
  const m = new Float32Array(N);
  const L = new Float32Array(N);
  for (let p = 0; p < N; p++) L[p] = lab[p * 3];
  const Lg = gaussian(L, W, H, 1.0);
  // the outlines: a strong lightness gradient (the Canny 40 / 90 of the lab, as a Sobel magnitude), widened
  const edge = new Uint8Array(N);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const q = y * W + x;
      const gx = Lg[q - W + 1] + 2 * Lg[q + 1] + Lg[q + W + 1] - Lg[q - W - 1] - 2 * Lg[q - 1] - Lg[q + W - 1];
      const gy = Lg[q + W - 1] + 2 * Lg[q + W] + Lg[q + W + 1] - Lg[q - W - 1] - 2 * Lg[q - W] - Lg[q - W + 1];
      if (Math.hypot(gx, gy) >= 90) edge[q] = 1;
    }
  const grow = Math.max(1, Math.floor(ed / 90));
  let prot = edge;
  for (let k = 0; k < grow; k++) {
    const nx = prot.slice();
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const q = y * W + x;
        if (!prot[q] && (prot[q - 1] || prot[q + 1] || prot[q - W] || prot[q + W] || prot[q - W - 1] || prot[q - W + 1] || prot[q + W - 1] || prot[q + W + 1])) nx[q] = 1;
      }
    prot = nx;
  }
  const mcx = (rmx + lmx) / 2;
  const mcy = (rmy + lmy) / 2;
  for (let p = 0; p < N; p++) {
    const x = p % W;
    const y = (p / W) | 0;
    const region = (lb.lab[p] && keep[lb.lab[p]]) || inEllipse(x, y, hcx, hcy, hrx, hry);
    if (!region || !skin[p]) continue;
    const eye = inEllipse(x, y, rex, rey - ed * 0.12, ed * 0.36, ed * 0.34) || inEllipse(x, y, lex, ley - ed * 0.12, ed * 0.36, ed * 0.34);
    const mouth = inEllipse(x, y, mcx, mcy, ed * 0.42, ed * 0.14);
    if (eye || mouth || prot[p] || L[p] < 70) continue;
    m[p] = skin[p];
  }
  const mb = gaussian(m, W, H, Math.max(1, ed / 60));
  let got = 0;
  let body = 0;
  for (let p = 0; p < N; p++) {
    mb[p] *= strength;
    if (mb[p] > 0.3) got++;
    if (alpha[p] > 0.5) body++;
  }
  if (!got) return 0;
  // smoothing: a guided filter per channel guided by the lightness, then the lightness by itself
  const r = Math.max(4, Math.floor(ed / 9));
  const I = new Float32Array(N);
  for (let p = 0; p < N; p++) I[p] = L[p] / 255;
  const sm = [0, 1, 2].map((ch) => {
    const v = new Float32Array(N);
    for (let p = 0; p < N; p++) v[p] = lab[p * 3 + ch] / 255;
    return guided(I, v, W, H, r, 6e-3);
  });
  const Ls = guided(sm[0], sm[0], W, H, Math.max(2, r >> 1), 1.2e-2);
  for (let p = 0; p < N; p++) (Ls[p] *= 255), (sm[1][p] *= 255), (sm[2][p] *= 255);
  // a soft cel banding of the lightness (toward 4 tones), mixed in by `bands`
  const inSkin: number[] = [];
  for (let p = 0; p < N; p++) if (mb[p] > 0.5) inSkin.push(Ls[p]);
  inSkin.sort((x, y) => x - y);
  const [lo, hi] = inSkin.length > 50 ? [inSkin[Math.floor(inSkin.length * 0.03)], inSkin[Math.floor(inSkin.length * 0.97)]] : [60, 230];
  const th3 = Math.tanh(3);
  for (let p = 0; p < N; p++) {
    const w = mb[p];
    if (w <= 0.002) continue;
    const t = Math.min(1, Math.max(0, (Ls[p] - lo) / Math.max(1, hi - lo))) * 3;
    const fl = Math.floor(t);
    const stair = (fl + 0.5 * (1 + Math.tanh((t - fl - 0.5) * 6) / th3)) / 3;
    const Lc = Ls[p] * (1 - bands) + (lo + stair * (hi - lo)) * bands;
    const rgb = fromLab8(lab[p * 3] * (1 - w) + Lc * w, lab[p * 3 + 1] * (1 - w) + sm[1][p] * w, lab[p * 3 + 2] * (1 - w) + sm[2][p] * w);
    px[p * 4] = rgb[0];
    px[p * 4 + 1] = rgb[1];
    px[p * 4 + 2] = rgb[2];
  }
  return got / Math.max(1, body);
}
