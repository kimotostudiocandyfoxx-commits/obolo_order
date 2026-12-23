import { createHash } from 'node:crypto';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Head3dDto } from '@obolo/core-types';
import { ageTierOf } from '@obolo/core-types';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { head3dJobs, headAssets, media, users } from '../db/schema';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import type { MediaBackend } from '../media/backend';
import { mediaUrl } from '../works/mapping';
import { figureOpen } from '../figure/service';
import { analyseHead } from './fit';
import { qaHead, type HeadQa } from './qa';
import type { AvatarBilling } from '../money/avatar';
import { avatarRoomYen } from '../avatar/cost';
import { Head3dError, type Head3dDeriver, type Head3dImageOps, type Head3dModeller, type HeadColours, type HeadFit } from './types';

/** what one head costs (Tripo 46.5 + views): the room a member's avatar budget must still have to START one */
export const HEAD_EST_YEN = 61;
export type Head3dCfg = Pick<
  CoreConfig,
  'CORE_ENV' | 'FACE_PHOTO_ENABLED' | 'LEGAL_GATE_L1_L12_PASSED' | 'FACE_FIGURE_ENABLED' | 'HEAD3D_ENABLED' | 'HEAD3D_CLEAN_GLASSES' | 'AVATAR_USER_CAP_YEN' | 'HEAD3D_DAILY_LIMIT' | 'HEAD3D_TOTAL_CAP_YEN' | 'HEAD3D_USER_CAP_YEN' | 'HEAD3D_TIMEOUT_SECONDS' | 'HEAD3D_MAX_CONCURRENT' | 'MEDIA_PUBLIC_BASE'
>;

export interface Head3dDeps {
  db: Db;
  cfg: Head3dCfg;
  clock: () => Date;
  backend: MediaBackend;
  /** null = nothing wired: the routes answer FEATURE_DISABLED even with the flags on (it never pretends) */
  modeller: Head3dModeller | null;
  deriver: Head3dDeriver | null;
  /** decodes the front view and the figure for the fit; cards. Null only when no real image library exists (the adapter's own fit is then used) */
  ops: Head3dImageOps | null;
  log?: (line: Record<string, unknown>) => void;
  /** stage 6A: capped actual-cost billing of the avatar (off / absent = free as before) */
  billing?: AvatarBilling | null;
}

/**
 * Every gate: the three FIGURE flags (the kill switch: a closed figure gate closes this too, and nothing queued runs), the head flag, and both
 * adapters. Note: this job never receives a photo, but a face-derived model is face data, so it sits behind the same gate.
 */
export const head3dOpen = (cfg: Pick<CoreConfig, 'FACE_PHOTO_ENABLED' | 'LEGAL_GATE_L1_L12_PASSED' | 'FACE_FIGURE_ENABLED' | 'HEAD3D_ENABLED'>, wired: boolean): boolean =>
  cfg.HEAD3D_ENABLED && figureOpen(cfg, wired);

export type Head3dJobState = 'idle' | 'queued' | 'running' | 'ready' | 'failed';
export interface Head3dStatusDto {
  state: Head3dJobState;
  jobId: string | null;
  head3d: Head3dDto | null;
  errorCode: string | null;
  remainingToday: number;
}
const DAY_MS = 24 * 3600 * 1000;

type HeadJson = NonNullable<typeof users.$inferSelect['head3d']>;
/** the DTO fields of a member row (public: only a finished head is ever shown; null otherwise): own profile, public profile, ring, chat members */
export function head3dOfRow(r: { head3dVersion?: number | null; head3d?: HeadJson | null }, mediaBase: string): Head3dDto | null {
  if (r.head3dVersion == null || !r.head3d?.keys) return null;
  const urls: Head3dDto['urls'] = {};
  for (const k of ['r', 'm', 's', 'card'] as const) if (r.head3d.keys[k]) urls[k] = mediaUrl(mediaBase, r.head3d.keys[k]!);
  return { state: 'ready', version: r.head3dVersion, urls, fit: r.head3d.fit ?? null, colours: r.head3d.colours ?? null };
}

export async function usedToday(d: Pick<Head3dDeps, 'db' | 'clock'>, userId: string): Promise<number> {
  const since = new Date(d.clock().getTime() - DAY_MS);
  const [r] = await d.db.select({ n: sql<number>`count(*)::int` }).from(head3dJobs).where(and(eq(head3dJobs.userId, userId), gte(head3dJobs.createdAt, since)));
  return r?.n ?? 0;
}

