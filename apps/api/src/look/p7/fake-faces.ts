import sharp from 'sharp';
import type { Face } from '../../media/skin';

/** a stand-in for YuNet + SFace: one face in the top middle of any picture; the feature from a dial */
export function fakeFaces(o: { like?: () => number; noFace?: () => boolean } = {}) {
  const face = (w: number, _h: number): Face => ({
    x: w * 0.3,
    y: w * 0.2,
    w: w * 0.4,
    h: w * 0.5,
    score: 0.95,
    lm: [
      [w * 0.42, w * 0.35],
      [w * 0.58, w * 0.35],
      [w * 0.5, w * 0.43],
      [w * 0.44, w * 0.52],
      [w * 0.56, w * 0.52],
    ],
  });
  const photo = new Float32Array(128).fill(0).map((_, i) => (i === 0 ? 1 : 0));
  const featureOf = () => {
    const l = o.like ? o.like() : 1;
    const v = new Float32Array(128);
    v[0] = l;
    v[1] = Math.sqrt(Math.max(0, 1 - l * l));
    return v;
  };
  const faces = {
    detector: { face: async (_px: Uint8Array, w: number, h: number) => (o.noFace?.() ? null : face(w, h)) },
    feature: async () => featureOf(),
    find: async (img: Buffer) => {
      const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return { face: o.noFace?.() ? null : face(info.width, info.height), px: new Uint8Array(data), w: info.width, h: info.height };
    },
    embed: async (img: Buffer) => {
      if (o.noFace?.()) return null;
      const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return { feature: photo, face: face(info.width, info.height), px: new Uint8Array(data), w: info.width, h: info.height };
    },
  };
  return { faces: faces as never, photo };
}
