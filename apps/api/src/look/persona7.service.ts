import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { type GeneratedImage, type ImageProvider, type LlmProvider, LOOK_CAPTION_PROMPT, parseLookCaption } from '@obolo/ai';
import {
  AC_PERSONA_KEY,
  type AcPersonaRecord,
  type LookGachaCandidate,
  P7_KEY,
  P7_START_BODY,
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
  p7TypesOn,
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
import { type P7Pose, p7Asset, p7AssetReady, p7FaceLayer, p7LayFace } from './p7/assets';
import { p7Webp } from './p7/compose';
import { FaceId } from './p7/faceid';
import { P7Pipeline, type Photo } from './p7/pipeline';

/** the style reference of the painted heads (a hooded body's head crop) */
const P7_STYLE_BODY = 'c09-f';

type User = { id: string; email: string; onboardingJson: unknown };

/**
 * Persona v7 in the app (client 2026-12-13; shared persona7.ts): the Moon Day 2 profile step's 8 personas from the
 * member's face, the 決定 (accent, face item, the flying pose) and the free switch between the personas made.
 */
@Injectable()
export class Persona7Service {
  private readonly log = new Logger('Persona7');
  /** flying poses being painted (one per member and body at a time: the start look begins it right after the standing one) */
  private readonly flying = new Map<string, Promise<string | null>>();
  readonly faces: FaceId;
  readonly pipe: P7Pipeline;
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
    @Optional() @Inject(P7_HEAD_IMAGES) heads?: ImageProvider,
    @Optional() @Inject(P7_SWAP_IMAGES) swaps?: ImageProvider,
    @Optional() @Inject(P7_FACE_IMAGES) items?: ImageProvider,
    @Optional() @Inject(LLM) private readonly llm?: LlmProvider,
    /** tests: the bodies' folder */
    @Optional() @Inject('P7_ASSETS_DIR') private readonly assetsDir?: string,
  ) {
    this.faces = new FaceId(cfg?.P7_SFACE_URL || undefined, cfg?.LOOK_SKIN_MODEL_URL || undefined);
    this.pipe = new P7Pipeline(this.faces, heads, swaps, items);
  }

  /** on for this member: PERSONA7=on, 〔コスモス後〕 or a tester's own 〔新しいペルソナ〕 (and the painters are there) */
  /** the persona is on and its painters are there */
  on(u: User | null | undefined): boolean {
    if (!u || !this.pipe.canPaint) return false;
    const story = (u.onboardingJson ?? {}) as Record<string, string>;
    return persona7On({ tester: isTester(u), story }, this.cfg?.PERSONA7);
  }
  /** the 16 types unlocked for this member (else the start look: KIMORIN's hood) */
  typesOn(u: User | null | undefined): boolean {
    return p7TypesOn((u?.onboardingJson ?? {}) as Record<string, string>);
  }
  /** the start look's body is there (its art made and measured) */
  startReady(): boolean {
    return this.ready(P7_START_BODY.id, 'stand');
  }
  private ready(body: string, pose: P7Pose) {
    return p7AssetReady(body, pose, this.assetsDir);
  }
  private asset(body: string, pose: P7Pose) {
    return p7Asset(body, pose, this.assetsDir);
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
    const style = await this.asset(P7_STYLE_BODY, 'stand');
    const { img, line } = await this.pipe.paintHead(photo, caption, angle, style.crop);
    const webp = await sharp(img.data).webp({ quality: 90 }).toBuffer();
    const m = await this.media.storeImage(userId, 'avatar', 'image/webp', webp, origin);
    return { url: m.url, img: { data: webp, mime: 'image/webp' }, line };
  }

  /**
   * The gacha's pull (generation 'p7'): the set's 8 bodies with the member's face, each streamed as it passes. Personas
   * already made from the same photo come back at once (nothing painted again).
   */
  async pull(
    userId: string,
    origin: string,
    photoImg: GeneratedImage,
    wantSet: P7Set | undefined,
    onLook?: (c: LookGachaCandidate) => void,
    /** the start look (client 2026-12-14): only KIMORIN's hood, one picture */
    start = false,
  ): Promise<{ candidates: LookGachaCandidate[]; set: P7Set; fresh: number }> {
    const photo = await this.pipe.photoOf(photoImg);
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
    const bodies = (start ? [P7_START_BODY] : p7BodiesOf(set)).filter((b) => this.ready(b.id, 'stand'));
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
    // the start look: its flying pose painted at the same time as the standing one, so 決定 does not wait for it
    const flyAhead = start && assets.length === 1 ? this.fly(userId, origin, rec, assets[0].body, photoImg).catch((e) => (this.log.warn(`p7 fly ahead of ${userId}: ${String(e).slice(0, 200)}`), null)) : null;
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
        const made = await this.pipe.composeOne({ asset, photo, head: h.img, line: h.line, caption, tag: `p7 ${body} of ${userId}` });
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
    // the start look's flying pose, painted side by side with the standing one (the standing one is already on the screen)
    if (flyAhead) await flyAhead;
    return { candidates, set, fresh };
  }


  private async rgbaOf(userId: string, url: string, w: number, h: number): Promise<Buffer> {
    return sharp(await this.bytes(userId, url)).ensureAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
  }

  /** the flying composite of a body: painted (the swap on the flying body) when there is a photo, else the standing head moved over */
  private fly(userId: string, origin: string, rec: P7Record, body: string, photoImg: GeneratedImage | null): Promise<string | null> {
    if (rec.fly?.[body]) return Promise.resolve(rec.fly[body]);
    const key = `${userId}|${body}`;
    let p = this.flying.get(key);
    if (!p) {
      p = this.flyPaint(userId, origin, rec, body, photoImg).finally(() => this.flying.delete(key));
      this.flying.set(key, p);
    }
    return p;
  }
  private async flyPaint(userId: string, origin: string, rec: P7Record, body: string, photoImg: GeneratedImage | null): Promise<string | null> {
    if (!this.ready(body, 'fly')) return null;
    const asset = await this.asset(body, 'fly');
    let photo: Photo | null = null;
    if (photoImg) photo = await this.pipe.photoOf(photoImg).catch(() => null);
    const headUrl = rec.heads[asset.meta.angle] ?? Object.values(rec.heads)[0];
    if (!headUrl) return null;
    const head = { data: await this.bytes(userId, headUrl), mime: 'image/webp' };
    // no photo any more (a later switch): the painted head stands in for it in the check
    if (!photo) photo = await this.pipe.photoOf(head).catch(() => null);
    if (!photo) return null;
    const made = await this.pipe.composeOne({ asset, photo, head, line: rec.lines?.[asset.meta.angle] ?? 0.48, caption: '', tag: `p7 fly ${body} of ${userId}` });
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
    // a face item painted once on the body itself: laid over in code (¥0, nothing stored)
    const layer = face ? await p7FaceLayer(body, pose, face, w, h, this.assetsDir).catch(() => null) : null;
    if (face && layer) p7LayFace(rgba, layer);
    else if (face) {
      const key = p7FaceKey(body, pose, face);
      const have = rec.faces?.[key];
      if (have) rgba = await this.rgbaOf(userId, have, w, h);
      else {
        const painted = await this.pipe.paintFace(rgba, asset, face, `p7 ${pose} ${body} of ${userId}`);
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