/** a job that says queued / running long after its deadline lost its worker (a restart): it is reported failed */
async function settleStale(d: Pick<Head3dDeps, 'db' | 'cfg' | 'clock'>, userId: string): Promise<void> {
  const cut = new Date(d.clock().getTime() - (d.cfg.HEAD3D_TIMEOUT_SECONDS + 120) * 1000);
  await d.db.update(head3dJobs).set({ state: 'failed', errorCode: 'timeout', finishedAt: d.clock() }).where(and(eq(head3dJobs.userId, userId), inArray(head3dJobs.state, ['queued', 'running']), sql`${head3dJobs.createdAt} < ${cut}`));
}

export async function head3dStatus(d: Head3dDeps, u: typeof users.$inferSelect): Promise<Head3dStatusDto> {
  await settleStale(d, u.id);
  const [job] = await d.db.select().from(head3dJobs).where(eq(head3dJobs.userId, u.id)).orderBy(desc(head3dJobs.createdAt)).limit(1);
  const have = head3dOfRow(u, d.cfg.MEDIA_PUBLIC_BASE);
  const remainingToday = Math.max(0, d.cfg.HEAD3D_DAILY_LIMIT - (await usedToday(d, u.id)));
  const state: Head3dJobState = !job ? (have ? 'ready' : 'idle') : (job.state as Head3dJobState);
  // while a newer job runs or failed, the member's current head (if any) stays in the DTO, only its state changes
  const dto = have ? { ...have, state: state === 'idle' ? 'ready' : (state as Head3dDto['state']) } : job && job.state !== 'ready' ? { state: job.state as Head3dDto['state'], version: null, urls: {}, fit: null, colours: null } : null;
  return { state, jobId: job?.id ?? null, head3d: dto, errorCode: job?.state === 'failed' ? job.errorCode : null, remainingToday };
}

/** the own-profile DTO field: the live state with the current head; null when there is nothing */
export async function ownHead3d(d: Head3dDeps, u: typeof users.$inferSelect): Promise<Head3dDto | null> {
  return (await head3dStatus(d, u)).head3d;
}

export interface StartResult {
  status: Head3dStatusDto;
  /** false when the same Idempotency-Key was seen: nothing new started and nothing new will be paid */
  started: boolean;
  /** resolves when the background job has finished (tests await it; the route does not) */
  done: Promise<void>;
}

/** a tiny in-process gate so at most N jobs run at once; the rest stay `queued` */
class Gate {
  private active = 0;
  private waiters: Array<() => void> = [];
  async run<T>(n: number, onStart: () => Promise<void>, fn: () => Promise<T>): Promise<T> {
    while (this.active >= n) await new Promise<void>((r) => this.waiters.push(r));
    this.active++;
    try {
      await onStart();
      return await fn();
    } finally {
      this.active--;
      this.waiters.shift()?.();
    }
  }
}
const gates = new WeakMap<object, Gate>();
const gateOf = (db: object) => {
  let g = gates.get(db);
  if (!g) gates.set(db, (g = new Gate()));
  return g;
};

/**
 * Starts ONE background head job for the member from their finished figure. `figure` is handed over by the figure job when it has just finished; without it
 * the stored figure is read back from the object store. Order of checks: gate / adapters, profile + figure, running job, idempotency, daily limit, total cap.
 */
