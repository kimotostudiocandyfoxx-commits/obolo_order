import { eq } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import {
  EXPLORE_GENRE_IDS, FLY_MS, isSaturnGenreId, type ExploreCourseInfo, type ExploreCourseListDto, type OrbFeedDto, type OrbSource, type SaturnGenreId,
} from '@obolo/core-types';
import { rows, uid } from '../chat/sql';
import { users } from '../db/schema';
import { CoreError } from '../errors';
import { hydrate, packCursor, unpackCursor, BAND_EDGES, SEED_BUCKET_MS, type CursorState, type SaturnCtx } from './feed';
import { composeRows, hash32, seededRng } from './compose';

/**
 * EXPLORE mode of My Saturn (SATURN-EXPLORE-DESIGN §5): genre courses (public random voices of ONE genre) and a friend's course (that friend's own voices).
 * The same privacy rules as the home feed, plus: ぐち has no public course, a friend's course only for a mutual ダチ. No count, no ranking, no popularity anywhere.
 */
const PER_BAND = 200;
const AWAKE_MIN = 9; // 3 rows
const PAGE_ROWS_MAX = 6;

/** the voices a viewer may be offered at all (own, blocked either way, held / taken back / deleted, open report, already seen): the SQL conditions shared by every explore pool */
function eligibleBase(viewerId: string) {
  const V = uid(viewerId);
  return sql`w.kind = 'voice' AND w.genre IS NOT NULL AND w.deleted_at IS NULL AND w.taken_back_at IS NULL AND w.check_state <> 'held' AND w.posted_at IS NOT NULL
    AND w.owner_id <> ${V}
    AND NOT EXISTS (SELECT 1 FROM blocks bk WHERE (bk.blocker_id = ${V} AND bk.blocked_id = w.owner_id) OR (bk.blocker_id = w.owner_id AND bk.blocked_id = ${V}))
    AND NOT EXISTS (SELECT 1 FROM reports rp WHERE rp.work_id = w.id AND rp.state = 'open')
    AND NOT EXISTS (SELECT 1 FROM saturn_seen s WHERE s.user_id = ${V} AND s.work_id = w.id)`;
}

const SHAPES = 3;
/** the stable shape of a genre course instance: `course` is the client's instance id (e.g. "food-2"), the shape index is in 0-2 and never changes for the same pair */
export function genreCourseInfo(genre: SaturnGenreId, course: string): ExploreCourseInfo {
  const seed = hash32(`${genre}:${course}`);
  return { kind: 'genre', genre, shape: (seed % SHAPES) as 0 | 1 | 2, seed };
}
/** a friend's course shape: derived from their user id only (every viewer sees the same shape) */
export function hostCourseInfo(host: string): ExploreCourseInfo {
  const seed = hash32(`host:${host.toLowerCase()}`);
  return { kind: 'host', host: host.toLowerCase(), shape: (seed % SHAPES) as 0 | 1 | 2, seed };
}

// ---- a genre course -------------------------------------------------------------------------------------------------------------------------

async function loadGenrePool(c: SaturnCtx, viewerId: string, genre: SaturnGenreId, now: Date, seed: string, perBand = PER_BAND) {
  const since = new Date(now.getTime() - FLY_MS).toISOString();
  const nowIso = now.toISOString();
  const V = uid(viewerId);
  const base = eligibleBase(viewerId);
  const select = sql`SELECT w.id AS id FROM works w JOIN users o ON o.id = w.owner_id AND o.status = 'active' WHERE ${base} AND w.genre = ${genre} AND w.posted_at > ${since}::timestamptz AND w.posted_at <= ${nowIso}::timestamptz`;
  const hashed = sql`ORDER BY md5(w.id::text || ${seed})`;
  const ids = new Set<string>();
  const add = async (q: ReturnType<typeof sql>) => void (await rows<{ id: string }>(c.db, q)).forEach((r) => ids.add(r.id));
  // a mutual ダチ's voices of this genre (the friend slot, at most 1 per row when composed)
  await add(sql`${select} AND EXISTS (SELECT 1 FROM friendships f WHERE f.user_id = ${V} AND f.friend_id = w.owner_id AND f.status = 'mutual') ${hashed} LIMIT 100`);
  // the public pool per recency band (strangers; hydrate() drops the ダチのみ and under-15 authors)
  for (const [from, to] of BAND_EDGES) {
    const lo = new Date(now.getTime() - to).toISOString();
    const hi = new Date(now.getTime() - from).toISOString();
    await add(sql`${select} AND w.posted_at > ${lo}::timestamptz AND w.posted_at <= ${hi}::timestamptz ${hashed} LIMIT ${perBand}`);
  }
  return hydrate(c, viewerId, ids, now);
}

