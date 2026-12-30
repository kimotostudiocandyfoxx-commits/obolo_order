import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  avatarSpecOf, FLY_MS, voiceTextOf, flyUntil, isSaturnGenreId, SATURN_GENRE_IDS, SATURN_OSHI_MAX, STRANGER_HIDDEN_GENRES, type OrbCollectDto, type OrbDto, type OrbFeedDto, type OrbHeardDto, type OrbSeenBody,
  type SaturnGenreId,
} from '@obolo/core-types';
import { uuidv7 } from '../ids';
import type { Db } from '../db/db';
import { media, users, works, workVersions } from '../db/schema';
import { collects, saturnOshiGenres, saturnSeen } from '../db/schema-collect';
import { CoreError, notFound } from '../errors';
import { rows, uid } from '../chat/sql';
import { effectiveFriendsOnly, mayEnter } from '../relation';
import { mediaUrl } from '../works/mapping';
import { collectWork, type BluenaCtx } from '../bluena/service';
import { oshiAmong, oshiVisibleSql, viewerSeesOshi } from '../oshi/service';
import { composeRows, type OrbCandidate } from './compose';

/**
 * My Saturn, server side (SATURN-DESIGN §b3, §d1): the orb feed, what was heard / skipped, the 推し genres and the auto-collect. The row composition itself is the pure
 * `composeRows` (compose.ts); this file only loads the candidates, remembers what was served and talks to the database.
 */
export interface SaturnCtx {
  db: Db;
  clock: () => Date;
  mediaBase: string;
  /** false = outside the core-test environment: test-flagged members are never followed / shown (app.ts) */
  testRows?: boolean;
}

/** the seed changes every 3 hours, so a reload inside a session shows the same road but a later visit a new one */
export const SEED_BUCKET_MS = 3 * 3600_000;
/** a `saturn_seen` row older than this can no longer matter (the voice's 88 h plus the 5 minute grace) and is swept */
export const SEEN_TTL_MS = FLY_MS + 12 * 3600_000;
const PER_BAND_LIMIT = 200;
const CURSOR_MAX_IDS = 150;

// ---- the viewer's 推し genres -----------------------------------------------------------------------------------------------------------

/** the viewer's followed genres in the fixed genre order (never sorted by anything else) */
export async function getOshiGenres(db: Db, userId: string): Promise<SaturnGenreId[]> {
  const r = await db.select({ g: saturnOshiGenres.genre }).from(saturnOshiGenres).where(eq(saturnOshiGenres.userId, userId));
  const have = new Set(r.map((x) => x.g));
  return SATURN_GENRE_IDS.filter((g) => have.has(g));
}

/** PUT: replaces the whole set (at most 8; a repeated id counts once). Doing it twice with the same body changes nothing. */
export async function setOshiGenres(db: Db, userId: string, genres: readonly SaturnGenreId[], test: boolean): Promise<SaturnGenreId[]> {
  const want = SATURN_GENRE_IDS.filter((g) => genres.includes(g));
  if (want.length > SATURN_OSHI_MAX) throw new CoreError('BAD_REQUEST', `At most ${SATURN_OSHI_MAX} genres`);
  await db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    await x.delete(saturnOshiGenres).where(eq(saturnOshiGenres.userId, userId));
    if (want.length) await x.insert(saturnOshiGenres).values(want.map((genre) => ({ userId, genre, test })));
  });
  return want;
}

// ---- the cursor -------------------------------------------------------------------------------------------------------------------------

