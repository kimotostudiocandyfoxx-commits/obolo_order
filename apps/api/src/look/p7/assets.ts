import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import type { P7Angle } from '@obolo/shared';
import type { Mask } from './ops';

/**
 * Persona v7's bodies (client 2026-12-13): made once, offline (design/style-ac/persona-system/p7app/tools/prep.py), kept in
 * apps/api/assets/persona7/<body>/<pose>.*: the painted picture (`.jpg`, the flying pose on mid grey), its figure's alpha,
 * the masks (base: the head; zone: where the member's own hair may fall; skin: the bare hands and skin; accent: the outfit
 * accent, 0–255), and the measurements (`.json`): the head crop box, the head ellipse, the template face (box, 5
 * landmarks, yaw, angle), its skin (Lab) and the palm point.
 */
export type P7Pose = 'stand' | 'fly';
export type P7Meta = {
  w: number;
  h: number;
  /** the head crop (x0, y0, x1, y1) the swap is painted on (scaled to 1024×1536) */
  box: [number, number, number, number];
  /** the head ellipse (cx, cy, rx, ry), the neck half-width and bottom */
  head: [number, number, number, number, number, number];
  face: [number, number, number, number];
  lm: [number, number][];
  yaw: number;
  angle: P7Angle;
  /** the template face's skin (Lab) */
  skin: [number, number, number];
  /** the palm point (fractions of the full frame) */
  palm: [number, number] | null;
};
export type P7Asset = {
  body: string;
  pose: P7Pose;
  meta: P7Meta;
  /** RGB pixels of the painted picture */
  paint: Uint8Array;
  alpha: Uint8Array;
  base: Mask;
  zone: Mask;
  skin: Mask;
  accent: Uint8Array;
  /** the head crop as the swap's first reference (PNG, 1024×1536) */
  crop: Buffer;
};

export const P7_ASSETS_DIR = join(__dirname, '..', '..', '..', 'assets', 'persona7');
export const P7_CROP_SIZE: [number, number] = [1024, 1536];

const cache = new Map<string, Promise<P7Asset>>();

export function p7AssetReady(body: string, pose: P7Pose, dir = P7_ASSETS_DIR): boolean {
  return existsSync(join(dir, body, `${pose}.json`));
}

async function gray(file: string, w: number, h: number): Promise<Uint8Array> {
  const d = await sharp(file).greyscale().resize(w, h, { fit: 'fill' }).raw().toBuffer();
  return new Uint8Array(d.buffer, d.byteOffset, d.length);
}
const bin = (g: Uint8Array): Mask => {
  const m = new Uint8Array(g.length);
  for (let i = 0; i < g.length; i++) m[i] = g[i] > 127 ? 1 : 0;
  return m;
};

export function p7Asset(body: string, pose: P7Pose, dir = P7_ASSETS_DIR): Promise<P7Asset> {
  const key = `${dir}|${body}|${pose}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const d = join(dir, body);
      const meta = JSON.parse(readFileSync(join(d, `${pose}.json`), 'utf8')) as P7Meta;
      const { w, h } = meta;
      const raw = await sharp(join(d, `${pose}.jpg`)).removeAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
      const [x0, y0, x1, y1] = meta.box;
      const crop = await sharp(join(d, `${pose}.jpg`))
        .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
        .resize(P7_CROP_SIZE[0], P7_CROP_SIZE[1], { kernel: 'lanczos3' })
        .png()
        .toBuffer();
      return {
        body,
        pose,
        meta,
        paint: new Uint8Array(raw.buffer, raw.byteOffset, raw.length),
        alpha: await gray(join(d, `${pose}.alpha.png`), w, h),
        base: bin(await gray(join(d, `${pose}.base.png`), w, h)),
        zone: bin(await gray(join(d, `${pose}.zone.png`), w, h)),
        skin: bin(await gray(join(d, `${pose}.skin.png`), w, h)),
        accent: await gray(join(d, `${pose}.accent.png`), w, h),
        crop,
      };
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/**
 * A face item painted ONCE on a body (client 2026-12-14, the start look; start-hood/tools/layers.py): `<pose>.face-<id>.png`
 * (RGBA, the body's full frame: the item itself) and `<pose>.shade-<id>.png` (grey: the item's shadow on the skin around
 * it, the luminance ratio × 128). Laid over the member's composite in code, ¥0 per member.
 */
export type P7FaceLayer = { rgba: Uint8Array; shade: Uint8Array | null };
const layers = new Map<string, Promise<P7FaceLayer | null>>();
export function p7FaceLayerReady(body: string, pose: P7Pose, face: string, dir = P7_ASSETS_DIR): boolean {
  return existsSync(join(dir, body, `${pose}.face-${face}.png`));
}
export function p7FaceLayer(body: string, pose: P7Pose, face: string, w: number, h: number, dir = P7_ASSETS_DIR): Promise<P7FaceLayer | null> {
  const key = `${dir}|${body}|${pose}|${face}|${w}x${h}`;
  let p = layers.get(key);
  if (!p) {
    p = (async () => {
      if (!p7FaceLayerReady(body, pose, face, dir)) return null;
      const d = join(dir, body);
      const raw = await sharp(join(d, `${pose}.face-${face}.png`)).ensureAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
      const sf = join(d, `${pose}.shade-${face}.png`);
      return { rgba: new Uint8Array(raw.buffer, raw.byteOffset, raw.length), shade: existsSync(sf) ? await gray(sf, w, h) : null };
    })();
    p.catch(() => layers.delete(key));
    layers.set(key, p);
  }
  return p;
}

/** a face layer over RGBA pixels (in place): the shade first (darkening the member's own skin as the item's shadow), then the item */
export function p7LayFace(px: Uint8Array | Buffer, layer: P7FaceLayer): void {
  const { rgba, shade } = layer;
  for (let i = 0, n = rgba.length / 4; i < n; i++) {
    const o = i * 4;
    if (shade) {
      const k = shade[i];
      if (k !== 128) {
        const f = k / 128;
        px[o] = Math.min(255, Math.round(px[o] * f));
        px[o + 1] = Math.min(255, Math.round(px[o + 1] * f));
        px[o + 2] = Math.min(255, Math.round(px[o + 2] * f));
      }
    }
    const a = rgba[o + 3];
    if (!a) continue;
    const t = a / 255;
    px[o] = Math.round(px[o] * (1 - t) + rgba[o] * t);
    px[o + 1] = Math.round(px[o + 1] * (1 - t) + rgba[o + 1] * t);
    px[o + 2] = Math.round(px[o + 2] * (1 - t) + rgba[o + 2] * t);
  }
}