/** GET /v1/planets/saturn/orbs?mode=explore&genre=&course=&cursor=&rows= */
export async function genreCourseFeed(c: SaturnCtx, viewerId: string, o: { genre: string; course: string; cursor?: string; rows: number }): Promise<OrbFeedDto> {
  if (!isSaturnGenreId(o.genre) || !EXPLORE_GENRE_IDS.includes(o.genre)) throw new CoreError('BAD_REQUEST', 'This genre has no public course', undefined, { field: 'genre', reason: 'no_public_course' });
  const genre = o.genre;
  const now = c.clock();
  const key = `${genre}:${o.course}`;
  const st: CursorState = o.cursor ? unpackCursor(o.cursor) : { b: Math.floor(now.getTime() / SEED_BUCKET_MS), r: 0, ex: [], pa: [], m: 'genre', k: key };
  if (st.m !== 'genre' || st.k !== key) throw new CoreError('BAD_REQUEST', 'The cursor belongs to another course', undefined, { field: 'cursor', reason: 'cursor_mode' });
  const seed = `${viewerId}:${key}:${st.b}`;
  const { candidates, info } = await loadGenrePool(c, viewerId, genre, now, seed);
  const composed = composeRows(now, candidates, new Set(st.ex), seed, { id: viewerId, oshiGenres: new Set() }, { rows: o.rows, startRow: st.r, prevRows: st.pa });
  return finish(viewerId, st, composed, info, genreCourseInfo(genre, o.course), o.rows, (s) => (s === 'recent' ? 'genre' : s));
}

// ---- a friend's course -------------------------------------------------------------------------------------------------------------------------

async function assertMutualHost(c: SaturnCtx, viewerId: string, host: string): Promise<void> {
  const [u] = await c.db.select({ s: users.status }).from(users).where(eq(users.id, host)).limit(1);
  const [f] = await rows<{ x: number }>(c.db, sql`SELECT 1 AS x FROM friendships WHERE user_id = ${uid(viewerId)} AND friend_id = ${uid(host)} AND status = 'mutual'`);
  const [b] = await rows<{ x: number }>(c.db, sql`SELECT 1 AS x FROM blocks WHERE (blocker_id = ${uid(viewerId)} AND blocked_id = ${uid(host)}) OR (blocker_id = ${uid(host)} AND blocked_id = ${uid(viewerId)})`);
  // the same 403 for "not a friend", a blocked pair and a closed account: nothing about the person is revealed
  if (!u || u.s !== 'active' || !f || b || host === viewerId) throw new CoreError('NOT_FRIEND', 'This record is for friends only');
}