const Cursor = z.object({
  /** the seed bucket the session started in */
  b: z.number().int().nonnegative(),
  /** rows served so far (continues the slot rotation) */
  r: z.number().int().nonnegative(),
  /** the work ids served in this session, so the next page never repeats them (capped) */
  ex: z.array(z.guid()).max(CURSOR_MAX_IDS),
  /** the authors of the last two rows served */
  pa: z.array(z.array(z.guid()).max(3)).max(2),
  /** the mode this cursor belongs to ('home' when absent: cursors of the first release) and its key (genre + course, or the host), so a cursor cannot be replayed across modes */
  m: z.enum(['home', 'genre', 'host']).optional(),
  k: z.string().max(120).optional(),
});
export type CursorState = z.infer<typeof Cursor>;
export const packCursor = (c: CursorState): string => Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
export function unpackCursor(raw: string): CursorState {
  try {
    return Cursor.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
  } catch {
    throw new CoreError('BAD_REQUEST', 'The cursor is not valid', undefined, { field: 'cursor', reason: 'bad_cursor' });
  }
}

// ---- loading the candidates -------------------------------------------------------------------------------------------------------------

export interface Loaded {
  candidates: OrbCandidate[];
  info: Map<string, Omit<OrbDto, 'source'>>;
}

/** the three recency bands of the 88 h window as [from, to) ages in ms (kept next to the SQL that uses them) */
export const BAND_EDGES: readonly [number, number][] = [[0, 8 * 3600_000], [8 * 3600_000, 40 * 3600_000], [40 * 3600_000, FLY_MS]];

/**
 * Who may be offered: voices posted within 88 h (`posted_at > now - 88 h`), not taken back / deleted / held by the check, whose author is an active member, not the viewer, not
 * blocked in either direction, with NO OPEN REPORT (a voice reported once is held back from the pool until an admin has reviewed it: reports.state leaves 'open'), whose audio file
 * is ready. A stranger's voice also needs the author's plaza to be public (`mayEnter`: ダチのみ authors are heard by friends only). Strangers are read per recency band in a
 * seeded order (md5 of id + seed), so the pool is bounded AND every band is represented without any popularity input.
 */
async function loadCandidates(c: SaturnCtx, viewerId: string, oshi: readonly SaturnGenreId[], now: Date, seed: string): Promise<Loaded> {
  const seesOshi = await viewerSeesOshi(c, viewerId);
  const since = new Date(now.getTime() - FLY_MS).toISOString();
  const nowIso = now.toISOString();
  const V = uid(viewerId);
  const base = sql`w.kind = 'voice' AND w.genre IS NOT NULL AND w.deleted_at IS NULL AND w.taken_back_at IS NULL AND w.check_state <> 'held'
    AND w.posted_at > ${since}::timestamptz AND w.posted_at <= ${nowIso}::timestamptz AND w.owner_id <> ${V}
    AND NOT EXISTS (SELECT 1 FROM blocks bk WHERE (bk.blocker_id = ${V} AND bk.blocked_id = w.owner_id) OR (bk.blocker_id = w.owner_id AND bk.blocked_id = ${V}))
    AND NOT EXISTS (SELECT 1 FROM reports rp WHERE rp.work_id = w.id AND rp.state = 'open')
    AND NOT EXISTS (SELECT 1 FROM saturn_seen s WHERE s.user_id = ${V} AND s.work_id = w.id)`;
  const select = sql`SELECT w.id AS id FROM works w JOIN users o ON o.id = w.owner_id AND o.status = 'active' WHERE ${base}`;
  const hashed = sql`ORDER BY md5(w.id::text || ${seed})`;
  const ids = new Set<string>();
  const add = async (q: ReturnType<typeof sql>) => void (await rows<{ id: string }>(c.db, q)).forEach((r) => ids.add(r.id));
  // friends' voices (mutual only)
  await add(sql`${select} AND EXISTS (SELECT 1 FROM friendships f WHERE f.user_id = ${V} AND f.friend_id = w.owner_id AND f.status = 'mutual') ${hashed} LIMIT 300`);
  // the people the viewer oshi'd (any genre: they are followed like friends); one SQL subquery (oshiVisibleSql), never a loop over the people
  if (seesOshi) await add(sql`${select} AND w.owner_id IN (${oshiVisibleSql(viewerId, now, c.testRows)}) ${hashed} LIMIT 300`);
  // the viewer's 推し genres, from anyone
  if (oshi.length) await add(sql`${select} AND w.genre IN (${sql.join(oshi.map((g) => sql`${g}`), sql`, `)}) ${hashed} LIMIT 300`);
  // recent strangers, per band; ぐち never comes this way
  const hidden = STRANGER_HIDDEN_GENRES.map((g) => sql`${g}`);
  for (const [from, to] of BAND_EDGES) {
    const lo = new Date(now.getTime() - to).toISOString();
    const hi = new Date(now.getTime() - from).toISOString();
    await add(sql`${select} AND w.posted_at > ${lo}::timestamptz AND w.posted_at <= ${hi}::timestamptz AND w.genre NOT IN (${sql.join(hidden, sql`, `)}) ${hashed} LIMIT ${PER_BAND_LIMIT}`);
  }
  return hydrate(c, viewerId, ids, now);
}