export async function startHead3dJob(d: Head3dDeps, userId: string, o: { figure?: Buffer; idemKey?: string | null } = {}): Promise<StartResult> {
  if (!d.modeller || !d.deriver) throw new CoreError('FEATURE_DISABLED', 'Head generation is not open yet');
  if (!head3dOpen(d.cfg, true)) throw new CoreError('FEATURE_DISABLED', 'Head generation is not open yet');
  const now = d.clock();
  await settleStale(d, userId);
  const out = await d.db.transaction(async (tx) => {
    const [u] = await tx.select().from(users).where(eq(users.id, userId)).for('update').limit(1);
    if (!u) throw new CoreError('UNAUTHENTICATED', 'Login required');
    if (o.idemKey) {
      const [same] = await tx.select().from(head3dJobs).where(and(eq(head3dJobs.userId, userId), eq(head3dJobs.idemKey, o.idemKey))).limit(1);
      if (same && same.state !== 'failed') return { existing: true as const }; // a failed job never blocks a retry with the same key
      if (same) await tx.update(head3dJobs).set({ idemKey: null }).where(eq(head3dJobs.id, same.id)); // the key (unique per member) moves to the new attempt
    }
    const tier = ageTierOf(u.birthYear, u.birthMonth, now);
    if (u.avatarKind !== 'face' || !u.earsId) throw new CoreError('STATE_CONFLICT', 'Save the face profile first', undefined, { field: 'profile', reason: 'face_profile_required' });
    if (tier !== 'adult') throw new CoreError('AGE_RESTRICTED', 'Not open for this age group yet', undefined, { field: 'avatar', reason: 'tier_not_allowed' });
    if (u.figureVersion == null || !u.figureKey) throw new CoreError('STATE_CONFLICT', 'Make the figure first', undefined, { field: 'figure', reason: 'figure_required' });
    if (d.billing?.enabled && u.head3dVersion != null) throw new CoreError('STATE_CONFLICT', 'The avatar is already made', undefined, { field: 'avatar', reason: 'avatar_already_made' }); // no remake
    const [live] = await tx.select({ id: head3dJobs.id }).from(head3dJobs).where(and(eq(head3dJobs.userId, userId), inArray(head3dJobs.state, ['queued', 'running']))).limit(1);
    if (live) throw new CoreError('STATE_CONFLICT', 'A head is already being made', undefined, { field: 'job', reason: 'job_running' });
    if ((await avatarRoomYen(tx as unknown as Db, d.cfg.AVATAR_USER_CAP_YEN, userId)) < HEAD_EST_YEN) throw new CoreError('RATE_LIMITED', 'Avatar budget used up', undefined, { field: 'job', reason: 'avatar_cap' });
    if ((await usedToday({ db: tx as unknown as Db, clock: d.clock }, userId)) >= d.cfg.HEAD3D_DAILY_LIMIT) throw new CoreError('RATE_LIMITED', 'Daily limit reached', undefined, { field: 'job', reason: 'daily_limit' });
    const [spent] = await tx.select({ c: sql<number>`coalesce(sum(${head3dJobs.costCents}), 0)::int` }).from(head3dJobs);
    const [liveN] = await tx.select({ n: sql<number>`count(*)::int` }).from(head3dJobs).where(inArray(head3dJobs.state, ['queued', 'running']));
    // every job that is queued / running now may still cost up to the per-person cap
    if ((spent?.c ?? 0) / 100 + (liveN?.n ?? 0) * Math.min(d.cfg.HEAD3D_USER_CAP_YEN, d.cfg.AVATAR_USER_CAP_YEN) + Math.min(d.cfg.HEAD3D_USER_CAP_YEN, d.cfg.AVATAR_USER_CAP_YEN) > d.cfg.HEAD3D_TOTAL_CAP_YEN) throw new CoreError('RATE_LIMITED', 'Generation budget used up', undefined, { field: 'job', reason: 'budget_exhausted' });
    const id = uuidv7(now.getTime());
    if (d.billing?.enabled) await d.billing.holdForHead(tx as unknown as Db, userId);
    await tx.insert(head3dJobs).values({ id, userId, state: 'queued', earsId: u.earsId, figureVersion: u.figureVersion, idemKey: o.idemKey ?? null, test: u.test, createdAt: now });
    return { existing: false as const, id, earsId: u.earsId, figureKey: u.figureKey };
  });
  const [u0] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (out.existing) return { status: await head3dStatus(d, u0), started: false, done: Promise.resolve() };
  const done = runJob(d, userId, out.id, out.earsId, out.figureKey, o.figure);
  return { status: await head3dStatus(d, u0), started: true, done };
}