/** GET /v1/planets/saturn/orbs?mode=explore&host=&cursor=&rows= : the friend's own voices, the 88 h ones first, then their older posted voices (no ranking: a seeded shuffle inside each part) */
export async function hostCourseFeed(c: SaturnCtx, viewerId: string, o: { host: string; cursor?: string; rows: number }): Promise<OrbFeedDto> {
  const host = o.host.toLowerCase();
  await assertMutualHost(c, viewerId, host);
  const now = c.clock();
  const key = host;
  const st: CursorState = o.cursor ? unpackCursor(o.cursor) : { b: Math.floor(now.getTime() / SEED_BUCKET_MS), r: 0, ex: [], pa: [], m: 'host', k: key };
  if (st.m !== 'host' || st.k !== key) throw new CoreError('BAD_REQUEST', 'The cursor belongs to another course', undefined, { field: 'cursor', reason: 'cursor_mode' });
  const seed = `${viewerId}:host:${host}:${st.b}`;
  const nowIso = now.toISOString();
  const found = await rows<{ id: string }>(c.db, sql`SELECT w.id AS id FROM works w WHERE ${eligibleBase(viewerId)} AND w.owner_id = ${uid(host)} AND w.posted_at <= ${nowIso}::timestamptz
    ORDER BY w.posted_at DESC, w.id LIMIT 300`);
  const { candidates, info } = await hydrate(c, viewerId, new Set(found.map((r) => r.id)), now);
  const ex = new Set(st.ex);
  const since = now.getTime() - FLY_MS;
  const rng = seededRng(seed);
  const shuffle = <T extends { workId: string }>(a: T[]): T[] => {
    const x = [...a].sort((p, q) => (p.workId < q.workId ? -1 : 1));
    for (let i = x.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [x[i], x[j]] = [x[j], x[i]];
    }
    return x;
  };
  const fresh = candidates.filter((x) => !ex.has(x.workId));
  const ordered = [...shuffle(fresh.filter((x) => x.postedAt > since)), ...shuffle(fresh.filter((x) => x.postedAt <= since))];
  // the shuffle is re-drawn from the same seed each page, so the already served ids are dropped (`ex`) and the order continues
  const take = ordered.slice(0, o.rows * 3);
  const composed = Array.from({ length: Math.ceil(take.length / 3) }, (_, i) => ({ index: st.r + i, picks: take.slice(i * 3, i * 3 + 3).map((candidate) => ({ candidate, source: 'friend' as OrbSource })) }));
  return finish(viewerId, st, composed, info, hostCourseInfo(host), o.rows, () => 'host');
}

// ---- shared tail ------------------------------------------------------------------------------------------------------------------------------

function finish(
  viewerId: string, st: CursorState,
  composed: { index: number; picks: { candidate: { workId: string; authorId: string }; source: OrbSource }[] }[],
  info: Map<string, Omit<import('@obolo/core-types').OrbDto, 'source'>>, course: ExploreCourseInfo, want: number, label: (s: OrbSource) => OrbSource,
): OrbFeedDto {
  const out = composed.map((row) => ({ rowId: `${viewerId.slice(0, 8)}-${course.kind}-${st.b}-${row.index}`, orbs: row.picks.map((p) => ({ ...info.get(p.candidate.workId)!, source: label(p.source) })) }));
  if (!out.length) return { course, rows: [], cursor: null };
  const next: CursorState = {
    ...st, r: st.r + composed.length,
    ex: [...st.ex, ...composed.flatMap((r) => r.picks.map((p) => p.candidate.workId))].slice(-150),
    pa: [...st.pa, ...composed.map((r) => r.picks.map((p) => p.candidate.authorId))].slice(-2),
  };
  return { course, rows: out, cursor: composed.length < Math.min(want, PAGE_ROWS_MAX) ? null : packCursor(next) };
}

// ---- the course list ----------------------------------------------------------------------------------------------------------------------------

/** GET /v1/planets/saturn/explore/courses: booleans only (>= 9 eligible voices for this viewer right now); NEVER a count */
export async function courseList(c: SaturnCtx, viewerId: string): Promise<ExploreCourseListDto> {
  const now = c.clock();
  const bucket = `${viewerId}:awake:${Math.floor(now.getTime() / SEED_BUCKET_MS)}`;
  const genres: ExploreCourseListDto['genres'] = [];
  for (const genre of EXPLORE_GENRE_IDS) {
    const { candidates } = await loadGenrePool(c, viewerId, genre, now, bucket, 30);
    genres.push({ genre, awake: new Set(candidates.map((x) => x.workId)).size >= AWAKE_MIN });
  }
  return { genres };
}