/** turns voice ids into candidates + orb info: the author's plaza rule (`mayEnter`) for strangers, friend / person-oshi flags, audio file ready */
export async function hydrate(c: SaturnCtx, viewerId: string, ids: Set<string>, now: Date): Promise<Loaded> {
  const V = uid(viewerId);
  if (!ids.size) return { candidates: [], info: new Map() };

  const wrows = await c.db.select().from(works).where(inArray(works.id, [...ids]));
  const owners = new Map((await c.db.select().from(users).where(inArray(users.id, [...new Set(wrows.map((w) => w.ownerId))]))).map((u) => [u.id, u]));
  const oshiPeople = await oshiAmong(c, viewerId, [...owners.keys()]);
  const friendIds = new Set((await rows<{ friend_id: string }>(c.db, sql`SELECT friend_id FROM friendships WHERE user_id = ${V} AND status = 'mutual'`)).map((r) => r.friend_id));
  const vs = await c.db.select().from(workVersions).where(inArray(workVersions.workId, wrows.map((w) => w.id)));
  const verOf = new Map(vs.map((v) => [`${v.workId}:${v.version}`, v]));
  const mediaIds = new Set<string>();
  for (const w of wrows) for (const r of verOf.get(`${w.id}:${w.currentVersion}`)?.mediaRefs ?? []) if (r.role === 'audio') mediaIds.add(r.mediaId);
  const mm = mediaIds.size ? new Map((await c.db.select().from(media).where(and(inArray(media.id, [...mediaIds]), eq(media.state, 'ready')))).map((m) => [m.id, m])) : new Map<string, typeof media.$inferSelect>();

  const candidates: OrbCandidate[] = [];
  const info = new Map<string, Omit<OrbDto, 'source'>>();
  for (const w of wrows) {
    const owner = owners.get(w.ownerId);
    const v = verOf.get(`${w.id}:${w.currentVersion}`);
    const ref = v?.mediaRefs.find((r) => r.role === 'audio');
    const m = ref ? mm.get(ref.mediaId) : undefined;
    if (!owner || !m || !w.postedAt || !isSaturnGenreId(w.genre)) continue;
    const friend = friendIds.has(owner.id);
    // a stranger is heard only while the author's plaza is open to strangers (the ダチのみ switch, forced on for under-15s)
    if (!friend && !mayEnter('guest', effectiveFriendsOnly(owner, now))) continue;
    const sec = typeof v?.payload.sec === 'number' ? v.payload.sec : typeof (m.meta as { seconds?: unknown }).seconds === 'number' ? (m.meta as { seconds: number }).seconds : 0;
    const oshiPerson = !friend && oshiPeople.has(owner.id);
    candidates.push({ workId: w.id, authorId: owner.id, genre: w.genre, postedAt: w.postedAt.getTime(), friend, ...(oshiPerson ? { oshiPerson } : {}) });
    info.set(w.id, {
      workId: w.id,
      author: { userId: owner.id, displayName: owner.displayName, avatarSpec: owner.avatarKind === 'animal' && owner.avatarId && owner.memberColor ? avatarSpecOf({ animal: owner.avatarId, colour: owner.memberColor, look: owner.avatarLook }) : null },
      genre: w.genre,
      text: voiceTextOf(v?.payload.text, w.genre),
      durationSec: sec,
      postedAt: w.postedAt.getTime(),
      flyUntil: flyUntil(w.postedAt).getTime(),
      sizeClass: sec <= 15 ? 1 : sec <= 35 ? 2 : 3,
      mediaUrl: mediaUrl(c.mediaBase, m.storageKey),
    });
  }
  return { candidates, info };
}

