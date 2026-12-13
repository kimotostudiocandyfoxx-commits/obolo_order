import { HttpStatus, Logger } from '@nestjs/common';
import type { GeneratedImage, ImageProvider } from '@obolo/ai';
import { p7Face } from '@obolo/shared';
import sharp from 'sharp';
import { apiError } from '../../common/errors';
import type { P7Asset } from './assets';
import { type P7Composite, p7Compose, photoSkinL, touchMatch } from './compose';
import { FaceId, cosine } from './faceid';
import { ellipse, gauss, toLab } from './ops';
import { p7FacePrompt, p7HeadPrompt, p7SwapPrompt } from './prompts';
import type { P7Angle } from '@obolo/shared';

/** tries per persona picture: the first + 2 silent re-rolls (pipe.py: 48/48 within two) */
export const P7_TRIES = 3;
/** a face item painted in: tries */
const FACE_TRIES = 2;

export type Photo = { img: GeneratedImage; feature: Float32Array; skinL: number | null; face: GeneratedImage };

/**
 * Persona v7's painting and checking (client 2026-12-13), pure of the database: the photo's face, the member's painted
 * head, one persona picture (swap → composite → QA gate, best of P7_TRIES), a face item painted into a finished head.
 * Persona7Service stores and records; the lab (scripts/persona7-lab.ts) runs exactly this on synthetic people.
 */
export class P7Pipeline {
  private readonly log = new Logger('Persona7');
  constructor(
    readonly faces: FaceId,
    private readonly heads?: ImageProvider | null,
    private readonly swaps?: ImageProvider | null,
    private readonly items?: ImageProvider | null,
  ) {}

  get canPaint(): boolean {
    return !!this.heads && !!this.swaps;
  }

  /** the member's painted head at one angle (the style crop first, the photo) and their likeness line */
  async paintHead(photo: Photo, caption: string, angle: P7Angle, style: Buffer): Promise<{ img: GeneratedImage; line: number }> {
    if (!this.heads) throw new Error('no head painter');
    // GPT high now and then runs past the painter's wait (lab 2026-12-13): asked once more
    const ask = (n: number) => this.heads!.generate(p7HeadPrompt(angle, caption), (angle === 'f' ? 1 : 2) + n * 10, [{ data: style, mime: 'image/png' }, photo.img]);
    const painted = await ask(0).catch((e) => {
      this.log.warn(`head ${angle}: ${String(e).slice(0, 120)}, painted once more`);
      return ask(1);
    });
    // pipe.py like_line: 0.48, or 85 % of how alike their own painted head is (fair to every skin tone)
    const e = await this.faces.embed(painted.data).catch(() => null);
    return { img: painted, line: Math.min(0.48, 0.85 * (e ? cosine(photo.feature, e.feature) : 0.6)) };
  }

