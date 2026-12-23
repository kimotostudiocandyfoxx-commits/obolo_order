import { createHash } from 'node:crypto';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { FACE_PHOTO_CONSENT_VERSION, ageTierOf } from '@obolo/core-types';
import type { UserRow } from '../auth/users';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { faceConsents, figureJobs, headAssets, media, users } from '../db/schema';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import type { MediaBackend } from '../media/backend';
import { mediaUrl } from '../works/mapping';
import { FigureError, type FigureGenerator } from './types';
import { robeFigureUrlOf } from './robeService';
import type { AvatarBilling } from '../money/avatar';
import { avatarRoomYen } from '../avatar/cost';

export type FigureCfg = Pick<
  CoreConfig,
  'CORE_ENV' | 'FACE_PHOTO_ENABLED' | 'LEGAL_GATE_L1_L12_PASSED' | 'FACE_FIGURE_ENABLED' | 'FIGURE_DAILY_LIMIT' | 'FIGURE_TOTAL_CAP_YEN' | 'FIGURE_USER_CAP_YEN' | 'AVATAR_USER_CAP_YEN' | 'FIGURE_MAX_PHOTO_BYTES' | 'FIGURE_TIMEOUT_SECONDS' | 'MEDIA_PUBLIC_BASE'
>;

export interface FigureDeps {
  db: Db;
  cfg: FigureCfg;
  clock: () => Date;
  backend: MediaBackend;
  /** null = no generator wired (the route then answers FEATURE_DISABLED even with the flags on: it never pretends) */
  generator: FigureGenerator | null;
  /** a log line sink that is given codes and counts only, never a photo, a key or a URL */
  log?: (line: Record<string, unknown>) => void;
  /** stage 3B: told when a figure is ready (the finished 512x768 picture, never the photo) so the background 3D head can start; failures there never touch the figure */
  onFigureReady?: (userId: string, figure: Buffer) => void;
  /** stage 6A: capped actual-cost billing of the avatar (off / absent = the job is free as before) */
  billing?: AvatarBilling | null;
  /** will the 3D head start after the figure? (decides whether its maximum is held together with the figure's) */
  headWillRun?: () => boolean;
}

/** all three gates: no photo reaches the server (the route's `onRequest` answers before the body is read) unless every one is true */
export const figureOpen = (cfg: Pick<CoreConfig, 'FACE_PHOTO_ENABLED' | 'LEGAL_GATE_L1_L12_PASSED' | 'FACE_FIGURE_ENABLED'>, hasGenerator: boolean): boolean =>
  cfg.FACE_PHOTO_ENABLED && cfg.LEGAL_GATE_L1_L12_PASSED && cfg.FACE_FIGURE_ENABLED && hasGenerator;

/**
 * The photo is accepted only after the member's LATEST recorded consent is the CURRENT text version with both boxes ticked (adult + own face).
 * No record, an older version, or a missing box = 403 FORBIDDEN with a stable reason (the screen shows the consent card again). Called before the body is read.
 */
export async function assertPhotoConsent(d: Pick<FigureDeps, 'db'>, userId: string): Promise<void> {
  const [c] = await d.db.select().from(faceConsents).where(eq(faceConsents.userId, userId)).orderBy(desc(faceConsents.acceptedAt), desc(faceConsents.createdAt)).limit(1);
  const refuse = (reason: string): never => { throw new CoreError('FORBIDDEN', 'Consent is needed before a photo can be sent', undefined, { field: 'faceConsent', reason }); };
  if (!c || !c.photoConsentVersion || !c.adultConfirmed || !c.ownFaceConfirmed) return refuse('photo_consent_required');
  if (c.photoConsentVersion !== FACE_PHOTO_CONSENT_VERSION) return refuse('photo_consent_outdated');
}

export type FigureState = 'idle' | 'generating' | 'ready' | 'failed';
export interface FigureStatusDto {
  state: FigureState;
  jobId: string | null;
  /** only when `ready` (or a figure from an earlier job exists) */
  figureUrl: string | null;
  figureThumbUrl: string | null;
  figureVersion: number | null;
  /** when failed: a stable code the screen maps to its own words */
  errorCode: string | null;
  /** generations this member may still start in the rolling 24 hours */
  remainingToday: number;
}

const DAY_MS = 24 * 3600 * 1000;

