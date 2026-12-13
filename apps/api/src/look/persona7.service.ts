import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { type GeneratedImage, type ImageProvider, type LlmProvider, LOOK_CAPTION_PROMPT, parseLookCaption } from '@obolo/ai';
import {
  AC_PERSONA_KEY,
  type AcPersonaRecord,
  type LookGachaCandidate,
  P7_KEY,
  type P7AccentId,
  type P7Angle,
  type P7Record,
  type P7Set,
  p7Accent,
  p7BodiesOf,
  p7Body,
  p7DefaultSet,
  p7Face,
  p7FaceKey,
  p7RecordOf,
  p7Recolour,
  persona7On,
} from '@obolo/shared';
import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { LLM, P7_FACE_IMAGES, P7_HEAD_IMAGES, P7_SWAP_IMAGES } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { isTester } from '../users/tester';
import { acCutStored, acPalmFind } from './ac-persona';
import { type P7Asset, type P7Pose, p7Asset, p7AssetReady } from './p7/assets';
import { type P7Composite, p7Compose, p7Webp, photoSkinL, touchMatch } from './p7/compose';
import { FaceId, cosine } from './p7/faceid';
import { ellipse, gauss, toLab } from './p7/ops';
import { p7FacePrompt, p7HeadPrompt, p7SwapPrompt } from './p7/prompts';

/** tries per persona picture: the first + 2 silent re-rolls (pipe.py: 48/48 within two) */
export const P7_TRIES = 3;
/** a face item painted in: tries */
const FACE_TRIES = 2;

type User = { id: string; email: string; onboardingJson: unknown };
type Photo = { img: GeneratedImage; feature: Float32Array; skinL: number | null; face: GeneratedImage };

/**
 * Persona v7 in the app (client 2026-12-13; shared persona7.ts): the Moon Day 2 profile step's 8 personas from the
 * member's face, the 決定 (accent, face item, the flying pose) and the free switch between the personas made.
 */