/** GET /v1/planets/saturn/orbs?mode=home&cursor=&rows= */
export async function orbFeed(c: SaturnCtx, viewerId: string, o: { cursor?: string; rows: number }): Promise<OrbFeedDto> {
  const now = c.clock();
  const st: CursorState = o.cursor ? unpackCursor(o.cursor) : { b: Math.floor(now.getTime() / SEED_BUCKET_MS), r: 0, ex: [], pa: [] };
  if (st.m && st.m !== 'home') throw new CoreError('BAD_REQUEST', 'The cursor belongs to another mode', undefined, { field: 'cursor', reason: 'cursor_mode' });
  const oshi = await getOshiGenres(c.db, viewerId);
  const seed = `${viewerId}:${st.b}`;
  const { candidates, info } = await loadCandidates(c, viewerId, oshi, now, seed);
  // `saturn_seen` is already applied in SQL; what this session served before is excluded here (so a page never repeats)
  const composed = composeRows(now, candidates, new Set(st.ex), seed, { id: viewerId, oshiGenres: new Set(oshi) }, { rows: o.rows, startRow: st.r, prevRows: st.pa });
  const out = composed.map((row) => ({
    rowId: `${viewerId.slice(0, 8)}-${st.b}-${row.index}`,
    orbs: row.picks.map((p) => ({ ...info.get(p.candidate.workId)!, source: p.source })),
  }));
  if (!out.length) return { rows: [], cursor: null };
  const served = composed.flatMap((r) => r.picks.map((p) => p.candidate.workId));
  const next: CursorState = {
    b: st.b,
    r: st.r + composed.length,
    ex: [...st.ex, ...served].slice(-CURSOR_MAX_IDS),
    pa: [...st.pa, ...composed.map((r) => r.picks.map((p) => p.candidate.authorId))].slice(-2),
  };
  // fewer rows than asked = the pool is dry for now: no cursor (the calm end state), the client may ask again later without one
  return { rows: out, cursor: composed.length < o.rows ? null : packCursor(next) };
}

// ---- heard / skipped / auto-collect -----------------------------------------------------------------------------------------------------

/** a voice somebody else posted (not deleted, not taken back, not held); anything else is the same 404 */
async function otherVoice(c: SaturnCtx, viewerId: string, workId: string) {
  const [w] = await c.db.select().from(works).where(eq(works.id, workId)).limit(1);
  if (!w || w.kind !== 'voice' || w.deletedAt || !w.postedAt || w.takenBackAt || w.checkState === 'held' || w.ownerId === viewerId) throw notFound('Voice not found');
  return w;
}

async function markSeen(c: SaturnCtx, viewerId: string, workId: string, action: 'heard' | 'skipped', test: boolean): Promise<void> {
  const now = c.clock();
  // a heard voice is never downgraded to skipped
  await c.db
    .insert(saturnSeen)
    .values({ userId: viewerId, workId, action, test, seenAt: now })
    .onConflictDoUpdate({ target: [saturnSeen.userId, saturnSeen.workId], set: { action: sql`CASE WHEN ${saturnSeen.action} = 'heard' THEN 'heard' ELSE excluded.action END`, seenAt: now } });
  // keep the table small: the viewer's rows that can no longer matter go (no cron needed)
  await c.db.delete(saturnSeen).where(and(eq(saturnSeen.userId, viewerId), lt(saturnSeen.seenAt, new Date(now.getTime() - SEEN_TTL_MS))));
}