/** what the DTOs carry about the figure (own profile, public profile, ring, chat members): nullable, backward compatible */
export function figureOfRow(r: { figureVersion?: number | null; figureKey?: string | null; figureThumbKey?: string | null; robeFigure?: { v: number; done: Record<string, string> } | null; memberColor?: string | null; robeStyle?: string | null }, mediaBase: string): { figureUrl: string | null; figureThumbUrl: string | null; figureVersion: number | null; /** the figure with its robe repainted in the member's colour + style (stage 3B round 4); absent until made */ robeFigureUrl?: string } {
  if (r.figureVersion == null || !r.figureKey) return { figureUrl: null, figureThumbUrl: null, figureVersion: null };
  const robe = robeFigureUrlOf(r, mediaBase);
  return { figureUrl: mediaUrl(mediaBase, r.figureKey), figureThumbUrl: r.figureThumbKey ? mediaUrl(mediaBase, r.figureThumbKey) : null, figureVersion: r.figureVersion, ...(robe ? { robeFigureUrl: robe } : {}) };
}

export async function usedToday(d: Pick<FigureDeps, 'db' | 'clock'>, userId: string): Promise<number> {
  const since = new Date(d.clock().getTime() - DAY_MS);
  const [r] = await d.db.select({ n: sql<number>`count(*)::int` }).from(figureJobs).where(and(eq(figureJobs.userId, userId), gte(figureJobs.createdAt, since)));
  return r?.n ?? 0;
}

/** a job that says `generating` long after its deadline lost its worker (a restart): it is reported as failed */
async function settleStale(d: FigureDeps, userId: string): Promise<void> {
  const cut = new Date(d.clock().getTime() - (d.cfg.FIGURE_TIMEOUT_SECONDS + 60) * 1000);
  await d.db
    .update(figureJobs)
    .set({ state: 'failed', errorCode: 'timeout', finishedAt: d.clock() })
    .where(and(eq(figureJobs.userId, userId), eq(figureJobs.state, 'generating'), sql`${figureJobs.createdAt} < ${cut}`));
}

export async function figureStatus(d: FigureDeps, u: Pick<UserRow, 'id' | 'figureVersion' | 'figureKey' | 'figureThumbKey'>): Promise<FigureStatusDto> {
  await settleStale(d, u.id);
  const [job] = await d.db.select().from(figureJobs).where(eq(figureJobs.userId, u.id)).orderBy(desc(figureJobs.createdAt)).limit(1);
  const fig = figureOfRow(u, d.cfg.MEDIA_PUBLIC_BASE);
  const remainingToday = Math.max(0, d.cfg.FIGURE_DAILY_LIMIT - (await usedToday(d, u.id)));
  const state: FigureState = !job ? (fig.figureUrl ? 'ready' : 'idle') : (job.state as FigureState);
  return { state, jobId: job?.id ?? null, ...fig, errorCode: job?.state === 'failed' ? job.errorCode : null, remainingToday };
}

