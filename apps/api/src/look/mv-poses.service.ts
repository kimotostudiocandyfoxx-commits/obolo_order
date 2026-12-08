import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { mvPosePrompt, runwareKeyFromEnv, type GeneratedImage, type ImageProvider } from '@obolo/ai';
import { MV_HAND_POSES, MV_POSE_TRIES, MV_POSES_KEY, mvPoseRecordOf, mvPosesToMake, type MvPose, type MvPoseRecord } from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { JobPayloads, JobQueue } from '../infra/queue';
import { MV_POSE_IMAGES, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { costScope } from '../wallet/cost-scope';
import { AppConfig, CONFIG } from '../config';
import { findHands } from './mv-hands';
import { greenKeyCut } from './mv-poses';

const ASSETS = resolve(__dirname, '../../assets');
let style: Promise<GeneratedImage> | null = null;
/** the style example (a Sushimon roll-call frame of the MV, design/mv-art/out/mvs5/roll-2-gari.jpg at 720x1280) */
const styleRef = () => (style ??= readFile(resolve(ASSETS, 'mv-pose-style.jpg')).then((data) => ({ data, mime: 'image/jpeg' })));

/** at most this many pose paintings at once for one member */
const AT_ONCE = 3;

/**
 * M-R398 (client 2026-12-02): a member's pose pictures for the Saturn MV, made once in the background when their look is
 * confirmed on day 2 (LookService.confirmFirstLook, next to the planet figures): the look (first reference) and the
 * style example (last) painted on FLUX.2 klein 4B (MV_POSE_MODEL, client 2026-12-04; was Seedream 5.0 Flash) in each of the seven poses on flat green, cut out
 * by the green key (mv-poses.ts greenKeyCut), stored through MediaService (they count to the member's storage) and
 * recorded in users.onboarding_json 'look.mvposes' (Me.mvPoses; their invitee's GET /me/inviter gives them too). Each
 * pose is painted at most MV_POSE_TRIES times in all, counted before the painting (a queue retry never paints more); a
 * pose that failed every try is given up (the MV draws the others, or none — never an error). Seven pictures a member,
 * fourteen at worst: about ¥2.7 — fourteen ≈ ¥5.4 — at klein's ~$0.0024 a picture at MV_POSE_SIZE (Seedream was ≈ ¥22).
 */
@Injectable()
export class MvPosesService {
  private readonly log = new Logger('MvPoses');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(QUEUE) private readonly queue: JobQueue,
    @Optional() @Inject(MV_POSE_IMAGES) private readonly painter?: ImageProvider,
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
  ) {
    this.queue.register('look.mvposes', (p) => this.make(p));
  }

  /** queue the poses of a look (`again`: the backfill, a new key so a finished job of the same look does not swallow it) */
  async enqueue(userId: string, origin: string, look: string, paid?: JobPayloads['look.mvposes']['paid'], again = false): Promise<void> {
    if (!this.painter) return;
    const key = `mvposes-${userId}-${look}${again ? `-${Date.now()}` : ''}`;
    await this.queue.enqueue('look.mvposes', { userId, origin, look, ...(paid ? { paid } : {}) }, { dedupeKey: key }).catch(() => undefined);
  }

  private async row(userId: string) {
    const [u] = await this.db.write.select({ avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }

  /** the record now (null when none, or of another look) */
  private async record(userId: string, look: string): Promise<MvPoseRecord> {
    const u = await this.row(userId);
    const r = mvPoseRecordOf(u?.onboardingJson as Record<string, unknown> | null);
    return r && r.of === look ? r : { of: look, poses: {}, tries: {}, failed: [] };
  }

  /** change the record in one UPDATE of its key only (two poses finishing together both stay) */
  protected async save(userId: string, look: string, change: (r: MvPoseRecord) => MvPoseRecord): Promise<void> {
    // read-modify-write of this key alone, inside a row lock, so concurrent poses of one member do not lose each other
    await this.db.write.transaction(async (tx) => {
      const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
      const cur = mvPoseRecordOf(u?.j as Record<string, unknown> | null);
      const next = change(cur && cur.of === look ? cur : { of: look, poses: {}, tries: {}, failed: [] });
      await tx
        .update(users)
        .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${MV_POSES_KEY}]::text[], to_jsonb(${JSON.stringify(next)}::text), true)`, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  }

  /** the look's bytes and type */
  private async lookPicture(userId: string, url: string): Promise<GeneratedImage | null> {
    const data = await this.media.bytesByUrl(userId, url);
    if (!data) return null;
    return { data, mime: data[0] === 0x89 ? 'image/png' : data[0] === 0xff ? 'image/jpeg' : 'image/webp' };
  }

  /** the poses of a look still to make (the one worn now when `look` is not given; nothing when another is worn now) */
  async make(p: JobPayloads['look.mvposes']): Promise<void> {
    if (!this.painter) return;
    if (p.paid) costScope.tag({ kind: p.paid.kind, job: p.paid.job, paid: true });
    const u = await this.row(p.userId);
    const of = p.look ?? u?.avatarUrl;
    if (!u || !of || u.avatarUrl !== of) return;
    const todo = mvPosesToMake(await this.record(p.userId, of), of);
    if (!todo.length) return;
    // the standing picture of the look when made (full length), else the look itself
    const j = (u.onboardingJson ?? {}) as Record<string, string>;
    const src = await this.lookPicture(p.userId, j['look.standee.of'] === of && j['look.standee'] ? j['look.standee'] : of);
    if (!src) return;
    const ref = await styleRef();
    const queue = [...todo];
    await Promise.all(
      Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
        for (let pose = queue.shift(); pose !== undefined; pose = queue.shift()) await this.one(p, of, pose, src, ref);
      }),
    );
  }

  private async one(p: JobPayloads['look.mvposes'], of: string, pose: MvPose, src: GeneratedImage, ref: GeneratedImage): Promise<void> {
    for (;;) {
      const r = await this.record(p.userId, of);
      const n = r.tries?.[pose] ?? 0;
      if (r.poses[pose] || r.failed?.includes(pose)) return;
      if (n >= MV_POSE_TRIES) {
        await this.save(p.userId, of, (x) => ({ ...x, failed: [...new Set([...(x.failed ?? []), pose])] }));
        this.log.error(`mv pose ${pose} of ${p.userId}: every try failed — the MV goes on without it`);
        return;
      }
      // counted before the painting: a crash or a queue retry never paints more than MV_POSE_TRIES
      await this.save(p.userId, of, (x) => ({ ...x, tries: { ...(x.tries ?? {}), [pose]: n + 1 } }));
      try {
        const img = await this.painter!.generate(mvPosePrompt(pose), n, [src, ref]);
        const cut = await greenKeyCut(img.data);
        if (!cut) {
          this.log.warn(`mv pose ${pose} of ${p.userId}: the green key found no clean figure (${n + 1}/${MV_POSE_TRIES})`);
          continue;
        }
        const m = await this.media.storeImage(p.userId, 'avatar', 'image/webp', cut.png, p.origin);
        // the look changed meanwhile: not kept
        const now = await this.row(p.userId);
        if (now?.avatarUrl !== of) {
          await this.media.removeByUrl(p.userId, m.url).catch(() => undefined);
          return;
        }
        await this.save(p.userId, of, (x) => ({ ...x, poses: { ...x.poses, [pose]: m.url } }));
        // client 2026-12-03: the hands of the poses that hold the MV's pompoms
        if (MV_HAND_POSES.includes(pose)) {
          const hands = await findHands(cut.png, this.cfg?.GEMINI_API_KEY);
          await this.save(p.userId, of, (x) => ({ ...x, hands: { ...(x.hands ?? {}), [pose]: hands } }));
        }
        return;
      } catch (e) {
        this.log.warn(`mv pose ${pose} of ${p.userId} failed (${n + 1}/${MV_POSE_TRIES}): ${String(e)}`);
      }
    }
  }

  /**
   * client 2026-12-03: the hands of poses made before they were looked for (the members of before) — found now, once
   * each (a pose looked at once keeps its answer, even when no hand was found). Returns how many were looked at.
   */
  async fillHands(userId: string): Promise<number> {
    const u = await this.row(userId);
    const of = u?.avatarUrl;
    if (!of || (!this.cfg?.GEMINI_API_KEY && !runwareKeyFromEnv())) return 0;
    const r = await this.record(userId, of);
    const todo = MV_HAND_POSES.filter((pose) => r.poses[pose] && !r.hands?.[pose]);
    for (const pose of todo) {
      const png = await this.media.bytesByUrl(userId, r.poses[pose]!).catch(() => null);
      const hands = png ? await findHands(png, this.cfg?.GEMINI_API_KEY) : {};
      await this.save(userId, of, (x) => ({ ...x, hands: { ...(x.hands ?? {}), [pose]: hands } }));
    }
    return todo.length;
  }
}