/** POST /v1/planets/saturn/orbs/:workId/seen {action?: 'skipped'|'heard'}: remembers the orb so it is not offered again. Skipping NEVER collects. */
export async function recordSeen(c: SaturnCtx, viewer: { id: string; test: boolean }, workId: string, body: OrbSeenBody): Promise<{ ok: true }> {
  await otherVoice(c, viewer.id, workId);
  await markSeen(c, viewer.id, workId, body.action, viewer.test);
  return { ok: true };
}

/**
 * POST /v1/planets/saturn/orbs/:workId/picked (the orb was picked: it plays at once, like a Mario Kart item) and POST .../heard (it played to the end): both only REMEMBER the voice
 * (saturn_seen 'heard': a picked voice is consumed and not offered again) and refresh the collect grace. NEITHER collects: collecting is the explicit second tap (`collectHeard`),
 * which is valid while the voice is still playing too, so `picked` must be sent when the orb is picked. If the user does nothing the voice simply goes (not collected).
 */
export async function recordHeard(c: SaturnCtx, viewer: { id: string; test: boolean }, workId: string): Promise<OrbHeardDto> {
  await otherVoice(c, viewer.id, workId);
  await markSeen(c, viewer.id, workId, 'heard', viewer.test);
  return { heard: true };
}

/** a pure technical grace between the pick (or the end) and the collect tap (network lag, the app suspended): there is NO product deadline, the on-screen item vanishes after a few seconds by itself */
export const COLLECT_GRACE_MS = 10 * 60_000;

/**
 * POST /v1/planets/saturn/orbs/:workId/collect: the explicit second tap. Collects into the viewer's Bluena through the existing `collectWork` (so not your own, not for sale, a stranger's
 * ダチのみ plaza stays closed). Allowed for a voice the viewer PICKED or heard (saturn_seen 'heard', written by `picked` / `heard`) within the last 10 minutes (a technical grace only), regardless of the voice's 88 h window; a voice not picked,
 * or picked longer ago, is 409 STATE_CONFLICT unless it is already on the shelf (then the answer is `already`, so a retry is always safe). Idempotent. A full bag or shelf does not fail the
 * call: `collected: false` + `reason`. Skipping never reaches this route.
 */
export async function collectHeard(c: SaturnCtx, bc: BluenaCtx, viewer: { id: string }, workId: string): Promise<OrbCollectDto> {
  await otherVoice(c, viewer.id, workId);
  const [kept] = await c.db.select({ id: collects.id }).from(collects).where(and(eq(collects.userId, viewer.id), eq(collects.workId, workId))).limit(1);
  if (!kept) {
    const [seen] = await c.db.select().from(saturnSeen).where(and(eq(saturnSeen.userId, viewer.id), eq(saturnSeen.workId, workId))).limit(1);
    if (!seen || seen.action !== 'heard' || seen.seenAt.getTime() <= c.clock().getTime() - COLLECT_GRACE_MS) throw new CoreError('STATE_CONFLICT', 'Pick this voice first', undefined, { field: 'workId', reason: 'not_picked' });
  }
  try {
    const r = await collectWork(bc, viewer.id, workId);
    return { collected: true, already: r.already };
  } catch (e) {
    if (e instanceof CoreError && (e.code === 'BAG_FULL' || e.code === 'SAVED_LIMIT')) return { collected: false, already: false, reason: e.code };
    throw e;
  }
}

/** the sweep for an admin job / test: rows of any viewer older than the TTL (returns how many went) */
export async function sweepSeen(db: Db, now: Date): Promise<number> {
  const gone = await db.delete(saturnSeen).where(lt(saturnSeen.seenAt, new Date(now.getTime() - SEEN_TTL_MS))).returning({ w: saturnSeen.workId });
  return gone.length;
}