  /** the photo's face: its feature, skin and a close-up (the swap's third reference); 422 P7_NO_FACE when none */
  async photoOf(img: GeneratedImage): Promise<Photo> {
    const e = await this.faces.embed(img.data);
    if (!e) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'P7_NO_FACE', '顔が見つからなかった');
    const f = e.face;
    const side = Math.round(Math.max(f.w, f.h) * 1.9);
    const left = Math.max(0, Math.round(f.x + f.w / 2 - side / 2));
    const top = Math.max(0, Math.round(f.y + f.h / 2 - side / 2));
    const width = Math.min(side, e.w - left);
    const height = Math.min(side, e.h - top);
    const face = await sharp(Buffer.from(e.px.buffer, e.px.byteOffset, e.px.length), { raw: { width: e.w, height: e.h, channels: 4 } })
      .extract({ left, top, width, height })
      .resize(768, 768, { fit: 'cover' })
      .removeAlpha()
      .jpeg({ quality: 90 })
      .toBuffer();
    return { img, feature: e.feature, skinL: photoSkinL(e.px, e.w, e.h, f), face: { data: face, mime: 'image/jpeg' } };
  }

  /** one persona picture on one body and pose: swapped, composed, checked; the best of up to P7_TRIES */
  async composeOne(o: { asset: P7Asset; photo: Photo; head: GeneratedImage; line: number; caption: string; tag: string }): Promise<P7Composite | null> {
    if (!this.swaps) throw new Error('no swap painter');
    let best: P7Composite | null = null;
    for (let t = 0; t < P7_TRIES; t++) {
      try {
        const swap = await this.swaps.generate(p7SwapPrompt(o.asset.meta.angle, o.caption), t + 1, [{ data: o.asset.crop, mime: 'image/png' }, o.photo.img, o.photo.face, o.head]);
        const c = await p7Compose({ asset: o.asset, swap: swap.data, faces: this.faces, photo: o.photo, line: o.line });
        this.log.log(`${o.tag} try ${t + 1}: ${c.qa.pass ? 'pass' : `fail ${c.qa.fails.join(',')}`} like ${c.qa.like?.toFixed(3)} leak ${c.qa.leak.toFixed(2)} cut ${c.qa.cut.toFixed(2)}`);
        if (!best || c.score > best.score) best = c;
        if (c.qa.pass) break;
      } catch (e) {
        this.log.warn(`${o.tag} try ${t + 1}: ${String(e).slice(0, 200)}`);
      }
    }
    // shown only when it is one clear face and close to the member (the rest of the gate's misses are small)
    if (best && !best.qa.pass && (best.qa.fails.includes('face') || (best.qa.like ?? 0) < o.line * 0.85)) return null;
    return best;
  }

  /** a face item painted into a finished picture's head (Seedream pro on a square head crop, pasted back, touch-matched) */
  async paintFace(rgba: Buffer, asset: P7Asset, faceId: string, tag: string): Promise<Buffer | null> {
    const item = p7Face(faceId);
    if (!item || !this.items) return null;
    const { w: W, h: H } = asset.meta;
    const [fx, fy, fw, fh] = asset.meta.face;
    const side = Math.min(W, H, Math.round(Math.max(fw, fh) * 3.2));
    const x = Math.max(0, Math.min(W - side, Math.round(fx + fw / 2 - side / 2)));
    const y = Math.max(0, Math.min(H - side, Math.round(fy + fh / 2 - side / 2)));
    const rgb = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H; i++) (rgb[i * 3] = rgba[i * 4]), (rgb[i * 3 + 1] = rgba[i * 4 + 1]), (rgb[i * 3 + 2] = rgba[i * 4 + 2]);
    // the crop on the body's own painted place (the edit sees the scene light)
    const flat = Buffer.from(asset.paint);
    for (let i = 0; i < W * H; i++) {
      const a = rgba[i * 4 + 3] / 255;
      for (let c = 0; c < 3; c++) flat[i * 3 + c] = Math.round(rgb[i * 3 + c] * a + asset.paint[i * 3 + c] * (1 - a));
    }
    const crop = await sharp(flat, { raw: { width: W, height: H, channels: 3 } }).extract({ left: x, top: y, width: side, height: side }).resize(1024, 1024, { kernel: 'lanczos3' }).png().toBuffer();
    // mask9 head_mask: the ellipse the item may live in
    const cx = fx - x + fw / 2;
    const cy = fy - y + fh * 0.5;
    const hm = ellipse(side, side, cx, cy, fw * 0.95, fh * 1.15);
    const soft = gauss(Float32Array.from(hm), side, side, fw * 0.18);
    for (let t = 0; t < FACE_TRIES; t++) {
      try {
        const e = await this.items.generate(p7FacePrompt(item), t + 3, [{ data: crop, mime: 'image/png' }]);
        const back = await sharp(e.data).removeAlpha().resize(side, side, { fit: 'fill' }).raw().toBuffer();
        const before = Buffer.alloc(side * side * 3);
        for (let yy = 0; yy < side; yy++) flat.copy(before, yy * side * 3, ((y + yy) * W + x) * 3, ((y + yy) * W + x + side) * 3);
        // where the edit changed the head (the item), and nothing outside the head
        const [L0, A0, B0] = toLab(before, side, side, 3);
        const [L1, A1, B1] = toLab(back, side, side, 3);
        const reg = new Uint8Array(side * side);
        let changed = 0;
        let inHead = 0;
        let outDiff = 0;
        let outN = 0;
        for (let i = 0; i < reg.length; i++) {
          const d = Math.abs(L0[i] - L1[i]) + Math.abs(A0[i] - A1[i]) + Math.abs(B0[i] - B1[i]);
          if (hm[i]) {
            inHead++;
            if (d > 18) (reg[i] = 1), changed++;
          } else if (soft[i] < 0.05) {
            outDiff += (Math.abs(before[i * 3] - back[i * 3]) + Math.abs(before[i * 3 + 1] - back[i * 3 + 1]) + Math.abs(before[i * 3 + 2] - back[i * 3 + 2])) / 3;
            outN++;
          }
        }
        const share = changed / Math.max(1, inHead);
        const outside = outN ? outDiff / outN : 0;
        this.log.log(`${tag} face ${faceId} try ${t + 1}: share ${share.toFixed(2)} outside ${outside.toFixed(1)}`);
        if (share < 0.12) continue;
        // pasted with the feathered head ellipse (only the head changes; the body stays as it was)
        const out = Buffer.from(rgba);
        const piece = Buffer.alloc(side * side * 3);
        for (let i = 0; i < side * side; i++) {
          const k = soft[i];
          for (let c = 0; c < 3; c++) piece[i * 3 + c] = Math.round(before[i * 3 + c] * (1 - k) + back[i * 3 + c] * k);
        }
        touchMatch(piece, side, side, reg, fw, null, 1, 11);
        for (let yy = 0; yy < side; yy++)
          for (let xx = 0; xx < side; xx++) {
            const i = yy * side + xx;
            if (soft[i] <= 0.002) continue;
            const o = ((y + yy) * W + x + xx) * 4;
            out[o] = piece[i * 3];
            out[o + 1] = piece[i * 3 + 1];
            out[o + 2] = piece[i * 3 + 2];
          }
        return out;
      } catch (e) {
        this.log.warn(`${tag} face ${faceId} try ${t + 1}: ${String(e).slice(0, 200)}`);
      }
    }
    return null;
  }
}