@Injectable()
export class Persona7Service {
  private readonly log = new Logger('Persona7');
  readonly faces: FaceId;
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
    @Optional() @Inject(P7_HEAD_IMAGES) private readonly heads?: ImageProvider,
    @Optional() @Inject(P7_SWAP_IMAGES) private readonly swaps?: ImageProvider,
    @Optional() @Inject(P7_FACE_IMAGES) private readonly items?: ImageProvider,
    @Optional() @Inject(LLM) private readonly llm?: LlmProvider,
    /** tests: the bodies' folder */
    @Optional() @Inject('P7_ASSETS_DIR') private readonly assetsDir?: string,
  ) {
    this.faces = new FaceId(cfg?.P7_SFACE_URL || undefined, cfg?.LOOK_SKIN_MODEL_URL || undefined);
  }

  /** on for this member: PERSONA7=on, 〔コスモス後〕 or a tester's own 〔新しいペルソナ〕 (and the painters are there) */
  on(u: User | null | undefined): boolean {
    if (!u || !this.heads || !this.swaps) return false;
    const story = (u.onboardingJson ?? {}) as Record<string, string>;
    return persona7On({ tester: isTester(u), story }, this.cfg?.PERSONA7);
  }
  private ready(body: string, pose: P7Pose) {
    return p7AssetReady(body, pose, this.assetsDir);
  }
  private asset(body: string, pose: P7Pose) {
    return p7Asset(body, pose, this.assetsDir);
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

  private async row(userId: string) {
    const [u] = await this.db.write.select({ id: users.id, email: users.email, avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }
  /** the record changed in one UPDATE of its key only, inside a row lock */
  private async save(userId: string, change: (r: P7Record | null) => P7Record): Promise<P7Record> {
    return this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const next = change(p7RecordOf(u?.j as Record<string, unknown> | null));
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${P7_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
      return next;
    });
  }
  async record(userId: string): Promise<P7Record | null> {
    const u = await this.row(userId);
    return p7RecordOf(u?.onboardingJson as Record<string, unknown> | null);
  }

  private async bytes(userId: string, url: string): Promise<Buffer> {
    const b = await this.media.bytesByUrl(userId, url);
    if (!b) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Image not found');
    return b;
  }

  /** the member's painted head at one angle (painted once per photo) and its likeness line */
  private async head(userId: string, origin: string, photo: Photo, caption: string, angle: P7Angle, rec: P7Record): Promise<{ url: string; img: GeneratedImage; line: number }> {
    const have = rec.heads[angle];
    if (have) {
      const data = await this.bytes(userId, have);
      return { url: have, img: { data, mime: 'image/webp' }, line: rec.lines?.[angle] ?? 0.48 };
    }
    if (!this.heads) throw new Error('no head painter');
    const style = await this.asset(p7BodiesOf('pretty').find((b) => this.ready(b.id, 'stand'))?.id ?? 'c09-f', 'stand');
    const painted = await this.heads.generate(p7HeadPrompt(angle, caption), angle === 'f' ? 1 : 2, [{ data: style.crop, mime: 'image/png' }, photo.img]);
    const webp = await sharp(painted.data).webp({ quality: 90 }).toBuffer();
    const m = await this.media.storeImage(userId, 'avatar', 'image/webp', webp, origin);
    // pipe.py like_line: 0.48, or 85 % of how alike their own painted head is (fair to every skin tone)
    const e = await this.faces.embed(painted.data).catch(() => null);
    const line = Math.min(0.48, 0.85 * (e ? cosine(photo.feature, e.feature) : 0.6));
    return { url: m.url, img: { data: webp, mime: 'image/webp' }, line };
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

  /**
   * The gacha's pull (generation 'p7'): the set's 8 bodies with the member's face, each streamed as it passes. Personas
   * already made from the same photo come back at once (nothing painted again).
   */
  async pull(userId: string, origin: string, photoImg: GeneratedImage, wantSet: P7Set | undefined, onLook?: (c: LookGachaCandidate) => void): Promise<{ candidates: LookGachaCandidate[]; set: P7Set; fresh: number }> {
    const photo = await this.photoOf(photoImg);
    const hash = createHash('sha256').update(photoImg.data).digest('hex').slice(0, 16);
    let caption = '';
    let presentation: 'masc' | 'fem' | 'neutral' = 'neutral';
    if (this.llm?.perceive) {
      try {
        const c = parseLookCaption(await this.llm.perceive(photoImg, LOOK_CAPTION_PROMPT));
        caption = c.caption;
        presentation = c.presentation;
      } catch (e) {
        this.log.warn(`caption: ${String(e).slice(0, 160)}`);
      }
    }
    const before = await this.record(userId);
    const same = before && before.photo === hash ? before : null;
    const set = wantSet ?? same?.set ?? p7DefaultSet(presentation);
    let rec: P7Record = same ? { ...same, set } : { photo: hash, set, heads: {}, lines: {}, made: {}, fly: {}, faces: {} };
    const bodies = p7BodiesOf(set).filter((b) => this.ready(b.id, 'stand'));
    if (!bodies.length) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'P7_NOT_READY', 'The bodies are not ready');
    const assets = await Promise.all(bodies.map((b) => this.asset(b.id, 'stand')));
    // the heads this set needs (front / three-quarter), painted at once
    const angles = [...new Set(assets.map((a) => a.meta.angle))];
    const heads = new Map<P7Angle, { url: string; img: GeneratedImage; line: number }>();
    await Promise.all(
      angles.map(async (ang) => {
        try {
          heads.set(ang, await this.head(userId, origin, photo, caption, ang, rec));
        } catch (e) {
          this.log.warn(`head ${ang} of ${userId}: ${String(e).slice(0, 200)}`);
        }
      }),
    );
    if (!heads.size) throw apiError(HttpStatus.BAD_GATEWAY, 'LOOK_STEP_FAILED', 'The heads could not be painted');
    rec = { ...rec, heads: { ...rec.heads, ...Object.fromEntries([...heads].map(([k, v]) => [k, v.url])) }, lines: { ...rec.lines, ...Object.fromEntries([...heads].map(([k, v]) => [k, v.line])) } };
    rec = await this.save(userId, () => rec);
    const candidates: LookGachaCandidate[] = [];
    let fresh = 0;
    await Promise.all(
      assets.map(async (asset, i) => {
        const body = asset.body;
        const known = rec.made[body];
        const knownId = rec.ids?.[body];
        if (known && knownId && (await this.media.ownedAny(userId, knownId))) {
          const c = { id: knownId, url: known, archetype: body, place: i };
          candidates.push(c);
          onLook?.(c);
          return;
        }
        const h = heads.get(asset.meta.angle) ?? [...heads.values()][0];
        const made = await this.composeOne({ asset, photo, head: h.img, line: h.line, caption, tag: `p7 ${body} of ${userId}` });
        if (!made) return;
        const webp = await p7Webp(made.rgba, made.w, made.h);
        const m = await this.media.storeImage(userId, 'avatar', 'image/webp', webp, origin);
        fresh++;
        await this.save(userId, (r) => {
          const cur = r && r.photo === hash ? r : rec;
          return { ...cur, made: { ...cur.made, [body]: m.url }, ids: { ...(cur.ids ?? {}), [body]: m.id } };
        });
        const c = { id: m.id, url: m.url, archetype: body, place: i };
        candidates.push(c);
        onLook?.(c);
      }),
    );
    candidates.sort((a, b) => (a.place ?? 0) - (b.place ?? 0));
    return { candidates, set, fresh };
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

  private async rgbaOf(userId: string, url: string, w: number, h: number): Promise<Buffer> {
    return sharp(await this.bytes(userId, url)).ensureAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
  }

  /** the flying composite of a body: painted (the swap on the flying body) when there is a photo, else the standing head moved over */
  private async fly(userId: string, origin: string, rec: P7Record, body: string, photoImg: GeneratedImage | null): Promise<string | null> {
    if (rec.fly?.[body]) return rec.fly[body];
    if (!this.ready(body, 'fly')) return null;
    const asset = await this.asset(body, 'fly');
    let photo: Photo | null = null;
    if (photoImg) photo = await this.photoOf(photoImg).catch(() => null);
    const headUrl = rec.heads[asset.meta.angle] ?? Object.values(rec.heads)[0];
    if (!headUrl) return null;
    const head = { data: await this.bytes(userId, headUrl), mime: 'image/webp' };
    // no photo any more (a later switch): the painted head stands in for it in the check
    if (!photo) photo = await this.photoOf(head).catch(() => null);
    if (!photo) return null;
    const made = await this.composeOne({ asset, photo, head, line: rec.lines?.[asset.meta.angle] ?? 0.48, caption: '', tag: `p7 fly ${body} of ${userId}` });
    if (!made) return null;
    const m = await this.media.storeImage(userId, 'avatar', 'image/webp', await p7Webp(made.rgba, made.w, made.h), origin);
    await this.save(userId, (r) => ({ ...(r ?? rec), fly: { ...(r?.fly ?? {}), [body]: m.url } }));
    return m.url;
  }

  /** a pose dressed: the face item (painted once, kept), then the accent (code); cut, trimmed, the palm found, stored */
  private async dress(userId: string, origin: string, rec: P7Record, body: string, pose: P7Pose, url: string, accent: P7AccentId, face: string | null) {
    const asset = await this.asset(body, pose);
    const { w, h } = asset.meta;
    let rgba = await this.rgbaOf(userId, url, w, h);
    if (face) {
      const key = p7FaceKey(body, pose, face);
      const have = rec.faces?.[key];
      if (have) rgba = await this.rgbaOf(userId, have, w, h);
      else {
        const painted = await this.paintFace(rgba, asset, face, `p7 ${pose} ${body} of ${userId}`);
        if (painted) {
          rgba = painted;
          const m = await this.media.storeImage(userId, 'avatar', 'image/webp', await p7Webp(painted, w, h), origin);
          await this.save(userId, (r) => ({ ...(r ?? rec), faces: { ...(r?.faces ?? {}), [key]: m.url } }));
        }
      }
    }
    p7Recolour(rgba, asset.accent, p7Accent(accent));
    const png = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    const kept = (await acCutStored(png)) ?? { png: await sharp(png).trim({ threshold: 10 }).png().toBuffer(), w: 0, h: 0 };
    if (!kept.w) {
      const md = await sharp(kept.png).metadata();
      kept.w = md.width ?? w;
      kept.h = md.height ?? h;
    }
    const palm = await acPalmFind(kept, pose === 'fly').catch(() => null);
    const webp = await sharp(kept.png).webp({ quality: 88, alphaQuality: 92 }).toBuffer();
    const m = await this.media.storeImage(userId, 'avatar', 'image/webp', webp, origin);
    return { id: m.id, url: m.url, aspect: Math.round((kept.w / kept.h) * 10000) / 10000, palm: (palm && !('failed' in palm) ? palm.palm : [0.72, 0.42]) as [number, number] };
  }

  /**
   * 決定 / a later switch: the persona `body` (one already made) worn with its accent and face item — the face item painted
   * in when new (kept for good), the flying pose made when new; the standing picture becomes the member's look (the
   * caller makes it the round's base and decides it), the AC persona record (stand + fly + palms) written for it.
   */
  async wear(userId: string, origin: string, o: { body: string; accent: P7AccentId; face: string | null; photo?: GeneratedImage | null }) {
    let rec = await this.record(userId);
    if (!rec || !rec.made[o.body] || !p7Body(o.body)) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'That persona is not made');
    const face = o.face && p7Face(o.face) ? o.face : null;
    const flyUrl = await this.fly(userId, origin, rec, o.body, o.photo ?? null).catch((e) => {
      this.log.warn(`p7 fly ${o.body} of ${userId}: ${String(e).slice(0, 200)}`);
      return null;
    });
    rec = (await this.record(userId)) ?? rec;
    const stand = await this.dress(userId, origin, rec, o.body, 'stand', rec.made[o.body], o.accent, face);
    rec = (await this.record(userId)) ?? rec;
    const fly = flyUrl ? await this.dress(userId, origin, rec, o.body, 'fly', flyUrl, o.accent, face).catch(() => null) : null;
    await this.save(userId, (r) => ({ ...(r ?? rec!), wear: { body: o.body, accent: o.accent, face, stand: stand.url, fly: fly?.url ?? null } }));
    return { stand, fly };
  }

  /** the AC persona record of the look worn now (the app's homes, palms and chats read it): written after the look is decided */
  async recordAc(userId: string, worn: { stand: { url: string; aspect: number; palm: [number, number] }; fly: { url: string; aspect: number; palm: [number, number] } | null }, body: string): Promise<void> {
    const r: AcPersonaRecord = { of: worn.stand.url, type: body, stand: { url: worn.stand.url, aspect: worn.stand.aspect, palm: worn.stand.palm }, ...(worn.fly ? { fly: { url: worn.fly.url, aspect: worn.fly.aspect, palm: worn.fly.palm } } : {}), tries: { stand: 1, fly: 1 } };
    await this.db.write
      .update(users)
      .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${AC_PERSONA_KEY}]::text[], to_jsonb(${JSON.stringify(r)}::text), true)`, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  /** the personas made so far (the switch sheet) */
  async made(userId: string) {
    const r = await this.record(userId);
    return { set: r?.set ?? null, made: r ? Object.entries(r.made).map(([body, url]) => ({ body, url })) : [], wear: r?.wear ?? null };
  }
}