async function runJob(d: Head3dDeps, userId: string, jobId: string, earsId: string, figureKey: string, handed?: Buffer): Promise<void> {
  const log = d.log ?? (() => undefined);
  const t0 = Date.now();
  let paid = 0, attempts = 0;
  const fail = async (code: string) => {
    await d.db.update(head3dJobs).set({ state: 'failed', errorCode: code, attempts, costCents: Math.round(paid * 100), seconds: (Date.now() - t0) / 1000, finishedAt: d.clock() }).where(eq(head3dJobs.id, jobId)).catch(() => undefined);
    await d.billing?.finishHead(userId, { delivered: false, costYen: paid });
  };
  const ac = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  try {
    await gateOf(d.db).run(d.cfg.HEAD3D_MAX_CONCURRENT, async () => {
      await d.db.update(head3dJobs).set({ state: 'running', startedAt: d.clock() }).where(eq(head3dJobs.id, jobId));
    }, async () => {
      // the kill switch is read again at the moment the job really starts (a queued job must not run after the gate was closed)
      if (!head3dOpen(d.cfg, true)) return void (await fail('unavailable'));
      timer = setTimeout(() => ac.abort(), d.cfg.HEAD3D_TIMEOUT_SECONDS * 1000);
      const figure = handed ?? (await d.backend.getObject?.(figureKey).catch(() => null)) ?? null;
      if (!figure) return void (await fail('bad_figure'));
      // THE LADDER (stage 3B round 4): build -> quality check (qa.ts) -> if the fit is off, recompute it other ways (face chin, no pose) -> if still bad, ONE re-roll of the whole head
      // (within the per-person cap and the deadline) -> else the job fails with `qa` and the member keeps their 2D figure / stand-in head, flagged for review. A visibly broken head is never stored.
      // the most THIS job may spend: the per-job cap and what is left of the member's shared avatar budget (figure + head + robe), whichever is less
      const perPerson = Math.min(d.cfg.HEAD3D_USER_CAP_YEN, await avatarRoomYen(d.db, d.cfg.AVATAR_USER_CAP_YEN, userId));
      let res: Awaited<ReturnType<Head3dModeller['model']>> | null = null, tiers: Awaited<ReturnType<Head3dDeriver['derive']>> | null = null, lastCode = 'upstream';
      let fit: HeadFit | null = null, colours: HeadColours | null = null, card: Buffer | null = null, qa: HeadQa | null = null;
      for (let round = 1; round <= 2 && !qa; round++) {
        res = null;
        for (let tr = 1; tr <= 2 && !res; tr++) {
          attempts++;
          try {
            res = await d.modeller!.model({ figure, earsId }, { signal: ac.signal });
            paid += res.yen;
          } catch (e) {
            const he = e instanceof Head3dError ? e : new Head3dError('upstream', 'unexpected error');
            paid += he.spentYen;
            lastCode = he.code;
            // ONE retry, only for a provider failure / timeout, never past the per-person cap, never after the overall deadline
            if (!((he.code === 'upstream' || he.code === 'timeout') && he.retryable && !ac.signal.aborted && paid + 60 <= perPerson)) break;
          }
        }
        if (!res) return void (await fail(lastCode));
        try {
          tiers = await d.deriver!.derive(res.rawGlb);
        } catch (e) {
          return void (await fail(e instanceof Head3dError ? e.code : 'internal'));
        }
        fit = res.fit ?? null; colours = res.colours ?? null; card = null;
        if (res.fit) { qa = { level: 'ok', flags: [], resid: { dy: 0, dx: 0, size: 0, roll: 0 } }; break; } // an adapter that hands over its own fit (the fake) is its own authority
        if (!d.ops) { qa = { level: 'ok', flags: ['unchecked'], resid: { dy: 0, dx: 0, size: 0, roll: 0 } }; break; }
        try {
          const [front, fig] = [await d.ops.rgba(res.frontView, 1024), await d.ops.rgba(figure, 1024)];
          let a = analyseHead(front, fig, tiers.chin), q = qaHead(a.fit, a.raw);
          if (q.level !== 'ok') for (const o of [{ faceChin: true }, { faceChin: true, noPose: true }, { noPose: true }]) { // auto-refine: the fit recomputed other ways, the best one stays
            const a2 = analyseHead(front, fig, tiers.chin, o), q2 = qaHead(a2.fit, a2.raw);
            const rank = (x: HeadQa) => (x.level === 'ok' ? 0 : x.level === 'refine' ? 1 : 2) * 100 + x.resid.dy + x.resid.dx + x.resid.size;
            if (a2.fit && rank(q2) < rank(q)) { a = a2; q = q2; if (q.level === 'ok') break; }
          }
          fit = a.fit; colours = a.colours; qa = q;
          if (d.cfg.HEAD3D_CLEAN_GLASSES && fit && a.hint && d.deriver!.findGlasses) { const g = await d.deriver!.findGlasses(res.rawGlb, a.hint).catch(() => null); if (g) fit = { ...fit, glasses: g }; } // not found = the baked glasses stay
          card = await d.ops.card(res.frontView).catch(() => null);
          log({ msg: 'head3d qa', jobId, round, level: q.level, flags: q.flags.join(','), resid: q.resid });
          if (q.level === 'bad') {
            qa = null; // re-roll once, only inside the cap and the deadline
            if (round >= 2 || ac.signal.aborted || paid + 62 > perPerson) return void (await fail('qa'));
          }
        } catch {
          qa = { level: 'ok', flags: ['qa_error'], resid: { dy: 0, dx: 0, size: 0, roll: 0 } }; // the head still works with the default fit and no card
        }
      }
      if (!qa || !tiers || !res) return void (await fail('qa'));
      const version = await store(d, userId, tiers, card, fit, colours);
      await d.db.update(head3dJobs).set({ state: 'ready', attempts, costCents: Math.round(paid * 100), route: res.route, seconds: (Date.now() - t0) / 1000, version, finishedAt: d.clock() }).where(eq(head3dJobs.id, jobId));
      log({ msg: 'head3d job ready', jobId, version, attempts, route: res.route, yen: +paid.toFixed(2), qa: qa.level, flags: qa.flags.join(',') }); // cost per avatar in the logs (the settlement reads avatarCost())
      await d.billing?.finishHead(userId, { delivered: true, costYen: paid });
    });
  } catch (e) {
    log({ msg: 'head3d job error', jobId, name: (e as Error).name });
    await fail('internal');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** writes the finished files, registers them as media + head_assets (R / M / S / card), points the user at them, removes the previous head's files */
async function store(d: Head3dDeps, userId: string, t: { r: Buffer; m: Buffer; s: Buffer }, card: Buffer | null, fit: HeadFit | null, colours: HeadColours | null): Promise<number> {
  const now = d.clock();
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u || u.status !== 'active') throw new Error('account closed'); // stage 5C: a deleted or suspended member gets no new files (the job fails)
  const version = (u?.head3dVersion ?? 0) + 1;
  const shard = userId.slice(0, 2);
  const keyOf = (name: string) => `h3/${shard}/${userId}/${version}/${name}`;
  const files: Array<{ tier: 'R' | 'M' | 'S' | 'card'; name: 'r.glb' | 'm.glb' | 's.glb' | 'card.webp'; buf: Buffer; mime: string; kind: 'model' | 'image' }> = [
    { tier: 'R', name: 'r.glb', buf: t.r, mime: 'model/gltf-binary', kind: 'model' },
    { tier: 'M', name: 'm.glb', buf: t.m, mime: 'model/gltf-binary', kind: 'model' },
    { tier: 'S', name: 's.glb', buf: t.s, mime: 'model/gltf-binary', kind: 'model' },
    ...(card ? [{ tier: 'card' as const, name: 'card.webp' as const, buf: card, mime: 'image/webp', kind: 'image' as const }] : []),
  ];
  for (const f of files) await d.backend.putObject(keyOf(f.name), f.buf, f.mime);
  const old = u?.head3d?.keys ? Object.values(u.head3d.keys).filter((k): k is string => !!k) : [];
  const keys: HeadJson['keys'] = {};
  await d.db.transaction(async (tx) => {
    for (const f of files) {
      const id = uuidv7(now.getTime());
      await tx.insert(media).values({ id, ownerId: userId, kind: f.kind, mime: f.mime, bytes: f.buf.length, sha256: createHash('sha256').update(f.buf).digest('hex'), storageKey: keyOf(f.name), state: 'ready', meta: { mime: f.mime, head3d: true }, test: u?.test ?? false, createdAt: now });
      await tx.insert(headAssets).values({ userId, version, tier: f.tier, mediaId: id, fit: fit ? { ...fit, ...(colours ? { colours } : {}) } : null, status: 'ready', test: u?.test ?? false });
      keys[f.tier === 'card' ? 'card' : (f.tier.toLowerCase() as 'r' | 'm' | 's')] = keyOf(f.name);
    }
    await tx.update(users).set({ head3dVersion: version, head3d: { keys, fit, colours }, currentHeadVersion: version, updatedAt: now }).where(eq(users.id, userId));
    if (old.length) await tx.update(media).set({ state: 'deleted' }).where(and(eq(media.ownerId, userId), inArray(media.storageKey, old)));
  });
  for (const k of old) await d.backend.remove(k).catch(() => undefined);
  return version;
}

/** removes the member's 3D head (account / photo deletion flows call this) */
export async function removeHead3d(d: Pick<Head3dDeps, 'db' | 'backend' | 'clock'>, userId: string): Promise<void> {
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  const keys = u?.head3d?.keys ? Object.values(u.head3d.keys).filter((k): k is string => !!k) : [];
  if (!keys.length) return;
  await d.db.transaction(async (tx) => {
    await tx.update(users).set({ head3dVersion: null, head3d: null, currentHeadVersion: null, updatedAt: d.clock() }).where(eq(users.id, userId));
    await tx.update(media).set({ state: 'deleted' }).where(and(eq(media.ownerId, userId), inArray(media.storageKey, keys)));
  });
  for (const k of keys) await d.backend.remove(k).catch(() => undefined);
}
