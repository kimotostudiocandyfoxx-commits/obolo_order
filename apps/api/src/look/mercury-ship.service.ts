import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { MERCURY_SHIP_PROMPT, type GeneratedImage, type ImageProvider } from '@obolo/ai';
import { MERCURY_SHIP_KEY, MERCURY_SHIP_TRIES, SHIP_SCENES, mercuryShipRecordOf, mercuryShipToMake, shipOfLook, type MercuryShipRecord } from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { MERCURY_SHIP_IMAGES, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { costScope } from '../wallet/cost-scope';
import { lookShip, sceneStored, skyChanged } from './mercury-ship';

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
  }

  /** queue the ship of a look (`again`: the backfill — a new key so a finished job of the same look does not swallow it) */
  async enqueue(userId: string, origin: string, look: string, paid?: JobPayloads['look.ship']['paid'], again = false): Promise<void> {
    if (!this.painter) return;
    const key = `ship-${userId}-${look}${again ? `-${Date.now()}` : ''}`;
    await this.queue.enqueue('look.ship', { userId, origin, look, ...(paid ? { paid } : {}) }, { dedupeKey: key }).catch(() => undefined);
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
      const next = change(cur && cur.of === look ? cur : { of: look, ship, tries: 0 });
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${MERCURY_SHIP_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  private async bytesOf(userId: string, url: string): Promise<GeneratedImage | null> {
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
    const ship = rec && rec.of === of ? rec.ship : shipOfLook(p.userId, of);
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
      const cur = r && r.of === of ? r : null;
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
        const m = await this.media.storeImage(p.userId, 'avatar', 'image/webp', cut, p.origin);
        // the look changed meanwhile: not kept
        const now = await this.row(p.userId);
        if (now?.avatarUrl !== of) {
          await this.media.removeByUrl(p.userId, m.url).catch(() => undefined);
          return;
        }
        await this.save(p.userId, of, ship, (x) => ({ ...x, ship, url: m.url, disc: scene.disc, glow: scene.glow }));
        return;
      } catch (e) {
        this.log.warn(`ship of ${p.userId} failed (${n + 1}/${MERCURY_SHIP_TRIES}): ${String(e)}`);
      }
    }
  }
}