/** the one place an image's type is decided: by its first bytes, never by the name or the declared type */
export function sniffImage(b: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

export interface StartResult {
  status: FigureStatusDto;
  /** false when the same Idempotency-Key was seen: nothing new started and nothing new will be paid */
  started: boolean;
  /** resolves when the background job has finished (tests await it; the route does not) */
  done: Promise<void>;
}

/**
 * Starts ONE generation for the member. The photo is held in memory only: it is handed to the generator, and in `finally` the buffer is
 * overwritten with zeros and the reference dropped, whether the attempt worked or not. It is never written to the database, the object
 * store or a log. Order of checks (cheapest first): profile / age, running job, idempotency, daily limit, total cost cap.
 */
export async function startFigureJob(d: FigureDeps, userId: string, photo: Buffer, o: { idemKey?: string | null } = {}): Promise<StartResult> {
  const fail = (e: unknown): never => {
    photo.fill(0); // refused before a job existed: the bytes are still gone
    throw e;
  };
  if (!d.generator) return fail(new CoreError('FEATURE_DISABLED', 'Face photos are not open yet'));
  const kind = sniffImage(photo);
  if (!kind) return fail(new CoreError('BAD_REQUEST', 'Invalid photo', undefined, { field: 'photo', reason: photo.length === 0 ? 'empty' : 'bad_type' }));
  if (photo.length > d.cfg.FIGURE_MAX_PHOTO_BYTES) return fail(new CoreError('BAD_REQUEST', 'Invalid photo', undefined, { field: 'photo', reason: 'too_large' }));
  const now = d.clock();
  await settleStale(d, userId);

  let jobId: string;
  let earsId: string;
  let glassesId: string;
  try {
    const out = await d.db.transaction(async (tx) => {
      const [u] = await tx.select().from(users).where(eq(users.id, userId)).for('update').limit(1);
      if (!u) throw new CoreError('UNAUTHENTICATED', 'Login required');
      if (o.idemKey) {
        const [same] = await tx.select().from(figureJobs).where(and(eq(figureJobs.userId, userId), eq(figureJobs.idemKey, o.idemKey))).limit(1);
        // a failed job never blocks a retry: only a job that is still running or delivered answers as "the same"
        if (same && same.state !== 'failed') return { existing: true as const };
        if (same) await tx.update(figureJobs).set({ idemKey: null }).where(eq(figureJobs.id, same.id)); // the key (unique per member) moves to the new attempt
      }
      // the profile decides who may do this: an adult face profile with ears, saved before the photo is sent (adult path only)
      const tier = ageTierOf(u.birthYear, u.birthMonth, now);
      if (u.avatarKind !== 'face' || !u.earsId || !u.glassesId) throw new CoreError('STATE_CONFLICT', 'Save the face profile first', undefined, { field: 'profile', reason: 'face_profile_required' });
      if (tier !== 'adult') throw new CoreError('AGE_RESTRICTED', 'Not open for this age group yet', undefined, { field: 'avatar', reason: 'tier_not_allowed' });
      const [running] = await tx.select({ id: figureJobs.id }).from(figureJobs).where(and(eq(figureJobs.userId, userId), eq(figureJobs.state, 'generating'))).limit(1);
      if (running) throw new CoreError('STATE_CONFLICT', 'A figure is already being made', undefined, { field: 'job', reason: 'job_running' });
      if ((await avatarRoomYen(tx as unknown as Db, d.cfg.AVATAR_USER_CAP_YEN, userId)) < 5) throw new CoreError('RATE_LIMITED', 'Avatar budget used up', undefined, { field: 'job', reason: 'avatar_cap' });
      if ((await usedToday({ db: tx as unknown as Db, clock: d.clock }, userId)) >= d.cfg.FIGURE_DAILY_LIMIT) throw new CoreError('RATE_LIMITED', 'Daily limit reached', undefined, { field: 'job', reason: 'daily_limit' });
      const [spent] = await tx.select({ c: sql<number>`coalesce(sum(${figureJobs.costCents}), 0)::int` }).from(figureJobs);
      // every job that is running now may still cost up to the per-person cap
      const [live] = await tx.select({ n: sql<number>`count(*)::int` }).from(figureJobs).where(eq(figureJobs.state, 'generating'));
      if ((spent?.c ?? 0) / 100 + (live?.n ?? 0) * d.cfg.FIGURE_USER_CAP_YEN + d.cfg.FIGURE_USER_CAP_YEN > d.cfg.FIGURE_TOTAL_CAP_YEN) throw new CoreError('RATE_LIMITED', 'Generation budget used up', undefined, { field: 'job', reason: 'budget_exhausted' });
      const id = uuidv7(now.getTime());
      if (d.billing?.enabled) {
        // no remake: a member who already has a delivered figure cannot pay for another; the maximum is held in the SAME transaction as the job row (MANA_SHORT rolls both back)
        if (u.figureVersion != null) throw new CoreError('STATE_CONFLICT', 'The avatar is already made', undefined, { field: 'avatar', reason: 'avatar_already_made' });
        await d.billing.holdForFigure(tx as unknown as Db, userId, id, !!d.headWillRun?.());
      }
      await tx.insert(figureJobs).values({ id, userId, state: 'generating', earsId: u.earsId, idemKey: o.idemKey ?? null, test: u.test, createdAt: now });
      return { existing: false as const, id, earsId: u.earsId, glassesId: u.glassesId };
    });
    if (out.existing) {
      photo.fill(0);
      const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
      return { status: await figureStatus(d, u), started: false, done: Promise.resolve() };
    }
    jobId = out.id;
    earsId = out.earsId;
    glassesId = out.glassesId;
  } catch (e) {
    return fail(e);
  }

  const done = runJob(d, userId, jobId, photo, earsId, glassesId);
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  return { status: await figureStatus(d, u), started: true, done };
}

/** the background part: generate (one retry for a provider failure), store ONLY the finished files, record the outcome, and always drop the photo */
async function runJob(d: FigureDeps, userId: string, jobId: string, photo: Buffer, earsId: string, glassesId: string): Promise<void> {
  const log = d.log ?? (() => undefined);
  const t0 = Date.now();
  let paidYen = 0;
  let attempts = 0;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), d.cfg.FIGURE_TIMEOUT_SECONDS * 1000);
  try {
    let result: Awaited<ReturnType<FigureGenerator['generate']>> | null = null;
    let lastCode = 'upstream';
    for (let tr = 1; tr <= 2 && !result; tr++) {
      attempts = tr;
      try {
        result = await d.generator!.generate({ photo, earsId, glassesId }, { signal: ac.signal });
        paidYen += result.yen;
      } catch (e) {
        const fe = e instanceof FigureError ? e : new FigureError('upstream', 'unexpected error');
        paidYen += fe.spentYen;
        lastCode = fe.code;
        // one retry, only for a provider / timeout failure, never past the per-person cap, never after the overall deadline
        const again = (fe.code === 'upstream' || fe.code === 'timeout') && fe.retryable && !ac.signal.aborted && paidYen + 6 <= d.cfg.FIGURE_USER_CAP_YEN;
        if (!again) break;
      }
    }
    if (!result) {
      await d.db.update(figureJobs).set({ state: 'failed', errorCode: lastCode, attempts, costCents: Math.round(paidYen * 100), seconds: (Date.now() - t0) / 1000, finishedAt: d.clock() }).where(eq(figureJobs.id, jobId));
      log({ msg: 'figure job failed', jobId, code: lastCode, attempts });
      await d.billing?.finishFigure(userId, jobId, { delivered: false, costYen: paidYen });
      return;
    }
    const version = await store(d, userId, result.full, result.thumb);
    await d.db.update(figureJobs).set({ state: 'ready', attempts, costCents: Math.round(paidYen * 100), route: result.route, seconds: result.seconds, version, finishedAt: d.clock() }).where(eq(figureJobs.id, jobId));
    log({ msg: 'figure job ready', jobId, version, attempts, route: result.route, yen: +paidYen.toFixed(2) });
    await d.billing?.finishFigure(userId, jobId, { delivered: true, costYen: paidYen });
    try { d.onFigureReady?.(userId, result.full); } catch { /* the figure is done whatever the head does */ }
  } catch (e) {
    log({ msg: 'figure job error', jobId, name: (e as Error).name });
    await d.db.update(figureJobs).set({ state: 'failed', errorCode: 'internal', attempts, costCents: Math.round(paidYen * 100), finishedAt: d.clock() }).where(eq(figureJobs.id, jobId)).catch(() => undefined);
    await d.billing?.finishFigure(userId, jobId, { delivered: false, costYen: paidYen });
  } finally {
    clearTimeout(timer);
    photo.fill(0); // the original photo is discarded right after the attempt (success or failure)
  }
}

