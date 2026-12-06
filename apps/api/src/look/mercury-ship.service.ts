import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { MERCURY_SHIP_PROMPT, type GeneratedImage, type ImageProvider } from '@obolo/ai';
import { MERCURY_MINI_KEY, MERCURY_MINI_STORED, MERCURY_MINI_TRIES, MERCURY_MINI_VERSION, MERCURY_SHIP_KEY, MERCURY_SHIP_TRIES, SHIP_SCENES, DISC_HEAD_GAP, composeMini, discAboveHead, discClearsHead, layerOf, mercuryMiniRecordOf, mercuryMiniToMake, mercuryShipRecordOf, mercuryShipToMake, mercuryShipViewOf, shipColourOf, shipOfLook, shipSceneOf, type MercuryMiniRecord, type MercuryShipRecord } from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { MERCURY_SHIP_IMAGES, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { costScope } from '../wallet/cost-scope';
import { figuresOf, type FigureStore } from './figures';
import { lookShip, sceneStored, shipHeadOf, skyChanged } from './mercury-ship';

/** above this share of the record's patch of sky changed, something is where the record floats (or the framing moved) */
const SKY_CHANGED_MAX = 0.12;

/**
 * Client 2026-12-05 (水星の船: sail-less, painted with the sea, the jacket as a round record): a member's own ship scene —
 * the kept scene of their look (shipOfLook: random among the kept ships, fixed per member and look) painted on Seedream
 * 5.0 Flash (MERCURY_SHIP_IMAGES) with them drawn in as a chibi DJing at its booth (MERCURY_SHIP_PROMPT; references: the
 * empty scene, then their chibi — else their look). Made once in the background when the look is confirmed
 * (LookService.confirmFirstLook, next to the figures and the MV poses, recorded under that profileLook making), stored
 * at 9:16 and checked:
 *  - the record's patch of sky (SHIP_SCENES disc) still matches the empty scene (nothing added where the record
 *    floats, the framing kept), and
 *  - the cheap vision model sees a character DJing on the ship (when it answers).
 * A failed check paints once more (MERCURY_SHIP_TRIES in all, counted before the painting: a queue retry never paints
 * more); still failing → given up: the app shows the empty scene (never a pasted figure). Kept in users.onboarding_json
 * 'look.ship' with the record's place and glow (the Mercury feed's author.ship).
 */
@Injectable()
export class MercuryShipService {
  private readonly log = new Logger('MercuryShip');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(QUEUE) private readonly queue: JobQueue,
    @Optional() @Inject(MERCURY_SHIP_IMAGES) private readonly painter?: ImageProvider,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
  ) {
    this.queue.register('look.ship', (p) => this.make(p));
    this.queue.register('look.mini', (p) => this.makeMini(p));
  }

  /**
   * queue the ship of a look and its home mini (`again`: the backfill — a new key so a finished job of the same look does
   * not swallow it; `only`: one of the two)
   */
  async enqueue(userId: string, origin: string, look: string, paid?: JobPayloads['look.ship']['paid'], again = false, only?: 'ship' | 'mini'): Promise<void> {
    const tail = `${userId}-${look}${again ? `-${Date.now()}` : ''}`;
    const body = { userId, origin, look, ...(paid ? { paid } : {}) };
    if (this.painter && (!only || only === 'ship')) await this.queue.enqueue('look.ship', body, { dedupeKey: `ship-${tail}` }).catch(() => undefined);
    if (!only || only === 'mini') await this.queue.enqueue('look.mini', body, { dedupeKey: `mini-${tail}` }).catch(() => undefined);
  }

  protected async row(userId: string) {
    const [u] = await this.db.write.select({ avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }

  /** change the record in one UPDATE of its key only, inside a row lock */
  protected async save(userId: string, look: string, ship: string, change: (r: MercuryShipRecord) => MercuryShipRecord): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const cur = mercuryShipRecordOf(u?.j as Record<string, unknown> | null);
      const next = change(cur && cur.of === look && SHIP_SCENES[cur.ship] ? cur : { of: look, ship, tries: 0 });
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${MERCURY_SHIP_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  protected async bytesOf(userId: string, url: string): Promise<GeneratedImage | null> {
    const data = await this.media.bytesByUrl(userId, url).catch(() => null);
    if (!data) return null;
    return { data, mime: data[0] === 0x89 ? 'image/png' : data[0] === 0xff ? 'image/jpeg' : 'image/webp' };
  }

  /** the empty scene (the sail-less ship in the night sea, nobody aboard), served by the web app */
  protected async catalogShip(ship: string): Promise<GeneratedImage | null> {
    const base = this.cfg?.WEB_ORIGIN;
    if (!base) return null;
    const res = await fetch(`${base.replace(/\/$/, '')}/planets/mercury-ship/sea/sea-${ship}.jpg`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (!res?.ok) return null;
    return { data: Buffer.from(await res.arrayBuffer()), mime: 'image/jpeg' };
  }

  /** the ship of the look worn now (nothing when another look is worn now, or it is made / given up) */
  async make(p: JobPayloads['look.ship']): Promise<void> {
    if (!this.painter) return;
    if (p.paid) costScope.tag({ kind: p.paid.kind, job: p.paid.job, paid: true });
    const u = await this.row(p.userId);
    const of = p.look ?? u?.avatarUrl;
    if (!u || !of || u.avatarUrl !== of) return;
    const j = (u.onboardingJson ?? {}) as Record<string, string>;
    const rec = mercuryShipRecordOf(j);
    if (!mercuryShipToMake(rec, of)) return;
    const ship = rec && rec.of === of && SHIP_SCENES[rec.ship] ? rec.ship : shipOfLook(p.userId, of, shipColourOf(j));
    const scene = SHIP_SCENES[ship];
    const cat = await this.catalogShip(ship);
    // their chibi of this look (the talk set), else the look itself
    const who = await this.bytesOf(p.userId, j['look.chibi'] || of);
    if (!cat || !who || !scene) {
      this.log.warn(`ship of ${p.userId}: ${!cat ? 'scene ' + ship + ' not reachable' : !who ? 'no picture of the look' : 'no scene ' + ship}`);
      return;
    }
    for (;;) {
      const r = mercuryShipRecordOf((await this.row(p.userId))?.onboardingJson as Record<string, unknown> | null);
      const cur = r && r.of === of && SHIP_SCENES[r.ship] ? r : null;
      if (cur?.url || cur?.failed) return;
      const n = cur?.tries ?? 0;
      if (n >= MERCURY_SHIP_TRIES) {
        await this.save(p.userId, of, ship, (x) => ({ ...x, failed: true }));
        this.log.warn(`ship of ${p.userId}: every try failed a check — the empty ship ${ship} is shown`);
        return;
      }
      // counted before the painting: a crash or a queue retry never paints more than MERCURY_SHIP_TRIES
      await this.save(p.userId, of, ship, (x) => ({ ...x, ship, tries: n + 1 }));
      try {
        const img = await this.painter.generate(MERCURY_SHIP_PROMPT, n, [cat, who]);
        const cut = await sceneStored(img.data);
        if (!cut) {
          this.log.warn(`ship of ${p.userId}: not a 9:16 scene (${n + 1}/${MERCURY_SHIP_TRIES})`);
          continue;
        }
        const changed = await skyChanged(cut, cat.data, scene.disc);
        const seen = changed <= SKY_CHANGED_MAX ? await lookShip(cut, this.cfg?.GEMINI_API_KEY) : null;
        if (changed > SKY_CHANGED_MAX || (seen && !seen.dj)) {
          this.log.warn(`ship of ${p.userId} on ${ship}: check failed (sky ${(changed * 100).toFixed(1)}% changed, vision ${JSON.stringify(seen)}) (${n + 1}/${MERCURY_SHIP_TRIES})`);
          continue;
        }
        // client 2026-12-06 (the record covered a DJ's face): their head top, the record kept above it (discAboveHead);
        // a head so high not even the smallest record fits above it fails the check
        const head = await shipHeadOf(cut, cat.data).catch(() => null);
        if (head !== null && !discClearsHead(scene.disc, head)) {
          this.log.warn(`ship of ${p.userId} on ${ship}: check failed (head at ${head}: no room for the record) (${n + 1}/${MERCURY_SHIP_TRIES})`);
          continue;
        }
        const m = await this.media.storeImage(p.userId, 'avatar', 'image/webp', cut, p.origin);
        // the look changed meanwhile: not kept
        const now = await this.row(p.userId);
        if (now?.avatarUrl !== of) {
          await this.media.removeByUrl(p.userId, m.url).catch(() => undefined);
          return;
        }
        await this.save(p.userId, of, ship, (x) => ({ ...x, ship, url: m.url, disc: discAboveHead(scene.disc, head), glow: scene.glow, ...(head !== null ? { head } : {}) }));
        return;
      } catch (e) {
        this.log.warn(`ship of ${p.userId} failed (${n + 1}/${MERCURY_SHIP_TRIES}): ${String(e)}`);
      }
    }
  }

  /**
   * client 2026-12-06 (the record covered a DJ's face) — admin backfill, read and measure only (no painting): the head top
   * of a member's painted scene of before, measured against its empty scene and kept in the record (MercuryShipRecord.head)
   * so the app keeps the record above it. `over`: the design's record covered their head; `still`: even placed by the head,
   * there is no room (the scene is shown, the record as high and small as it goes). Null: nothing to measure.
   */
  async measureHead(userId: string): Promise<{ ship: string; head: number | null; over: boolean; still: boolean } | null> {
    const u = await this.row(userId);
    const rec = mercuryShipRecordOf(u?.onboardingJson as Record<string, unknown> | null);
    if (!u || !rec?.url || rec.of !== u.avatarUrl || !SHIP_SCENES[rec.ship]) return null;
    const scene = SHIP_SCENES[rec.ship];
    const [pic, cat] = await Promise.all([this.bytesOf(userId, rec.url), this.catalogShip(rec.ship)]);
    if (!pic || !cat) return null;
    const head = await shipHeadOf(pic.data, cat.data).catch(() => null);
    const [, cy, d] = scene.disc;
    const over = head !== null && cy + (d / 2) * (9 / 16) > head - DISC_HEAD_GAP;
    const still = head !== null && !discClearsHead(scene.disc, head);
    if (head !== null) await this.save(userId, rec.of, rec.ship, (x) => ({ ...x, head, disc: discAboveHead(scene.disc, head) }));
    return { ship: rec.ship, head, over, still };
  }

  /** change the mini record in one UPDATE of its key only, inside a row lock */
  protected async saveMini(userId: string, look: string, ship: string, change: (r: MercuryMiniRecord) => MercuryMiniRecord): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const cur = mercuryMiniRecordOf(u?.j as Record<string, unknown> | null);
      const next = change(cur && cur.of === look && SHIP_SCENES[cur.ship] && cur.v === MERCURY_MINI_VERSION ? cur : { of: look, ship, tries: 0, v: MERCURY_MINI_VERSION });
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${MERCURY_MINI_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  /** the member's Saturn chibi of this look (cut out, alpha) — null until the figures job has made it */
  protected async chibiOf(userId: string, look: string): Promise<string | null> {
    const [u] = await this.db.write.select({ figures: users.planetFigures }).from(users).where(eq(users.id, userId));
    return figuresOf(u?.figures as FigureStore | null, look).saturnChibi ?? null;
  }

  /** a picture of the web app's public folder (the angled boats) */
  protected async publicPicture(path: string): Promise<Buffer | null> {
    const base = this.cfg?.WEB_ORIGIN;
    if (!base) return null;
    const res = await fetch(`${base.replace(/\/$/, '')}${path}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (!res?.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }

  /**
   * Client 2026-12-06 (水星のホーム, the layered minis): the home mini of the look worn now — the angled empty-booth boat of
   * their player ship, their Saturn chibi of this look placed by rule behind the booth, the boat's in-front parts over it
   * (packages/shared mercuryLayerCompose: no model, no cost). Waits for the chibi: the figures job queues this again when
   * it has made it. A failure is retried by the queue (MERCURY_MINI_TRIES counted before), then given up: the app shows the
   * empty boat. 'look.mini'.
   */
  async makeMini(p: JobPayloads['look.mini']): Promise<void> {
    const u = await this.row(p.userId);
    const of = p.look ?? u?.avatarUrl;
    if (!u || !of || u.avatarUrl !== of) return;
    const j = (u.onboardingJson ?? {}) as Record<string, string>;
    const rec = mercuryMiniRecordOf(j);
    if (!mercuryMiniToMake(rec, of)) return;
    const chibiUrl = await this.chibiOf(p.userId, of);
    if (!chibiUrl) return;
    const ship = mercuryShipViewOf(p.userId, of, j).ship;
    const layer = layerOf(ship);
    if (!layer) return;
    const n = rec && rec.of === of && rec.v === MERCURY_MINI_VERSION ? (rec.tries ?? 0) : 0;
    await this.saveMini(p.userId, of, ship, (x) => ({ ...x, ship, tries: n + 1 }));
    try {
      const [boatBytes, who] = await Promise.all([this.publicPicture(layer.boat), this.bytesOf(p.userId, chibiUrl)]);
      if (!boatBytes || !who) throw new Error(!boatBytes ? `boat ${ship} not reachable` : 'chibi not readable');
      const out = await composeLayered(boatBytes, who.data, ship, layer);
      if (!out) throw new Error('no character in the chibi picture');
      const m = await this.media.storeImage(p.userId, 'avatar', 'image/webp', out, p.origin);
      const now = await this.row(p.userId);
      if (now?.avatarUrl !== of) {
        await this.media.removeByUrl(p.userId, m.url).catch(() => undefined);
        return;
      }
      await this.saveMini(p.userId, of, ship, (x) => ({ ...x, ship, url: m.url }));
    } catch (e) {
      this.log.warn(`mini of ${p.userId} on ${ship} failed (${n + 1}/${MERCURY_MINI_TRIES}): ${String(e)}`);
      if (n + 1 >= MERCURY_MINI_TRIES) {
        await this.saveMini(p.userId, of, ship, (x) => ({ ...x, failed: true }));
        return;
      }
      throw e;
    }
  }
}

/** decode, compose (packages/shared mercuryLayerCompose) and size a layered mini for storing */
export async function composeLayered(boatBytes: Buffer, chibiBytes: Buffer, ship: string, layer: NonNullable<ReturnType<typeof layerOf>>): Promise<Buffer | null> {
  const raw = async (b: Buffer, size?: number) => {
    let im = sharp(b).ensureAlpha();
    if (size) im = im.resize(size, size, { fit: 'fill' });
    const { data, info } = await im.raw().toBuffer({ resolveWithObject: true });
    return { w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
  };
  const r = composeMini(await raw(boatBytes, 1024), await raw(chibiBytes), layer.rig, shipSceneOf(ship).glow);
  if (!r) return null;
  return sharp(Buffer.from(r.out.data), { raw: { width: r.out.w, height: r.out.h, channels: 4 } })
    .resize(MERCURY_MINI_STORED[0], MERCURY_MINI_STORED[1])
    .webp({ quality: 86, alphaQuality: 90 })
    .toBuffer();
}
