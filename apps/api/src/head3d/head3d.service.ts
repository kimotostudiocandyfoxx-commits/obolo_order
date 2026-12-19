import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { BackgroundRemover, GeneratedImage, ImageProvider, LlmProvider } from '@obolo/ai';
import { p7RecordOf } from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { CUTOUT_MODEL, HEAD3D_IMAGES, LLM, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { isTester } from '../users/tester';
import { CommandTierDeriver, type TierDeriver } from './deriver';
import { Head3dPipeline } from './pipeline';
import { HEAD3D_GRACE_MS, HEAD3D_KEY, head3dRecordOf, type Head3dRecord } from './record';
import { RunwareTripo, type TripoMaker } from './tripo';
import { eyeMeasure, skinRef } from './eyes';
import { Persona7Service } from '../look/persona7.service';

/**
 * The member's 3D head (design/spec/user-head-pipeline.md; owner OK 2026-12-19; e2e test on 15 fictional people). A
 * queue job after a confirmed look: the member's PAINTED head (Persona v7 front, else the worn look painted without a
 * photo) → chibi views → Tripo R master → R / M / S tiers → stored under head3d/<shard>/<user>/<v>/ → `look.head3d`.
 *
 * SKELETON BEHIND A FLAG: HEAD3D=off (default) does nothing; HEAD3D=testers only for testers' own accounts. Not for real
 * members until the owner says so (RULEBOOK R-BASE-05). The job image needs the tier tools (HEAD3D_TOOLS, HEAD3D_SCRIPT).
 * TODO before real members (spec §11): mesh cleanup + QA gates in the job (qa_head, ghost face, eye measure → fit), the
 * head cards renderer, the final look check on renders, the admin flag list, old versions removed 7 days after a new one,
 * the viewer-relation filter of head URLs (docs: spec §8 "TODO: who may see a head").
 */
@Injectable()
export class Head3dService {
  private readonly log = new Logger('Head3d');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(QUEUE) private readonly queue: JobQueue,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
    @Optional() @Inject(HEAD3D_IMAGES) private readonly painter?: ImageProvider | null,
    @Optional() @Inject(CUTOUT_MODEL) private readonly cutter?: BackgroundRemover | null,
    @Optional() @Inject(LLM) private readonly llm?: LlmProvider,
    /** its local face finder (YuNet/SFace on our server) measures the eyes of the clean front view: the neck line */
    @Optional() private readonly p7?: Persona7Service,
  ) {
    this.queue.register('look.head3d', (p) => this.make(p));
  }

  /** only testers' own accounts, and only with HEAD3D=testers (never real members in this build) */
  on(u: { id: string; email: string } | null | undefined): boolean {
    return !!u && this.cfg?.HEAD3D === 'testers' && isTester(u);
  }

  async enqueue(userId: string, origin: string, look: string): Promise<void> {
    if (!this.painter || !this.cutter) return;
    await this.queue.enqueue('look.head3d', { userId, origin, look }, { dedupeKey: `head3d-${userId}-${look}` }).catch(() => undefined);
  }

  /** the pipeline's outside parts (tests replace this) */
  protected deps(): { tripo: TripoMaker; deriver: TierDeriver; chibiStyle: GeneratedImage } | null {
    const key = this.cfg?.LOOK_RUNWARE_KEY;
    const tools = this.cfg?.HEAD3D_TOOLS;
    const script = this.cfg?.HEAD3D_SCRIPT;
    if (!key || !tools || !script) return null;
    return { tripo: new RunwareTripo(key), deriver: new CommandTierDeriver(script, tools), chibiStyle: { data: readFileSync(join(__dirname, '../../assets/head3d/chibi-style.webp')), mime: 'image/webp' } };
  }

  protected async row(userId: string) {
    const [u] = await this.db.write.select({ id: users.id, email: users.email, avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }

  protected async save(userId: string, rec: Head3dRecord): Promise<void> {
    await this.db.write
      .update(users)
      .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${HEAD3D_KEY}]::text[], to_jsonb(${JSON.stringify(rec)}::text), true)`, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  /** the member's painted head: Persona v7's front (painted from the photo, which is gone), else the worn look */
  protected sourceOf(j: Record<string, unknown>, look: string): string {
    return p7RecordOf(j)?.heads?.f ?? look;
  }

  async make(p: JobPayloads['look.head3d']): Promise<void> {
    const u = await this.row(p.userId);
    if (!u || !this.on(u) || !this.painter || !this.cutter) return;
    if (u.avatarUrl !== p.look) return; // a look taken off before the job ran: nothing
    const j = (u.onboardingJson ?? {}) as Record<string, unknown>;
    const had = head3dRecordOf(j);
    if (had?.prev && Date.parse(had.prev.until) < Date.now()) {
      await this.media.removeHead3d(p.userId, had.prev.v).catch(() => 0);
      delete had.prev;
      await this.save(p.userId, had);
    }
    if (had && had.look === p.look && (had.status === 'ready' || had.status === 'flagged')) return; // never pay twice for one look
    const deps = this.deps();
    if (!deps) return this.log.warn('head3d: no tools in this image (HEAD3D_TOOLS / HEAD3D_SCRIPT / key)');
    const data = await this.media.bytesByUrl(p.userId, this.sourceOf(j, p.look)).catch(() => null);
    if (!data) return this.log.warn(`head3d ${p.userId.slice(0, 8)}: no painted head`);
    const spent = had && had.look === p.look ? had.yen : 0;
    const v = randomBytes(9).toString('base64url');
    await this.save(p.userId, { v, look: p.look, status: 'making', tries: had?.look === p.look ? had.tries : {}, yen: spent });
    const faces = this.p7?.faces;
    const pipe = new Head3dPipeline({ painter: this.painter, cutter: this.cutter, critic: this.llm, ...deps, ...(faces ? { eyes: (v: Buffer) => eyeMeasure(faces, v), skin: (b: Buffer) => skinRef(faces, b) } : {}) });
    const run = await pipe.run({ data, mime: 'image/webp' }, spent);
    const base: Head3dRecord = { v, look: p.look, status: 'flagged', tries: run.tries, yen: Math.round(run.yen * 10) / 10, cover: run.cover };
    if (!run.ok || !run.tiers) {
      this.log.warn(`head3d ${p.userId.slice(0, 8)}: flagged (${run.why}), ¥${base.yen}`);
      return this.save(p.userId, { ...base, why: run.why });
    }
    const urls: Partial<Record<'r' | 'm' | 's', string>> = {};
    for (const t of ['r', 'm', 's'] as const) urls[t] = (await this.media.storeHead3d(p.userId, v, t, run.tiers[t], p.origin)).url;
    // the look may have changed while the head was made: then the new files go again
    const now = await this.row(p.userId);
    if (now?.avatarUrl !== p.look) {
      for (const x of Object.values(urls)) if (x) await this.media.removeByUrl(p.userId, x).catch(() => undefined);
      return;
    }
    // versions: the head before this one stays 7 days (plaza snapshots may hold its URLs) as `prev`; anything older goes now.
    // At most 2 versions per member; their own folder each (head3d/<shard>/<user>/<v>/), removed by folder, never by guess.
    const now2 = Date.now();
    const keep = had && had.v !== v && had.status === 'ready' ? { v: had.v, until: new Date(now2 + HEAD3D_GRACE_MS).toISOString() } : undefined;
    if (had?.prev && had.prev.v !== keep?.v) await this.media.removeHead3d(p.userId, had.prev.v).catch(() => 0);
    if (had && had.v !== v && had.status !== 'ready') await this.media.removeHead3d(p.userId, had.v).catch(() => 0);
    const neck = run.tiers.stats?.neck as Head3dRecord['fit'] | undefined;
    await this.save(p.userId, { ...base, status: 'ready', ...urls, madeAt: new Date().toISOString(), ...(neck ? { fit: neck } : {}), ...(keep ? { prev: keep } : {}) });
    this.log.log(`head3d ${p.userId.slice(0, 8)}: ready, ¥${base.yen}, tries ${JSON.stringify(run.tries)}`);
  }
}
