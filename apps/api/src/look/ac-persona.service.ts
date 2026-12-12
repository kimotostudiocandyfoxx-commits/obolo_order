import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { acPersonaPrompt, type BackgroundRemover, type GeneratedImage, type ImageProvider, type LlmProvider } from '@obolo/ai';
import {
  AC_PERSONA_KEY,
  AC_PERSONA_SWITCH_KEY,
  AC_PERSONA_TRIES,
  AC_CHOSEN_KEY,
  BATI_TOUCH_PLANET_KEY,
  DAY2_COLOUR_KEY,
  acLooksOf,
  acPersonaType,
  type AcPersonaType,
  acPersonaOn,
  acPersonaRecordOf,
  acPersonaToMake,
  acPersonaTypeOf,
  type AcPersonaRecord,
} from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { AC_PERSONA_IMAGES, CUTOUT_MODEL, LLM, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { isTester } from '../users/tester';
import { costScope } from '../wallet/cost-scope';
import { keyBackground } from '../media/keying';
import { acStandOfCut, acStyleRefs, paintAcPersonaPose } from './ac-persona';
import { colourOfLook } from './mars-rider';

/**
 * Client 2026-12-12 (AC art, step 3; decision A): a member's AC persona for the look worn now — the standing pose, then
 * the flying pose (the standing one as its outfit reference) — on GPT-Image-2.5 Sunburst (AC_PERSONA_IMAGES), cut out,
 * the palm found (the cheap vision model, the silhouette as the fallback), kept as WebP in the member's media, recorded
 * under `look.acPersona` (acPersonaRecordOf). Each pose AC_PERSONA_TRIES paintings at most (counted before each); the
 * standing pose given up = no persona (the app keeps their look), the flying one given up = flyers use the standing
 * picture. Behind the switch (AC_PERSONA=on, or a tester's own 〔ACペルソナ〕); 'look.persona', made with the profile look
 * (its making's cost — NOT priced into the look change yet: the client decides).
 */
@Injectable()
export class AcPersonaService {
  private readonly log = new Logger('AcPersona');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(QUEUE) private readonly queue: JobQueue,
    @Optional() @Inject(AC_PERSONA_IMAGES) private readonly painter?: ImageProvider,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
    @Optional() @Inject(CUTOUT_MODEL) private readonly cutModel?: BackgroundRemover | null,
    @Optional() @Inject(LLM) private readonly llm?: LlmProvider,
  ) {
    this.queue.register('look.persona', (p) => this.make(p));
  }

  /** is the persona on for this member? (the server's switch, or a tester's own) */
  on(u: { id: string; email: string; onboardingJson: unknown } | null | undefined): boolean {
    if (!u) return false;
    const flag = ((u.onboardingJson ?? {}) as Record<string, unknown>)[AC_PERSONA_SWITCH_KEY];
    return acPersonaOn({ tester: isTester(u), flag: typeof flag === 'string' ? flag : null }, this.cfg?.AC_PERSONA);
  }

  /** the own-look gacha paints the planet's AC types (generation 'ac') for this member */
  gachaOn(u: { id: string; email: string; onboardingJson: unknown } | null | undefined): boolean {
    return !!this.painter && !!this.cutModel && this.on(u);
  }

  /**
   * one AC gacha look: the type's standing persona, from the photo (never stored) or the member's words, on the flat key
   * colour of the gacha's cut (LookStepsService.gacha keys and cuts it like its other looks); the cost: the pull's
   */
  async gachaPaint(o: { type: AcPersonaType; photo?: GeneratedImage; wish: string; key: string; variant: number }): Promise<GeneratedImage> {
    if (!this.painter) throw new Error('no AC painter');
    const prompt = acPersonaPrompt(o.type.outfit, 'stand', { background: keyBackground(o.key), ...(o.photo ? {} : { wish: o.wish }) });
    return this.painter.generate(prompt, o.variant, [...(o.photo ? [o.photo] : []), ...acStyleRefs()]);
  }

  /** queue the persona of a look (`again`: a tester's 〔作りなおす〕 — a new key so a finished job does not swallow it) */
  async enqueue(userId: string, origin: string, look: string, paid?: JobPayloads['look.persona']['paid'], again = false): Promise<void> {
    if (!this.painter || !this.cutModel) return;
    const tail = `${userId}-${look}${again ? `-${Date.now()}` : ''}`;
    await this.queue.enqueue('look.persona', { userId, origin, look, ...(paid ? { paid } : {}) }, { dedupeKey: `persona-${tail}` }).catch(() => undefined);
  }

  protected async row(userId: string) {
    const [u] = await this.db.write.select({ id: users.id, email: users.email, avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }

  /** change the record in one UPDATE of its key only, inside a row lock */
  protected async save(userId: string, look: string, type: AcPersonaRecord['type'], change: (r: AcPersonaRecord) => AcPersonaRecord): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const cur = acPersonaRecordOf(u?.j as Record<string, unknown> | null);
      const next = change(cur && cur.of === look ? cur : { of: look, type, tries: {} });
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${AC_PERSONA_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  /** a tester's 〔作りなおす〕: forget this look's persona (its pictures removed) and paint it again */
  async forget(userId: string): Promise<void> {
    const u = await this.row(userId);
    const r = acPersonaRecordOf(u?.onboardingJson as Record<string, unknown> | null);
    for (const p of [r?.stand, r?.fly]) if (p?.url) await this.media.removeByUrl(userId, p.url).catch(() => undefined);
    await this.db.write
      .update(users)
      .set({ onboardingJson: sql`coalesce(${users.onboardingJson}, '{}'::jsonb) - ${AC_PERSONA_KEY}`, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  protected async bytesOf(userId: string, url: string): Promise<GeneratedImage | null> {
    const data = await this.media.bytesByUrl(userId, url).catch(() => null);
    if (!data) return null;
    return { data, mime: data[0] === 0x89 ? 'image/png' : data[0] === 0xff ? 'image/jpeg' : 'image/webp' };
  }

  async make(p: JobPayloads['look.persona']): Promise<void> {
    if (!this.painter || !this.cutModel) return;
    if (p.paid) costScope.tag({ kind: p.paid.kind, job: p.paid.job, paid: true });
    const u = await this.row(p.userId);
    const of = p.look ?? u?.avatarUrl;
    if (!u || !of || u.avatarUrl !== of || !this.on(u)) return;
    const j = (u.onboardingJson ?? {}) as Record<string, string>;
    // the look's standee (the full body) of this look, else the look itself
    const look = await this.bytesOf(p.userId, (j['look.standee.of'] === of && j['look.standee']) || of);
    if (!look) {
      this.log.warn(`persona of ${p.userId}: no picture of the look`);
      return;
    }
    const known = acPersonaRecordOf(j);
    const colour = j[DAY2_COLOUR_KEY] && j[DAY2_COLOUR_KEY] !== 'omakase' ? j[DAY2_COLOUR_KEY] : await colourOfLook(look.data).catch(() => null);
    // the AC gacha's pick (ac.type, set when it became the round's base) or its look itself; else the colour on the planet
    const fromGacha = acLooksOf(j)[of];
    const chosen = fromGacha ?? (j[AC_CHOSEN_KEY] && acPersonaType(j[AC_CHOSEN_KEY]) ? j[AC_CHOSEN_KEY] : undefined);
    const type = known && known.of === of ? known.type : acPersonaTypeOf({ colour, id: p.userId, planet: j[BATI_TOUCH_PLANET_KEY], chosen });
    const perceive = this.llm?.perceive ? (i: { mime: string; data: Buffer }, q: string) => this.llm!.perceive!(i, q) : undefined;
    for (;;) {
      const now = await this.row(p.userId);
      if (now?.avatarUrl !== of) return;
      const rec = acPersonaRecordOf(now.onboardingJson as Record<string, unknown> | null);
      const pose = acPersonaToMake(rec && rec.of === of ? rec : null, of);
      if (!pose) {
        if (rec && rec.of === of && !rec.stand && !rec.failed) await this.save(p.userId, of, type, (x) => ({ ...x, failed: true }));
        return;
      }
      const n = (rec && rec.of === of ? rec.tries?.[pose] : 0) ?? 0;
      // counted before the painting: a crash or a queue retry never paints more than AC_PERSONA_TRIES per pose
      await this.save(p.userId, of, type, (x) => ({ ...x, tries: { ...x.tries, [pose]: n + 1 } }));
      try {
        const standing = pose === 'fly' && rec?.stand ? await this.bytesOf(p.userId, rec.stand.url) : null;
        // the AC gacha's own look IS the standing persona (nothing painted again): only checked, trimmed, the palm found
        const r = pose === 'stand' && fromGacha && n === 0 ? await acStandOfCut(look.data, perceive) : await paintAcPersonaPose({ painter: this.painter, cutter: this.cutModel, look, type, pose, standing: standing ?? undefined, variant: n, perceive });
        if ('failed' in r) {
          this.log.warn(`persona ${pose} of ${p.userId} (${type}): ${r.failed} (${n + 1}/${AC_PERSONA_TRIES})`);
          if (n + 1 >= AC_PERSONA_TRIES && pose === 'stand') await this.save(p.userId, of, type, (x) => ({ ...x, failed: true }));
          continue;
        }
        const m = await this.media.storeImage(p.userId, 'avatar', 'image/webp', r.webp, p.origin);
        const still = await this.row(p.userId);
        if (still?.avatarUrl !== of) {
          await this.media.removeByUrl(p.userId, m.url).catch(() => undefined);
          return;
        }
        await this.save(p.userId, of, type, (x) => ({ ...x, [pose]: { url: m.url, aspect: r.aspect, palm: r.palm } }));
      } catch (e) {
        this.log.warn(`persona ${pose} of ${p.userId} failed (${n + 1}/${AC_PERSONA_TRIES}): ${String(e)}`);
        if (n + 1 >= AC_PERSONA_TRIES && pose === 'stand') await this.save(p.userId, of, type, (x) => ({ ...x, failed: true }));
      }
    }
  }
}
