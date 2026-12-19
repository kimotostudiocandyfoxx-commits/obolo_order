import sharp from 'sharp';
import type { FaceId } from '../look/p7/faceid';
import { toLab, type Lab } from './gates';

/**
 * The eye measure of the clean front view (white background) for the neck line (fix (a), 2026-12-19; the lab's
 * head_meta.py did the same with YuNet): interocular / figure height and the eye line's height from the bottom, both as
 * fractions of the figure's height. Small painted faces are upscaled until one is found. null = no face (the job keeps the
 * skin-slice neck finder).
 */
export async function eyeMeasure(faces: FaceId, view: Buffer): Promise<{ eyeY: number; eyeFrac: number } | null> {
  const { data, info } = await sharp(view).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let top = info.height, bottom = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 3;
      if (data[i] + data[i + 1] + data[i + 2] < 735) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        break;
      }
    }
  if (bottom <= top) return null;
  for (const s of [1, 2]) {
    const img = s === 1 ? view : await sharp(view).resize(info.width * s).jpeg({ quality: 94 }).toBuffer();
    const e = await faces.embed(img).catch(() => null);
    if (!e) continue;
    const [re, le] = e.face.lm;
    const io = Math.hypot(le[0] - re[0], le[1] - re[1]) / s;
    const ey = (re[1] + le[1]) / 2 / s;
    const H = bottom - top;
    const m = { eyeFrac: +(io / H).toFixed(4), eyeY: +((bottom - ey) / H).toFixed(4) };
    return m.eyeFrac > 0.1 && m.eyeFrac < 0.35 && m.eyeY > 0.25 && m.eyeY < 0.75 ? m : null;
  }
  return null;
}

/** the skin colour of a painted face: median of two cheek patches (between each eye and mouth corner), CIE Lab; null = no face */
export async function skinRef(faces: FaceId, img: Buffer): Promise<Lab | null> {
  const e = await faces.embed(img).catch(() => null);
  if (!e || e.face.lm.length < 5) return null;
  const [re, le, , mr, ml] = e.face.lm;
  const io = Math.hypot(le[0] - re[0], le[1] - re[1]);
  const r = Math.max(2, Math.round(io * 0.14));
  const cx = (re[0] + le[0]) / 2;
  const px: [number, number, number][] = [];
  for (const [a, m] of [[re, mr], [le, ml]] as const) {
    const x0 = Math.round((a[0] + m[0]) / 2 + (a[0] - cx) * 0.25);
    const y0 = Math.round((a[1] + m[1]) / 2);
    for (let y = y0 - r; y < y0 + r; y++)
      for (let x = x0 - r; x < x0 + r; x++) {
        if (x < 0 || y < 0 || x >= e.w || y >= e.h) continue;
        const i = (y * e.w + x) * 4;
        px.push([e.px[i], e.px[i + 1], e.px[i + 2]]);
      }
  }
  if (!px.length) return null;
  const med = (k: number) => px.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(px.length / 2)];
  return toLab(med(0), med(1), med(2));
}
