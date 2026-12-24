import { createHash } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { WorkCreateBody } from '@obolo/core-types';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { authIdentities, events, figureJobs, friendships, head3dJobs, media, users, works } from '../db/schema';
import { closeAccount, purgeUser } from '../account/delete';
import { hmac, normalizeEmail } from '../auth/native';
import { getOrCreateDm, sendMessage } from '../chat/service';
import { rows, uid } from '../chat/sql';
import { assertPhotoConsent, startFigureJob, type FigureDeps } from '../figure/service';
import { startHead3dJob, type Head3dDeps } from '../head3d/service';
import { uuidv5, uuidv7 } from '../ids';
import { userPrefix } from '../obs/log';
import type { MediaBackend } from '../media/backend';
import { storageKeyOf } from '../media/service';
import { moneyConfigOf } from '../money/context';
import { recordEvent } from '../obs/events';
import { placeItem } from '../placement/service';
import { putProfile } from '../profile/service';
import { createWork } from '../works/create';
import { PortraitError, type PortraitMaker } from './portrait';
import { CAST, CAST_NAMESPACE, COLOUR_HEX, EST, MAX_GEN, castIdOf, profileBodyOf, type CastMember } from './roster';

type UserRow = typeof users.$inferSelect;
type Log = (l: Record<string, unknown>) => void;
/** the small part of `sharp` the work pictures need */
export type SharpLike = (i?: unknown) => { webp(o?: unknown): { toBuffer(): Promise<Buffer> } };

export interface CastDeps {
  db: Db;
  clock: () => Date;
  cfg: CoreConfig;
  backend: MediaBackend;
  /** the portrait maker; null in a free (dry / reset) run: a paid step then stops with `no_portrait_maker` */
  portrait: PortraitMaker | null;
  figure: FigureDeps;
  head: Head3dDeps | null;
  sharp: SharpLike | null;
  log: Log;
  /** how long to wait for a job a crashed earlier run left running (ms) */
  waitLiveMs?: number;
}

export type MemberStatus = 'done' | 'cap' | 'figure_failed' | 'head_failed' | 'portrait_failed' | 'skipped_no_generator' | 'error';
export interface MemberReport {
  slug: string;
  id: string;
  gen: number;
  status: MemberStatus;
  /** what this run did, in order */
  steps: string[];
  yen: number;
  detail?: string;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// hero + generation
// ---------------------------------------------------------------------------------------------------------------------------------

/** the owner's account, found by the e-mail's login hash exactly like a login does (no address is ever stored, logged or returned) */
export async function findHero(db: Db, pepper: string, email: string): Promise<UserRow | null> {
  const e = normalizeEmail(email);
  if (!e) return null;
  const eh = hmac({ cfg: { AUTH_PEPPER: pepper } } as never, 'email', e);
  const [ident] = await db.select().from(authIdentities).where(and(eq(authIdentities.kind, 'email'), eq(authIdentities.identifierHash, eh))).limit(1);
  if (!ident) return null;
  const [u] = await db.select().from(users).where(eq(users.id, ident.userId)).limit(1);
  return u && u.status === 'active' ? u : null;
}

/** the 8-hex prefix as the owner sees it: EITHER the start of the user id OR the `user=` value of the request logs (sha256 of the id text, first 8 hex, obs/log.ts userPrefix) */
export async function matchPrefix(db: Db, prefix: string): Promise<Array<{ id: string; via: 'id' | 'log hash' }>> {
  const p = prefix.trim().toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(p)) return [];
  const cast = new Set(allCastIds());
  const all = await db.select({ id: users.id }).from(users).where(and(eq(users.status, 'active'), eq(users.kind, 'member')));
  return all.filter((u) => !cast.has(u.id)).flatMap((u): Array<{ id: string; via: 'id' | 'log hash' }> => (u.id.toLowerCase().startsWith(p) ? [{ id: u.id, via: 'id' as const }] : userPrefix(u.id) === p ? [{ id: u.id, via: 'log hash' as const }] : []));
}