/** writes the two finished files, registers them as media + head_assets (tiers fig / figt), points the user at them, removes the previous figure */
async function store(d: FigureDeps, userId: string, full: Buffer, thumb: Buffer): Promise<number> {
  const now = d.clock();
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u || u.status !== 'active') throw new Error('account closed'); // stage 5C: a deleted or suspended member gets no new files (the job fails)
  const version = (u?.figureVersion ?? 0) + 1;
  const shard = userId.slice(0, 2);
  const keyOf = (tier: 'fig' | 'figt') => `h/${shard}/${userId}/${version}/${tier}.webp`;
  await d.backend.putObject(keyOf('fig'), full, 'image/webp');
  await d.backend.putObject(keyOf('figt'), thumb, 'image/webp');
  const old = u?.figureKey ? [u.figureKey, u.figureThumbKey, ...Object.values(u.robeFigure?.done ?? {})].filter((k): k is string => !!k) : []; // the repainted variants belong to the old figure
  await d.db.transaction(async (tx) => {
    for (const [tier, buf, w, h] of [['fig', full, 512, 768], ['figt', thumb, 256, 384]] as const) {
      const id = uuidv7(now.getTime());
      await tx.insert(media).values({ id, ownerId: userId, kind: 'image', mime: 'image/webp', bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), storageKey: keyOf(tier), state: 'ready', meta: { mime: 'image/webp', width: w, height: h, figure: true }, test: u?.test ?? false, createdAt: now });
      await tx.insert(headAssets).values({ userId, version, tier, mediaId: id, fit: null, status: 'ready', test: u?.test ?? false });
    }
    await tx.update(users).set({ figureVersion: version, figureKey: keyOf('fig'), figureThumbKey: keyOf('figt'), robeFigure: null, updatedAt: now }).where(eq(users.id, userId));
    if (old.length) await tx.update(media).set({ state: 'deleted' }).where(and(eq(media.ownerId, userId), inArray(media.storageKey, old)));
  });
  for (const k of old) await d.backend.remove(k).catch(() => undefined);
  return version;
}

/** removes the member's figure (photo deletion / account deletion flows call this) */
export async function removeFigure(d: Pick<FigureDeps, 'db' | 'backend' | 'clock'>, userId: string): Promise<void> {
  const [u] = await d.db.select().from(users).where(eq(users.id, userId)).limit(1);
  const keys = [u?.figureKey, u?.figureThumbKey, ...Object.values(u?.robeFigure?.done ?? {})].filter((k): k is string => !!k); // + the robe-repainted variants
  if (!keys.length) return;
  await d.db.transaction(async (tx) => {
    await tx.update(users).set({ figureVersion: null, figureKey: null, figureThumbKey: null, robeFigure: u?.robeFigure ? { v: 0, done: {}, yen: u.robeFigure.yen ?? 0 } : null, updatedAt: d.clock() }).where(eq(users.id, userId)); // the variants go, the money spent stays counted (cap + settlement)
    await tx.update(media).set({ state: 'deleted' }).where(and(eq(media.ownerId, userId), inArray(media.storageKey, keys)));
  });
  for (const k of keys) await d.backend.remove(k).catch(() => undefined);
}


