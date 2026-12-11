import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { halfArtPrompt, halfMangaFallback, halfMangaPagePrompt, halfMangaSystem, readHalfManga, type GeneratedImage, type ImageProvider, type LlmProvider } from '@obolo/ai';
import {
  canLearnHalf,
  HALF_MANA,
  type HalfAnimateBody,
  HALF_MANGA_PAGES,
  HALF_TRIAL_STEP,
  HALF_TRIALS,
  type HalfArtBody,
  type HalfArtView,
  type HalfBookBody,
  type HalfBookPage,
  type HalfBookView,
  type HalfCutsBody,
  type HalfTrial,
  type JobView,
  type MakeConfirm,
  type MakeKind,
} from '@obolo/shared';
import { randomUUID } from 'node:crypto';
import { livePrice } from '../wallet/price-book';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { IMAGES, MARS_RIDER_IMAGES, NOVEL_LLM } from '../infra/tokens';
import { JobsService } from '../jobs/jobs.service';
import { MediaService } from '../media/media.service';
import { MvService } from '../mv/mv.service';
import { LedgerService } from '../wallet/ledger.service';
import { isTester } from '../users/tester';
import { HALF_KEY, readHalfJson } from './half.service';
import { HALF_MADE_KEY, readHalfMade, releaseHalfTrial } from './half-made';

export { HALF_MADE_KEY, readHalfMade } from './half-made';

const WHY: Record<string, [HttpStatus, string]> = {
  not_member: [HttpStatus.FORBIDDEN, 'ORDER_REQUIRED'],
  not_born: [HttpStatus.CONFLICT, 'HALF_NOT_BORN'],
  order: [HttpStatus.CONFLICT, 'HALF_ORDER'],
  wait: [HttpStatus.CONFLICT, 'HALF_WAIT'],
  done: [HttpStatus.CONFLICT, 'HALF_DONE'],
};

/**
 * 半月編 H2 (story P06, M-R494 / M-R498): the tutorial's 中級 art (HALF-S003), movie (HALF-S005) and book (HALF-S007).
 * Made only while that magic's step is open (canLearnHalf, the server's clock) and once each (half_made: no 作り直す,
 * M-R498). Client 2026-12-11 (correction): they use mana as usual, at the script's estimates (HALF_MANA; the movie's own
 * MV at the live 'mv' price) — charged before the making, given back with the once-key when the making fails.
 * Testers (the review page) may make them any time (charged the same).
 */