/** safe facts to confirm an account is the right one (never an e-mail, never a full id) */
export interface AccountFacts { id8: string; created: string; avatarKind: string | null; figure: 'none' | 'failed' | 'ready'; head3d: boolean; friends: number; lastSeen: string | null }
export async function accountFacts(db: Db, u: UserRow): Promise<AccountFacts> {
  const [j] = await rows<{ state: string }>(db, sql`SELECT state FROM figure_jobs WHERE user_id = ${uid(u.id)} ORDER BY created_at DESC LIMIT 1`);
  const [f] = await rows<{ n: string }>(db, sql`SELECT count(*)::text AS n FROM friendships WHERE user_id = ${uid(u.id)} AND status = 'mutual'`);
  return { id8: u.id.slice(0, 8), created: u.createdAt.toISOString().slice(0, 10), avatarKind: u.avatarKind, figure: u.figureVersion != null ? 'ready' : j?.state === 'failed' ? 'failed' : 'none', head3d: u.head3dVersion != null, friends: Number(f?.n ?? 0), lastSeen: u.lastSeenAt ? u.lastSeenAt.toISOString().slice(0, 10) : null };
}

/** the hero by the 8-hex prefix: the union (id start or log hash) must match exactly ONE active non-cast member */
export async function findHeroByPrefix(db: Db, prefix: string): Promise<(UserRow & { via: 'id' | 'log hash' }) | null> {
  const m = await matchPrefix(db, prefix);
  return m.length === 1 ? { ...(await userOf(db, m[0].id)), via: m[0].via } : null;
}

/** every id any generation of the cast may have: the reset and the "is this a cast member" guards use it */
export const allCastIds = (): string[] => CAST.flatMap((m) => Array.from({ length: MAX_GEN }, (_, g) => castIdOf(m.slug, g)));

