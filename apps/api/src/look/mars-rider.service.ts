import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { marsRiderPrompt, type BackgroundRemover, type GeneratedImage, type ImageProvider } from '@obolo/ai';
import { DAY2_COLOUR_KEY, MARS_RIDER_KEY, MARS_RIDER_TRIES, marsColourOf, marsRiderRecordOf, marsRiderToMake, type MarsRiderRecord } from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { CUTOUT_MODEL, MARS_RIDER_IMAGES, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { costScope } from '../wallet/cost-scope';
import { colourOfLook, lookRider, riderPasses, riderStored, riderWithDisc } from './mars-rider';

/**
 * Client 2026-12-06 (火星を GPT-Image-2.5 Sunburst で一から): a member's Mars rider for the look worn now — them (their
 * look's standee as the one reference, never the chibi) near-realistic on a thin semi-transparent disc glowing in their
 * member colour, seen from below (marsRiderPrompt), on GPT-Image-2.5 Sunburst at medium quality (MARS_RIDER_IMAGES).
 * The colour: their day-2 pick (d2.f_d03_colour); for おまかせ / none, the one nearest their look's main hue — kept in the
 * record (the glow colour the app uses). Cut by the background-removal model, the disc's rim and glass put back from the
 * painting (riderWithDisc), checked (a clean cut; one person standing on the disc, the same person as the look) — one
 * repaint (MARS_RIDER_TRIES, counted before the painting), then given up: the app shows an empty glowing disc of their
 * colour (never a pasted figure, never another person). 'look.rider', made with the profile look (its making's cost).
 * It replaced the phase-2 'look.ufo' (the klein UFO).
 */
@Injectable()
export class MarsRiderService {
  private readonly log = new Logger('MarsRider');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(QUEUE) private readonly queue: JobQueue,
    @Optional() @Inject(MARS_RIDER_IMAGES) private readonly painter?: ImageProvider,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
    @Optional() @Inject(CUTOUT_MODEL) private readonly cutModel?: BackgroundRemover | null,
  ) {
    this.queue.register('look.rider', (p) => this.make(p));
  }

  /** queue the rider of a look (`again`: the backfill — a new key so a finished job of the same look does not swallow it) */
  async enqueue(userId: string, origin: string, look: string, paid?: JobPayloads['look.rider']['paid'], again = false): Promise<void> {
    if (!this.painter || !this.cutModel) return;
    const tail = `${userId}-${look}${again ? `-${Date.now()}` : ''}`;
    await this.queue.enqueue('look.rider', { userId, origin, look, ...(paid ? { paid } : {}) }, { dedupeKey: `rider-${tail}` }).catch(() => undefined);
  }

  protected async row(userId: string) {
    const [u] = await this.db.write.select({ avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }

  /** change the record in one UPDATE of its key only, inside a row lock */
  protected async save(userId: string, look: string, colour: string, change: (r: MarsRiderRecord) => MarsRiderRecord): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const cur = marsRiderRecordOf(u?.j as Record<string, unknown> | null);
      const next = change(cur && cur.of === look && cur.colour === colour ? cur : { of: look, colour, tries: 0 });
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${MARS_RIDER_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  protected async bytesOf(userId: string, url: string): Promise<GeneratedImage | null> {
    const data = await this.media.bytesByUrl(userId, url).catch(() => null);
    if (!data) return null;
    return { data, mime: data[0] === 0x89 ? 'image/png' : data[0] === 0xff ? 'image/jpeg' : 'image/webp' };
  }

  async make(p: JobPayloads['look.rider']): Promise<void> {
    if (!this.painter || !this.cutModel) return;
    if (p.paid) costScope.tag({ kind: p.paid.kind, job: p.paid.job, paid: true });
    const u = await this.row(p.userId);
    const of = p.look ?? u?.avatarUrl;
    if (!u || !of || u.avatarUrl !== of) return;
    const j = (u.onboardingJson ?? {}) as Record<string, string>;
    // their look's standee of this look (the full body), else the look itself — never the chibi
    const who = await this.bytesOf(p.userId, (j['look.standee.of'] === of && j['look.standee']) || of);
    if (!who) {
      this.log.warn(`rider of ${p.userId}: no picture of the look`);
      return;
    }
    const rec = marsRiderRecordOf(j);
    const measured = rec && rec.of === of ? rec.colour : await colourOfLook(who.data).catch(() => null);
    const colour = marsColourOf({ colour: j[DAY2_COLOUR_KEY], measured, id: p.userId });
    if (!marsRiderToMake(rec, of, colour)) return;
    const ref: GeneratedImage = who;
    for (;;) {
      const r = marsRiderRecordOf((await this.row(p.userId))?.onboardingJson as Record<string, unknown> | null);
      const cur = r && r.of === of && r.colour === colour ? r : null;
      if (cur?.url || cur?.failed) return;
      const n = cur?.tries ?? 0;
      if (n >= MARS_RIDER_TRIES) {
        await this.save(p.userId, of, colour, (x) => ({ ...x, failed: true }));
        this.log.warn(`rider of ${p.userId}: every try failed a check — the empty ${colour} disc is shown`);
        return;
      }
      // counted before the painting: a crash or a queue retry never paints more than MARS_RIDER_TRIES
      await this.save(p.userId, of, colour, (x) => ({ ...x, tries: n + 1 }));
      try {
        const img = await this.painter.generate(marsRiderPrompt(colour), n, [ref]);
        const cut = await this.cutModel.remove(img);
        const kept = await riderStored(await riderWithDisc(img.data, cut.data));
        const seen = kept ? await lookRider(kept, this.cfg?.GEMINI_API_KEY, who.data) : null;
        if (!kept || !riderPasses(seen)) {
          this.log.warn(`rider of ${p.userId} (${colour}): check failed (${kept ? 'vision ' + JSON.stringify(seen) : 'not a clean cut'}) (${n + 1}/${MARS_RIDER_TRIES})`);
          continue;
        }
        const m = await this.media.storeImage(p.userId, 'avatar', 'image/webp', kept, p.origin);
        const now = await this.row(p.userId);
        if (now?.avatarUrl !== of) {
          await this.media.removeByUrl(p.userId, m.url).catch(() => undefined);
          return;
        }
        await this.save(p.userId, of, colour, (x) => ({ ...x, url: m.url }));
        return;
      } catch (e) {
        this.log.warn(`rider of ${p.userId} failed (${n + 1}/${MARS_RIDER_TRIES}): ${String(e)}`);
      }
    }
  }
}