@Injectable()
export class HalfMakeService {
  private readonly log = new Logger('HalfMake');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    private readonly mv: MvService,
    private readonly jobs: JobsService,
    private readonly ledger: LedgerService,
    @Optional() @Inject(MARS_RIDER_IMAGES) private readonly sunburst?: ImageProvider,
    @Optional() @Inject(IMAGES) private readonly cheap?: ImageProvider,
    @Optional() @Inject(NOVEL_LLM) private readonly llm?: LlmProvider,
  ) {}

  /** take a trial (refused when its step is not open or it was made); the release gives it back on a failure */
  async claim(userId: string, trial: HalfTrial, now = new Date()): Promise<() => Promise<void>> {
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt))).for('update');
      if (!u) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Account not found');
      const made = readHalfMade(u.onboardingJson?.[HALF_MADE_KEY]);
      if (made.includes(trial)) throw apiError(HttpStatus.CONFLICT, 'HALF_MADE', 'この中級は、1回だけ');
      if (!isTester(u)) {
        const h = readHalfJson(u.onboardingJson?.[HALF_KEY]);
        const ok = canLearnHalf({ orderedAt: u.orderedAt, rank: u.rank, halfStep: u.halfStep, halfNextAt: u.halfNextAt, born: h.born }, HALF_TRIAL_STEP[trial], now);
        if (!ok.ok) {
          const [status, code] = WHY[ok.why];
          throw apiError(status, code, `Half trial ${trial}: ${ok.why}`);
        }
      }
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${HALF_MADE_KEY}]::text[], to_jsonb(${JSON.stringify([...made, trial])}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
    return async () => {
      await releaseHalfTrial(this.db, userId, trial).catch((e) => this.log.error(`half trial ${trial} not given back for ${userId}: ${String(e)}`));
    };
  }

  /** the once-key, then the mana (refused for lack of it: the key is given back); one release gives both back */
  private async begin(userId: string, trial: HalfTrial, kind: MakeKind, price?: number, refId?: string): Promise<() => Promise<void>> {
    const release = await this.claim(userId, trial);
    try {
      const fee = await this.ledger.charge(this.db, userId, kind, refId, { required: false, ...(price != null ? { price } : {}) });
      return async () => {
        await fee.refund().catch((e) => this.log.error(`half ${trial} refund failed for ${userId}: ${String(e)}`));
        await release();
      };
    } catch (e) {
      await release();
      throw e;
    }
  }

  /** the member's space look (their picture, the reference of the 中級 art) */
  private async me(userId: string): Promise<GeneratedImage | null> {
    const [u] = await this.db.read.select({ pic: users.puniPicUrl, avatar: users.avatarUrl }).from(users).where(eq(users.id, userId));
    const url = u?.pic ?? u?.avatar ?? null;
    const data = url ? await this.media.bytesByUrl(userId, url).catch(() => null) : null;
    return data ? { data, mime: 'image/png' } : null;
  }

  /** HALF-S003: the place and the angle, painted once on Sunburst with the member (and their {bati2}) as reference */
  async art(userId: string, body: HalfArtBody & { bati2Image?: string | null }, origin: string): Promise<HalfArtView> {
    if (!this.sunburst) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'NO_PAINTER', 'The 中級 painter is not set up');
    const release = await this.begin(userId, 'art', 'jacketArt', HALF_MANA.art);
    try {
      const refs: GeneratedImage[] = [];
      const me = await this.me(userId);
      if (me) refs.push(me);
      // {bati2}'s own picture, only one of the member's own files (never a URL from elsewhere)
      const b2 = body.bati2Image ? await this.media.bytesByUrl(userId, body.bati2Image).catch(() => null) : null;
      if (b2) refs.push({ data: b2, mime: 'image/png' });
      const img = await this.sunburst.generate(halfArtPrompt(body.place, body.angle, !!b2), undefined, refs);
      const m = await this.media.storeImage(userId, 'image', img.mime || 'image/png', img.data, origin);
      return { url: m.url, place: body.place, angle: body.angle };
    } catch (e) {
      await release();
      throw e;
    }
  }

  /**
   * the background makings (the movie's MV, its cuts): charged with a yes of the server's own (MakeConfirm at the price
   * charged), so the job runner can give the very mana back (refundYes) and the once-key with it (`half`) when the job
   * fails for good — the member may then make it again (client 2026-12-11: no lost mana, no lost slot)
   */
  private async beginJob(userId: string, trial: HalfTrial, kind: MakeKind, refId: string, price?: number): Promise<{ confirm: MakeConfirm; release: () => Promise<void> }> {
    const release = await this.claim(userId, trial);
    try {
      const confirm: MakeConfirm = { id: randomUUID(), price: price ?? (await livePrice(kind)) };
      const fee = await this.ledger.charge(this.db, userId, kind, refId, { confirm, price: confirm.price });
      return {
        confirm,
        release: async () => {
          await fee.refund().catch((e) => this.log.error(`half ${trial} refund failed for ${userId}: ${String(e)}`));
          await release();
        },
      };
    } catch (e) {
      await release();
      throw e;
    }
  }

  /** HALF-S005 (first half): the 中級 song's MV, the usual way — the live 'mv' price */
  async movie(userId: string, songId: string, origin: string): Promise<{ mvId: string; job: JobView }> {
    const { confirm, release } = await this.beginJob(userId, 'movie', 'mv', songId);
    try {
      const p = await this.mv.create(userId, songId);
      const job = await this.jobs.create(userId, 'mv-story', { mvId: p.id, mood: '', origin, confirm, pay: 'mv', half: 'movie' });
      return { mvId: p.id, job };
    } catch (e) {
      await release();
      throw e;
    }
  }

  /** HALF-S005 (second half): one or two cuts again on Sunburst with their angles, then the MV again — HALF_MANA a cut */
  async cuts(userId: string, mvId: string, body: HalfCutsBody, origin: string): Promise<JobView> {
    await this.mv.get(userId, mvId); // yours?
    // M-D001: this is the 中級アート魔法 (the cut painted at the 中級 quality) — charged as art
    const { confirm, release } = await this.beginJob(userId, 'cuts', 'jacketArt', mvId, HALF_MANA.cutEach * body.scenes.length);
    try {
      return await this.jobs.create(userId, 'mv-edit', { mvId, origin, mode: 'half', scenes: body.scenes, angles: body.angles, confirm, pay: 'jacketArt', half: 'cuts' });
    } catch (e) {
      await release();
      throw e;
    }
  }

  /**
   * M-D001 (client 2026-12-11): the 中級ムービー魔法 — the cut just painted with the 中級アート魔法 turned into ~5 s of real
   * film (Runware image-to-video), in its place in the MV — HALF_MANA.animate, once; given back with the key on a failure
   */
  async animate(userId: string, mvId: string, body: HalfAnimateBody, origin: string): Promise<JobView> {
    await this.mv.get(userId, mvId); // yours?
    const { confirm, release } = await this.beginJob(userId, 'animate', 'mv', mvId, HALF_MANA.animate);
    try {
      return await this.jobs.create(userId, 'mv-edit', { mvId, origin, mode: 'animate', scenes: [body.scene], confirm, pay: 'mv', half: 'animate' });
    } catch (e) {
      await release();
      throw e;
    }
  }

  /** HALF-S007: the manga pages added before / after the MV — the words written, the pages painted (cheap model) */
  async book(userId: string, body: HalfBookBody, origin: string): Promise<HalfBookView> {
    if (!this.cheap) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'NO_PAINTER', 'The painter is not set up');
    const release = await this.begin(userId, 'book', 'story', HALF_MANA.book);
    try {
      const n = HALF_MANGA_PAGES.min + (body.said.length > 60 ? 1 : 0);
      let plan = null as ReturnType<typeof readHalfManga>;
      if (this.llm) {
        const raw = await this.llm
          .chat({ system: halfMangaSystem(body.side, n), history: [{ role: 'user', text: JSON.stringify({ said: body.said, mv: body.context.slice(0, 8) }) }], json: true, temperature: 0.8, maxOutputTokens: 900 })
          .catch(() => '');
        plan = readHalfManga(raw, HALF_MANGA_PAGES.max);
      }
      const pages = plan ?? halfMangaFallback(body.side, body.said, n);
      const out: HalfBookPage[] = [];
      for (const p of pages) {
        const prompt = halfMangaPagePrompt(p.scene);
        const img = await this.cheap.generate(prompt).catch((e: unknown) => {
          this.log.warn(`half manga page: ${(e as Error).message}`);
          return null;
        });
        if (!img) continue;
        const m = await this.media.storeImage(userId, 'image', img.mime || 'image/png', img.data, origin);
        out.push({ kind: 'manga', image: m.url, caption: p.caption || undefined, bubbles: p.bubbles, sfx: p.sfx || undefined, prompt });
      }
      if (!out.length) throw apiError(HttpStatus.BAD_GATEWAY, 'NOTHING_PAINTED', 'The pages could not be painted');
      return { pages: out };
    } catch (e) {
      await release();
      throw e;
    }
  }

  /** HALF-S007 〔1ページだけ中級にする〕: that page once more, on Sunburst */
  async bookPage(userId: string, prompt: string, origin: string): Promise<{ url: string }> {
    if (!this.sunburst) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'NO_PAINTER', 'The 中級 painter is not set up');
    const release = await this.begin(userId, 'bookpage', 'jacketArt', HALF_MANA.bookpage);
    try {
      const me = await this.me(userId);
      const img = await this.sunburst.generate(`${prompt} Painted at a higher finish: detailed, rich light.`, undefined, me ? [me] : []);
      const m = await this.media.storeImage(userId, 'image', img.mime || 'image/png', img.data, origin);
      return { url: m.url };
    } catch (e) {
      await release();
      throw e;
    }
  }
}
