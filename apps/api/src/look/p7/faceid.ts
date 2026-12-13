import { Logger } from '@nestjs/common';
import { createWriteStream } from 'node:fs';
import { access, mkdir, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type * as Ort from 'onnxruntime-node';
import sharp from 'sharp';
import { type Face, SkinFilter } from '../../media/skin';

/**
 * Persona v7's eyes (client 2026-12-13): YuNet finds the face (the skin filter's detector), SFace (OpenCV Zoo
 * face_recognition_sface_2021dec, Apache-2.0, 37 MB ONNX, fetched once per instance) says how alike two faces are —
 * the QA gate's likeness (pipe.py `like`: the cosine of the two 128-d features, the pass line 0.48). The face is aligned
 * like OpenCV's alignCrop: a similarity transform of the 5 landmarks onto SFace's 112×112 template.
 */
const SFACE_URL = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx';
const TEMPLATE: [number, number][] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];
const log = new Logger('FaceId');

/** the similarity transform (scale + rotation + shift) taking `src` points onto `dst` (least squares) */
export function similarity(src: [number, number][], dst: [number, number][]): { c: number; s: number; tx: number; ty: number } {
  const n = src.length;
  const mp = src.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  const mq = dst.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  let a = 0;
  let b = 0;
  let norm = 0;
  for (let i = 0; i < n; i++) {
    const px = src[i][0] - mp[0];
    const py = src[i][1] - mp[1];
    const qx = dst[i][0] - mq[0];
    const qy = dst[i][1] - mq[1];
    a += px * qx + py * qy;
    b += px * qy - py * qx;
    norm += px * px + py * py;
  }
  const c = a / Math.max(1e-9, norm);
  const s = b / Math.max(1e-9, norm);
  // q = [[c, -s], [s, c]] (p - mp) + mq
  return { c, s, tx: mq[0] - (c * mp[0] - s * mp[1]), ty: mq[1] - (s * mp[0] + c * mp[1]) };
}

/** the 112×112 aligned face (RGB, 3 channels) of an RGB(A) picture */
export function alignFace(px: Uint8Array | Buffer, w: number, h: number, ch: 3 | 4, lm: [number, number][]): Uint8Array {
  const { c, s, tx, ty } = similarity(lm, TEMPLATE);
  const d = c * c + s * s;
  const out = new Uint8Array(112 * 112 * 3);
  for (let y = 0; y < 112; y++)
    for (let x = 0; x < 112; x++) {
      // p = R⁻¹ (q - t)
      const qx = x - tx;
      const qy = y - ty;
      const sx = (c * qx + s * qy) / d;
      const sy = (-s * qx + c * qy) / d;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      for (let k = 0; k < 3; k++) {
        const at = (xx: number, yy: number) => (xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : px[(yy * w + xx) * ch + k]);
        const v = at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
        out[(y * 112 + x) * 3 + k] = Math.round(v);
      }
    }
  return out;
}

export const cosine = (a: Float32Array, b: Float32Array): number => {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return ab / Math.max(1e-9, Math.sqrt(aa * bb));
};

export class FaceId {
  private session: Promise<Ort.InferenceSession> | null = null;
  readonly detector: SkinFilter;
  constructor(
    private readonly url: string = SFACE_URL,
    detectorUrl?: string,
  ) {
    this.detector = new SkinFilter(detectorUrl);
  }

  private load() {
    this.session ??= (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as typeof Ort;
      const dir = join(tmpdir(), 'obolo-models');
      await mkdir(dir, { recursive: true });
      const file = this.url.startsWith('/') ? this.url : join(dir, `sface-${Buffer.from(this.url).toString('base64url').slice(-24)}.onnx`);
      const have = await access(file).then(
        () => true,
        () => false,
      );
      if (!have) {
        const res = await fetch(this.url, { signal: AbortSignal.timeout(120_000) });
        if (!res.ok || !res.body) throw new Error(`face id model download ${res.status}`);
        const part = `${file}.part`;
        await pipeline(Readable.fromWeb(res.body as never), createWriteStream(part));
        await rename(part, file);
        log.log('SFace fetched');
      }
      return ort.InferenceSession.create(file, { graphOptimizationLevel: 'all', logSeverityLevel: 3 });
    })();
    this.session.catch(() => (this.session = null));
    return this.session;
  }

  /** the most confident face of a picture (any format sharp reads), with the picture's RGBA pixels */
  async find(img: Buffer): Promise<{ face: Face | null; px: Uint8Array; w: number; h: number }> {
    const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = new Uint8Array(data.buffer, data.byteOffset, data.length);
    return { face: await this.detector.face(px, info.width, info.height), px, w: info.width, h: info.height };
  }

  /** the 128-d feature of a found face */
  async feature(px: Uint8Array, w: number, h: number, ch: 3 | 4, face: Face): Promise<Float32Array> {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ort = require('onnxruntime-node') as typeof Ort;
    const session = await this.load();
    const al = alignFace(px, w, h, ch, face.lm);
    const n = 112 * 112;
    const input = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      input[i] = al[i * 3];
      input[n + i] = al[i * 3 + 1];
      input[2 * n + i] = al[i * 3 + 2];
    }
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 112, 112]) });
    return Float32Array.from(out[session.outputNames[0]].data as Float32Array);
  }

  /** a picture's face feature (null: no face) */
  async embed(img: Buffer): Promise<{ feature: Float32Array; face: Face; px: Uint8Array; w: number; h: number } | null> {
    const f = await this.find(img);
    if (!f.face) return null;
    return { feature: await this.feature(f.px, f.w, f.h, 4, f.face), face: f.face, px: f.px, w: f.w, h: f.h };
  }
}

/** pipe.py `yaw`: the nose's offset from the eyes' midpoint, in eye distances (+ = toward the picture's right) */
export function yawOf(f: Face): number {
  const [re, le, nose] = f.lm;
  const mid = (re[0] + le[0]) / 2;
  const ed = Math.max(1, Math.hypot(le[0] - re[0], le[1] - re[1]));
  return (nose[0] - mid) / ed;
}