/** the generation to work in: the newest one that still has an ACTIVE row (resume), else the first one never used (a reset leaves anonymous tombstones behind) */
export async function currentGen(db: Db, slug: string): Promise<number> {
  const ids = Array.from({ length: MAX_GEN }, (_, g) => castIdOf(slug, g));
  const have = await db.select({ id: users.id, status: users.status }).from(users).where(inArray(users.id, ids));
  const byId = new Map(have.map((r) => [r.id, r.status] as const));
  let used = -1;
  for (let g = 0; g < MAX_GEN; g++) {
    const s = byId.get(ids[g]);
    if (s === 'active') return g;
    if (s) used = g;
  }
  return used + 1;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// budget
// ---------------------------------------------------------------------------------------------------------------------------------

/** what the paid steps may still spend in this run (one number across the parallel members; a step reserves its estimate first and settles to the real cost) */
export class Budget {
  committed: number;
  constructor(readonly max: number, spentBefore: number) { this.committed = spentBefore; }
  reserve(est: number): boolean {
    if (this.committed + est > this.max) return false;
    this.committed += est;
    return true;
  }
  settle(est: number, actual: number): void { this.committed += actual - est; }
  get left(): number { return Math.max(0, +(this.max - this.committed).toFixed(2)); }
}

/** yen already spent on these members: portraits (events) + figure and head jobs (the providers' own cost fields) */
export async function castSpentYen(db: Db, ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const [f] = await db.select({ c: sql<number>`coalesce(sum(${figureJobs.costCents}), 0)::int` }).from(figureJobs).where(inArray(figureJobs.userId, ids));
  const [h] = await db.select({ c: sql<number>`coalesce(sum(${head3dJobs.costCents}), 0)::int` }).from(head3dJobs).where(inArray(head3dJobs.userId, ids));
  const ev = await db.select({ d: events.data }).from(events).where(and(eq(events.type, 'cast.portrait'), inArray(events.ref, ids)));
  const p = ev.reduce((s, e) => s + Number((e.d as { yen?: number }).yen ?? 0), 0);
  return +((f?.c ?? 0) / 100 + (h?.c ?? 0) / 100 + p).toFixed(2);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// one member
// ---------------------------------------------------------------------------------------------------------------------------------

const live = async (db: Db, id: string, table: 'figure_jobs' | 'head3d_jobs'): Promise<boolean> => {
  const q = table === 'figure_jobs' ? sql`SELECT 1 AS x FROM figure_jobs WHERE user_id = ${uid(id)} AND state = 'generating' LIMIT 1` : sql`SELECT 1 AS x FROM head3d_jobs WHERE user_id = ${uid(id)} AND state IN ('queued', 'running') LIMIT 1`;
  return (await rows(db, q)).length > 0;
};

/** a job an earlier (crashed) run left running: wait for it (it may still finish in another process), up to waitLiveMs; the services' own stale rule then ends it */
async function waitIdle(d: CastDeps, id: string, table: 'figure_jobs' | 'head3d_jobs'): Promise<void> {
  const until = Date.now() + (d.waitLiveMs ?? 60_000);
  while ((await live(d.db, id, table)) && Date.now() < until) await new Promise((r) => setTimeout(r, 2000));
}

async function lastJobCode(db: Db, id: string, table: 'figure_jobs' | 'head3d_jobs'): Promise<string> {
  const r = await rows<{ error_code: string | null }>(db, table === 'figure_jobs' ? sql`SELECT error_code FROM figure_jobs WHERE user_id = ${uid(id)} ORDER BY created_at DESC LIMIT 1` : sql`SELECT error_code FROM head3d_jobs WHERE user_id = ${uid(id)} ORDER BY created_at DESC LIMIT 1`);
  return r[0]?.error_code ?? 'unknown';
}

const userOf = async (db: Db, id: string): Promise<UserRow> => (await db.select().from(users).where(eq(users.id, id)).limit(1))[0];

/** a small abstract picture in the member's colour (no text, no face), the cast's "work" */
async function workPicture(sharp: SharpLike, m: CastMember, variant: number): Promise<Buffer> {
  const c = COLOUR_HEX[m.memberColor];
  const h = createHash('sha256').update(`${m.slug}:${variant}`).digest();
  const circles = Array.from({ length: 5 }, (_, i) => `<circle cx="${80 + (h[i] % 160) * 3}" cy="${80 + (h[i + 5] % 160) * 3}" r="${40 + (h[i + 10] % 90)}" fill="#ffffff" fill-opacity="${0.18 + (h[i + 15] % 30) / 100}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#fdf6ec"/></linearGradient></defs><rect width="768" height="768" fill="url(#g)"/>${circles}</svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer();
}

/** stores one finished picture as the member's own media (same rows a figure or an upload makes) and returns its id; deterministic, so a second run reuses it */
async function ensureMedia(d: CastDeps, ownerId: string, name: string, buf: () => Promise<Buffer>): Promise<string> {
  const id = uuidv5(`cast:media:${ownerId}:${name}`, CAST_NAMESPACE);
  const [have] = await d.db.select({ id: media.id, state: media.state }).from(media).where(eq(media.id, id)).limit(1);
  if (have?.state === 'ready') return id;
  const b = await buf();
  const key = storageKeyOf(ownerId, id, 'image/webp');
  await d.backend.putObject(key, b, 'image/webp');
  await d.db.insert(media).values({ id, ownerId, kind: 'image', mime: 'image/webp', bytes: b.length, sha256: createHash('sha256').update(b).digest('hex'), storageKey: key, state: 'ready', meta: { mime: 'image/webp', width: 768, height: 768 }, test: false, createdAt: d.clock() })
    .onConflictDoUpdate({ target: media.id, set: { state: 'ready' } });
  return id;
}

/** the avatar part: user -> profile -> portrait -> figure job -> 3D head job. Stops at the first step that fails; every step is skipped when its result already exists */
async function makeAvatar(d: CastDeps, m: CastMember, id: string, gen: number, budget: Budget, rep: MemberReport): Promise<boolean> {
  const now = d.clock();
  const [exists] = await d.db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
  if (!exists) {
    await d.db.insert(users).values({ id, displayName: 'メンバー', kind: 'member', test: false, status: 'active', createdAt: now, updatedAt: now }).onConflictDoNothing();
    await recordEvent(d.db, { actorId: null, type: 'cast.seeded', ref: id, data: { slug: m.slug, gen, synthetic: true, by: 'operator' }, test: false });
    rep.steps.push('user');
  }
  const profileDeps = { db: d.db, cfg: d.cfg, clock: d.clock };
  const before = await userOf(d.db, id);
  await putProfile(profileDeps, id, profileBodyOf(m));
  if (before.profileCompletedAt == null) rep.steps.push('profile');

  let u = await userOf(d.db, id);
  if (u.figureVersion == null) {
    await waitIdle(d, id, 'figure_jobs');
    u = await userOf(d.db, id);
  }
  if (u.figureVersion == null) {
    if (!d.portrait || !d.figure.generator) { rep.status = 'skipped_no_generator'; rep.detail = 'no portrait maker or figure generator'; return false; }
    if (!budget.reserve(EST.photo + EST.figure)) { rep.status = 'cap'; rep.detail = `max_yen reached (left ${budget.left})`; return false; }
    await assertPhotoConsent(d.figure, id);
    let photo: Buffer;
    try {
      const p = await d.portrait.make(m);
      photo = p.photo;
      budget.settle(EST.photo, p.yen);
      rep.yen += p.yen;
      await recordEvent(d.db, { actorId: null, type: 'cast.portrait', ref: id, data: { yen: p.yen }, test: false });
      rep.steps.push('portrait');
    } catch (e) {
      const spent = e instanceof PortraitError ? e.spentYen : 0;
      budget.settle(EST.photo + EST.figure, spent);
      rep.yen += spent;
      if (spent) await recordEvent(d.db, { actorId: null, type: 'cast.portrait', ref: id, data: { yen: spent, failed: true }, test: false });
      rep.status = 'portrait_failed';
      rep.detail = e instanceof PortraitError ? e.code : 'error';
      return false;
    }
    const attempt = (await rows<{ n: string }>(d.db, sql`SELECT count(*)::text AS n FROM figure_jobs WHERE user_id = ${uid(id)}`))[0]?.n ?? '0';
    const figBefore = await jobYen(d.db, id, 'figure_jobs');
    const r = await startFigureJob(d.figure, id, photo, { idemKey: `cast:fig:g${gen}:${attempt}` });
    await r.done;
    u = await userOf(d.db, id);
    const figPaid = +((await jobYen(d.db, id, 'figure_jobs')) - figBefore).toFixed(2);
    budget.settle(EST.figure, figPaid);
    rep.yen += figPaid;
    if (u.figureVersion == null) {
      rep.status = 'figure_failed';
      rep.detail = await lastJobCode(d.db, id, 'figure_jobs');
      return false;
    }
    rep.steps.push('figure');
  }

  if (u.head3dVersion == null) {
    if (!d.head || !d.head.modeller || !d.head.deriver) { rep.status = 'skipped_no_generator'; rep.detail = 'no 3D head generator'; return false; }
    await waitIdle(d, id, 'head3d_jobs');
    u = await userOf(d.db, id);
    if (u.head3dVersion == null) {
      if (!budget.reserve(EST.head)) { rep.status = 'cap'; rep.detail = `max_yen reached (left ${budget.left})`; return false; }
      const headBefore = await jobYen(d.db, id, 'head3d_jobs');
      try {
        const r = await startHead3dJob(d.head, id, { idemKey: `cast:head:g${gen}:${Date.now()}` });
        await r.done;
      } finally {
        const paid = +((await jobYen(d.db, id, 'head3d_jobs')) - headBefore).toFixed(2);
        budget.settle(EST.head, paid);
        rep.yen += paid;
      }
      u = await userOf(d.db, id);
      if (u.head3dVersion == null) {
        rep.status = 'head_failed';
        rep.detail = await lastJobCode(d.db, id, 'head3d_jobs');
        return false;
      }
      rep.steps.push('head');
    }
  }
  return true;
}

/** yen the member's jobs of one kind have cost so far (the providers' own cost fields, hundredths of a yen in the table) */
const jobYen = async (db: Db, id: string, table: 'figure_jobs' | 'head3d_jobs'): Promise<number> =>
  ((await rows<{ c: number }>(db, table === 'figure_jobs' ? sql`SELECT coalesce(sum(cost_cents), 0)::int AS c FROM figure_jobs WHERE user_id = ${uid(id)}` : sql`SELECT coalesce(sum(cost_cents), 0)::int AS c FROM head3d_jobs WHERE user_id = ${uid(id)}`))[0]?.c ?? 0) / 100;

/** friendship with the hero + the extra data (chat lines, works, placement): only for a member whose avatar is complete (nobody half-made is ever visible) */
async function makeRelations(d: CastDeps, m: CastMember, id: string, hero: UserRow, index: number, rep: MemberReport): Promise<void> {
  const now = d.clock();
  const at = new Date(now.getTime() + index * 1000);
  const [have] = await d.db.select({ x: friendships.userId }).from(friendships).where(and(eq(friendships.userId, hero.id), eq(friendships.friendId, id), eq(friendships.status, 'mutual'))).limit(1);
  if (!have) {
    await d.db.insert(friendships).values([
      { userId: hero.id, friendId: id, status: 'mutual', test: hero.test, createdAt: at },
      { userId: id, friendId: hero.id, status: 'mutual', test: hero.test, createdAt: at },
    ]).onConflictDoUpdate({ target: [friendships.userId, friendships.friendId], set: { status: 'mutual' } });
    await recordEvent(d.db, { actorId: null, type: 'cast.friend', ref: id, data: {}, test: false });
    rep.steps.push('friend');
  }
  const me = await userOf(d.db, id);
  const money = { ...moneyConfigOf(d.cfg), test: false }; // the cast is never a test row (the real service refuses to start with one)

  // works: one posted (flies on Jupiter, can be sent as a card), one private (stays in the member's own Bluena)
  const works2: { posted: string | null; private: string | null } = { posted: null, private: null };
  if (d.sharp) {
    for (const [i, kind] of (['posted', 'private'] as const).entries()) {
      const mediaId = await ensureMedia(d, id, `work-${kind}`, () => workPicture(d.sharp!, m, i));
      const body = WorkCreateBody.parse({ kind: 'art', title: m.works[kind], mediaId, tags: [], post: kind === 'posted', price: 0 });
      const r = await createWork(d.db, money, { ownerId: id, body, createKey: `cast:work:${kind}`, now: new Date(now.getTime() - (2 - i) * 3600_000) });
      works2[kind] = r.work.id;
      if (r.created) rep.steps.push(`work-${kind}`);
    }
  }

  // chat: three lines from the member to the hero, then the posted work as a card (each with a fixed Idempotency-Key: a second run adds nothing)
  const ctxAt = (t: Date) => ({ db: d.db, clock: () => t, mediaBase: d.cfg.MEDIA_PUBLIC_BASE });
  // the chat starts BEFORE its first line (a member only sees lines from the time they joined)
  const thread = await getOrCreateDm(ctxAt(new Date(now.getTime() - 6 * 3600_000)), me, hero.id);
  const sends = [
    ...m.lines.map((text, i) => ({ body: { kind: 'text' as const, text }, key: `cast:m${i}`, ago: (4 - i) * 11 })),
    ...(works2.posted ? [{ body: { kind: 'work' as const, workId: works2.posted, text: m.works.posted }, key: 'cast:work-card', ago: 2 }] : []),
  ];
  for (const s of sends) {
    const r = await sendMessage(ctxAt(new Date(now.getTime() - s.ago * 60_000)), me, thread, s.body, s.key);
    if (!r.replay) rep.steps.push(`say:${s.key.slice(5)}`);
  }

  // placement: one catalogue item on the member's own planet
  const [placed] = await rows<{ n: string }>(d.db, sql`SELECT count(*)::text AS n FROM placements WHERE user_id = ${uid(id)}`);
  if (Number(placed?.n ?? 0) === 0) {
    await placeItem(d.db, { userId: id, spot: 's1', item: m.item, rot: 0, now, ifMatch: null, test: false });
    rep.steps.push('placement');
  }
}

export async function seedMember(d: CastDeps, hero: UserRow, m: CastMember, index: number, budget: Budget): Promise<MemberReport> {
  const gen = await currentGen(d.db, m.slug);
  const id = castIdOf(m.slug, gen);
  const rep: MemberReport = { slug: m.slug, id, gen, status: 'error', steps: [], yen: 0 };
  try {
    if (!(await makeAvatar(d, m, id, gen, budget, rep))) return rep;
    await makeRelations(d, m, id, hero, index, rep);
    rep.status = 'done';
  } catch (e) {
    rep.status = 'error';
    rep.detail = e instanceof Error ? `${e.name}: ${e.message.slice(0, 160)}` : 'error';
  }
  d.log({ msg: 'cast member', slug: m.slug, id: id.slice(0, 8), gen, status: rep.status, steps: rep.steps.join(','), yen: +rep.yen.toFixed(2), ...(rep.detail ? { detail: rep.detail } : {}) });
  return rep;
}

/** runs the members `par` at a time (at most 2 heads at once: HEAD3D_MAX_CONCURRENT) */
export async function seedCast(d: CastDeps, hero: UserRow, o: { members: readonly CastMember[]; maxYen: number; par: number }): Promise<MemberReport[]> {
  const ids = await Promise.all(o.members.map(async (m) => castIdOf(m.slug, await currentGen(d.db, m.slug))));
  const budget = new Budget(o.maxYen, await castSpentYen(d.db, ids));
  const out: MemberReport[] = new Array(o.members.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= o.members.length) return;
      out[i] = await seedMember(d, hero, o.members[i], CAST.findIndex((c) => c.slug === o.members[i].slug), budget);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(o.par, o.members.length)) }, worker));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// reset + old accounts + status
// ---------------------------------------------------------------------------------------------------------------------------------

/** deletes the whole cast through the account-deletion path (close + purge: files, rows, friends, chat tombstones) and then removes their now-empty direct chats with the hero */
export async function resetCast(d: CastDeps, hero: UserRow | null, only?: readonly string[]): Promise<{ purged: number; waiting: number }> {
  const slugs = only?.length ? CAST.filter((c) => only.includes(c.slug)).map((c) => c.slug) : CAST.map((c) => c.slug);
  const ids = slugs.flatMap((s) => Array.from({ length: MAX_GEN }, (_, g) => castIdOf(s, g)));
  const found = await d.db.select({ id: users.id, status: users.status }).from(users).where(and(inArray(users.id, ids), sql`(${users.status} <> 'deleted' OR ${users.purgedAt} IS NULL)`));
  let purged = 0, waiting = 0;
  for (const f of found) {
    await closeAccount(d, f.id, 'admin');
    const ok = await purgeUser({ db: d.db, backend: d.backend, clock: d.clock }, f.id);
    if (ok) purged++; else waiting++;
    // the direct chat with the hero would only show a deleted member: take the chat itself away
    const th = await rows<{ id: string }>(d.db, sql`SELECT t.id FROM threads t JOIN thread_members a ON a.thread_id = t.id AND a.user_id = ${uid(f.id)} WHERE t.type = 'dm'`);
    for (const t of th) {
      await d.db.execute(sql`UPDATE reports SET message_id = NULL, thread_id = NULL WHERE thread_id = ${uid(t.id)}`);
      await d.db.execute(sql`DELETE FROM collects WHERE source_message_id IN (SELECT id FROM messages WHERE thread_id = ${uid(t.id)})`);
      await d.db.execute(sql`UPDATE threads SET last_message_id = NULL WHERE id = ${uid(t.id)}`);
      await d.db.execute(sql`DELETE FROM messages WHERE thread_id = ${uid(t.id)}`);
      await d.db.execute(sql`DELETE FROM thread_members WHERE thread_id = ${uid(t.id)}`);
      await d.db.execute(sql`DELETE FROM threads WHERE id = ${uid(t.id)}`);
    }
    // the cast's own works / private items were cleared by the purge (soft); the work rows stay as the anonymous rows deletion always leaves
    await recordEvent(d.db, { actorId: null, type: 'cast.reset', ref: f.id, data: { ok }, test: false });
  }
  void hero;
  return { purged, waiting };
}

export interface OldAccountInfo { prefix: string; found: number; via?: 'id' | 'log hash'; facts?: AccountFacts; id8?: string; isHero?: boolean; complete?: boolean; hasFigure?: boolean; hasHead?: boolean; createdAt?: string; action: 'listed' | 'deleted' | 'refused'; why?: string }

/**
 * The owner's earlier half-made accounts (given by the first 8 characters of the user id). Never the hero, never a cast member, never a member who has a finished 3D head; a prefix
 * that matches more or less than one account is refused. `really` = false only lists (the dry stage).
 */
export async function handleOldAccounts(d: CastDeps, hero: UserRow, prefixes: readonly string[], really: boolean): Promise<OldAccountInfo[]> {
  const out: OldAccountInfo[] = [];
  for (const raw of prefixes) {
    const prefix = raw.trim().toLowerCase();
    if (!/^[0-9a-f]{8}$/.test(prefix)) { out.push({ prefix: raw.slice(0, 12), found: 0, action: 'refused', why: 'not 8 hex characters' }); continue; }
    const hits = await matchPrefix(d.db, prefix);
    if (hits.length !== 1) { out.push({ prefix, found: hits.length, action: 'refused', why: hits.length ? 'more than one match' : 'no active member with this id / log hash' }); continue; }
    const u = await userOf(d.db, hits[0].id);
    const info: OldAccountInfo = { prefix, found: 1, via: hits[0].via, facts: await accountFacts(d.db, u), id8: u.id.slice(0, 8), isHero: u.id === hero.id, complete: u.profileCompletedAt != null, hasFigure: u.figureVersion != null, hasHead: u.head3dVersion != null, createdAt: u.createdAt.toISOString(), action: 'listed' };
    if (u.id === hero.id) { out.push({ ...info, action: 'refused', why: 'this is the account of the owner e-mail (kept)' }); continue; }
    if (allCastIds().includes(u.id)) { out.push({ ...info, action: 'refused', why: 'a cast member (use reset)' }); continue; }
    if (u.head3dVersion != null) { out.push({ ...info, action: 'refused', why: 'has a finished 3D head: not half-made, not deleted automatically' }); continue; }
    if (really) {
      await closeAccount(d, u.id, 'admin');
      const ok = await purgeUser({ db: d.db, backend: d.backend, clock: d.clock }, u.id);
      out.push({ ...info, action: ok ? 'deleted' : 'refused', ...(ok ? {} : { why: 'closed; purge still waiting (the sweep finishes it)' }) });
    } else out.push(info);
  }
  return out;
}

/** a read-only picture of where each member stands (the dry stage and the end of every run print it: ids shortened, no address, no URL of a person other than their own public figure) */
export async function castStatus(d: Pick<CastDeps, 'db' | 'cfg'>, hero: UserRow | null): Promise<Array<{ slug: string; gen: number; id8: string; exists: boolean; profile: boolean; figure: boolean; head: boolean; friend: boolean; works: number; figureUrl: string | null }>> {
  const out = [];
  for (const m of CAST) {
    const gen = await currentGen(d.db, m.slug);
    const id = castIdOf(m.slug, gen);
    const [u] = await d.db.select().from(users).where(eq(users.id, id)).limit(1);
    const [f] = hero && u ? await d.db.select({ x: friendships.userId }).from(friendships).where(and(eq(friendships.userId, hero.id), eq(friendships.friendId, id), eq(friendships.status, 'mutual'))).limit(1) : [];
    const [w] = u ? await d.db.select({ n: sql<number>`count(*)::int` }).from(works).where(eq(works.ownerId, id)) : [{ n: 0 }];
    const base = d.cfg.MEDIA_PUBLIC_BASE.replace(/\/+$/, '');
    out.push({ slug: m.slug, gen, id8: id.slice(0, 8), exists: !!u && u.status === 'active', profile: !!u?.profileCompletedAt, figure: u?.figureVersion != null, head: u?.head3dVersion != null, friend: !!f, works: w?.n ?? 0, figureUrl: u?.figureThumbKey && base ? `${base}/${u.figureThumbKey}` : null });
  }
  return out;
}

export { uuidv7 };
