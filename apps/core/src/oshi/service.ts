import { and, desc, eq, gt, sql, type SQL } from 'drizzle-orm';
import { FLY_MS, OSHI_PAGE, OSHI_PEOPLE_MAX, ageBandOf, kindsOfPlanet, type OshiPeopleDto, type PlanetId } from '@obolo/core-types';
import { rows, uid } from '../chat/sql';
import type { Db } from '../db/db';
import { users } from '../db/schema';
import { memberOshi } from '../db/schema-collect';
import { CoreError, notFound } from '../errors';
import { lookOfRow } from '../chat/look';
import { effectiveFriendsOnly, mayEnter, viewerRelation } from '../relation';

/**
 * Person oshi (migration 0025): the viewer follows another member, one direction. Rules (SEED-PLAN.md section 9):
 *  - who: an active member, not the viewer, not blocked in either direction (404, like a closed account), and either a friend or someone whose plaza is open to strangers (the ダチのみ switch,
 *    forced on for under-15s, answers 403 FRIENDS_ONLY exactly like entering the plaza). A person who turns ダチのみ on later stays in the list but shows nothing (`open: false`).
 *  - quiet: nobody is told, there is no count, no "who oshis me" read, no ranking (the list is in the order added). Doing it twice changes nothing.
 *  - limit: OSHI_PEOPLE_MAX (8888; owner 2026-12-29). Every feed reads the followed people with ONE indexed SQL query (oshiVisibleSql), never one query per person.
 *  - test rows: outside the core-test environment (`testRows === false`) a test-flagged member cannot be followed (404).
 */
export interface OshiDeps { db: Db; clock: () => Date; mediaBase: string; testRows?: boolean }

/** a viewer under 15 (or with no birth year) meets only friends (the old CHILD_AGE rule, kept as a rule, not as code): no oshi people for them */
const isYoung = (u: { birthYear: number | null }, now: Date): boolean => (ageBandOf(u.birthYear, now) ?? 'u15') === 'u15';
/** the old API allowed 60 pushes / unpushes per 10 minutes per member (`oshi:${userId}`); here: 60 NEW follows per 10 minutes */
export const OSHI_RATE = { per: 60, windowMs: 600_000 } as const;

export async function addOshiPerson(d: OshiDeps, viewer: { id: string; test: boolean }, targetId: string): Promise<{ added: boolean; friend: boolean }> {
  if (targetId === viewer.id) throw new CoreError('BAD_REQUEST', 'You cannot oshi yourself', undefined, { field: 'userId', reason: 'self' });
  const now = d.clock();
  const [me] = await d.db.select().from(users).where(eq(users.id, viewer.id)).limit(1);
  const [o] = await d.db.select().from(users).where(eq(users.id, targetId)).limit(1);
  if (!me || !o || o.status !== 'active' || (d.testRows === false && o.test)) throw notFound('Not found');
  const rel = await viewerRelation(d.db, viewer.id, targetId);
  if (rel === 'blocked') throw notFound('Not found');
  // oshi and friends are SEPARATE (owner): a friend may also be followed (the follow is kept; around shows them once, as a friend), and a mutual follow never makes a friendship.
  // Strangers: a viewer under 15 (or with no birth year) cannot follow them; a young maker / ダチのみ plaza is closed to non-friends (effectiveFriendsOnly forces it for under-15 makers)
  if (rel !== 'dachi') {
    if (isYoung(me, now)) throw new CoreError('AGE_RESTRICTED', 'Not for under 15', undefined, { field: 'userId', reason: 'under_15' });
    if (!mayEnter(rel, effectiveFriendsOnly(o, now))) throw new CoreError('FRIENDS_ONLY', 'This plaza is for friends only');
  }
  return d.db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    const [same] = await x.select().from(memberOshi).where(and(eq(memberOshi.userId, viewer.id), eq(memberOshi.oshiId, targetId))).limit(1);
    if (same) return { added: false, friend: rel === 'dachi' };
    const [have] = await x.select({ n: sql<number>`count(*)::int` }).from(memberOshi).where(eq(memberOshi.userId, viewer.id));
    if ((have?.n ?? 0) >= OSHI_PEOPLE_MAX) throw new CoreError('BAD_REQUEST', `At most ${OSHI_PEOPLE_MAX} people`, undefined, { field: 'userId', reason: 'oshi_full' });
    const [recent] = await x.select({ n: sql<number>`count(*)::int` }).from(memberOshi).where(and(eq(memberOshi.userId, viewer.id), gt(memberOshi.createdAt, new Date(now.getTime() - OSHI_RATE.windowMs))));
    if ((recent?.n ?? 0) >= OSHI_RATE.per) throw new CoreError('RATE_LIMITED', 'Too many in a short time', undefined, { field: 'userId', reason: 'too_many' });
    await x.insert(memberOshi).values({ userId: viewer.id, oshiId: targetId, test: viewer.test, createdAt: now }).onConflictDoNothing();
    return { added: true, friend: rel === 'dachi' };
  });
}

/** unfollow: idempotent, always allowed (a friendship is a different thing and is untouched) */
export async function removeOshiPerson(d: Pick<OshiDeps, 'db'>, viewerId: string, targetId: string): Promise<void> {
  await d.db.delete(memberOshi).where(and(eq(memberOshi.userId, viewerId), eq(memberOshi.oshiId, targetId)));
}

/**
 * ONE place that says which followed people the viewer may see now, as SQL (no per-person loop, so 8888 follows cost the same as 8): active, not blocked either way, not a friend (friends
 * are read as friends), their plaza open to strangers (ダチのみ off and not forced on for an under-15 owner: a null birth year is not forced, like effectiveFriendsOnly), and outside
 * the test environment never a test row. The caller adds the viewer check (`viewerSeesOshi`).
 */
export function oshiVisibleSql(viewerId: string, now: Date, testRows?: boolean): SQL {
  const V = uid(viewerId);
  const year = now.getUTCFullYear();
  return sql`SELECT m.oshi_id AS id FROM member_oshi m JOIN users u ON u.id = m.oshi_id
    WHERE m.user_id = ${V} AND u.status = 'active' AND NOT u.friends_only AND (u.birth_year IS NULL OR ${year}::int - u.birth_year - 1 >= 15)
      ${testRows === false ? sql`AND NOT u.test` : sql``}
      AND NOT EXISTS (SELECT 1 FROM blocks bk WHERE (bk.blocker_id = ${V} AND bk.blocked_id = u.id) OR (bk.blocker_id = u.id AND bk.blocked_id = ${V}))
      AND NOT EXISTS (SELECT 1 FROM friendships f WHERE f.user_id = ${V} AND f.friend_id = u.id AND f.status = 'mutual')`;
}

/** a viewer under 15 (or with no birth year) never sees oshi people */
export async function viewerSeesOshi(d: Pick<OshiDeps, 'db' | 'clock'>, viewerId: string): Promise<boolean> {
  const [me] = await d.db.select({ birthYear: users.birthYear }).from(users).where(eq(users.id, viewerId)).limit(1);
  return !!me && !isYoung(me, d.clock());
}

/** of these author ids, the ones that are visible oshi people of the viewer (the feeds call it with the few owners they loaded) */
export async function oshiAmong(d: Pick<OshiDeps, 'db' | 'clock' | 'testRows'>, viewerId: string, ids: readonly string[]): Promise<Set<string>> {
  if (!ids.length || !(await viewerSeesOshi(d, viewerId))) return new Set();
  const rs = await rows<{ id: string }>(d.db, sql`SELECT v.id FROM (${oshiVisibleSql(viewerId, d.clock(), d.testRows)}) v WHERE v.id IN (${sql.join(ids.map((i) => uid(i)), sql`, `)})`);
  return new Set(rs.map((r) => r.id));
}

/** around: the visible oshi people who have a work flying (< 88 h) on this planet, newest post first, at most `limit` (one grouped query over the 88 h window) */
export async function oshiWithFlying(d: Pick<OshiDeps, 'db' | 'clock' | 'testRows'>, viewerId: string, planet: PlanetId, limit: number): Promise<string[]> {
  if (limit <= 0 || !(await viewerSeesOshi(d, viewerId))) return [];
  const now = d.clock();
  const since = new Date(now.getTime() - FLY_MS).toISOString();
  const kinds = kindsOfPlanet(planet);
  const rs = await rows<{ id: string }>(d.db, sql`SELECT w.owner_id AS id FROM works w
    WHERE w.owner_id IN (${oshiVisibleSql(viewerId, now, d.testRows)}) AND w.kind IN (${sql.join(kinds.map((k) => sql`${k}`), sql`, `)})
      AND w.posted_at > ${since}::timestamptz AND w.deleted_at IS NULL AND w.taken_back_at IS NULL AND w.check_state <> 'held'
    GROUP BY w.owner_id ORDER BY max(w.posted_at) DESC, w.owner_id DESC LIMIT ${limit}`);
  return rs.map((r) => r.id);
}

/** around: the viewer's mutual friends (active, not blocked, no hidden test rows) who have a work flying (< 88 h) on this planet, newest post first, at most `limit`: one grouped query */
export async function friendsWithFlying(d: Pick<OshiDeps, 'db' | 'clock' | 'testRows'>, viewerId: string, planet: PlanetId, limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const V = uid(viewerId);
  const since = new Date(d.clock().getTime() - FLY_MS).toISOString();
  const kinds = kindsOfPlanet(planet);
  const rs = await rows<{ id: string }>(d.db, sql`SELECT w.owner_id AS id FROM works w JOIN users u ON u.id = w.owner_id
    WHERE w.owner_id IN (SELECT f.friend_id FROM friendships f JOIN friendships g ON g.user_id = f.friend_id AND g.friend_id = f.user_id AND g.status = 'mutual' WHERE f.user_id = ${V} AND f.status = 'mutual')
      AND u.status = 'active' ${d.testRows === false ? sql`AND NOT u.test` : sql``} AND w.owner_id <> ${V}
      AND NOT EXISTS (SELECT 1 FROM blocks bk WHERE (bk.blocker_id = ${V} AND bk.blocked_id = u.id) OR (bk.blocker_id = u.id AND bk.blocked_id = ${V}))
      AND w.kind IN (${sql.join(kinds.map((k) => sql`${k}`), sql`, `)}) AND w.posted_at > ${since}::timestamptz AND w.deleted_at IS NULL AND w.taken_back_at IS NULL AND w.check_state <> 'held'
    GROUP BY w.owner_id ORDER BY max(w.posted_at) DESC, w.owner_id DESC LIMIT ${limit}`);
  return rs.map((r) => r.id);
}

/** GET /v1/me/oshi?limit=&cursor=: the people the viewer follows, newest added first (stable: created_at, id), paged (100 by default, 200 at most); no counts; closed / blocked / hidden test members left out in SQL; `friend` marks a friend who is also followed; `open` = their plaza shows something to the viewer now */
export async function listOshiPeople(d: OshiDeps, viewerId: string, o: { limit?: number; cursor?: string } = {}): Promise<OshiPeopleDto> {
  const now = d.clock();
  const V = uid(viewerId);
  const limit = Math.min(Math.max(Math.floor(o.limit ?? OSHI_PAGE.default), 1), OSHI_PAGE.max);
  const offset = o.cursor && /^\d{1,6}$/.test(o.cursor) ? Number(o.cursor) : 0;
  const page = await d.db
    .select({ u: users })
    .from(memberOshi)
    .innerJoin(users, eq(users.id, memberOshi.oshiId))
    .where(and(
      eq(memberOshi.userId, viewerId), eq(users.status, 'active'), d.testRows === false ? eq(users.test, false) : undefined,
      sql`NOT EXISTS (SELECT 1 FROM blocks bk WHERE (bk.blocker_id = ${V} AND bk.blocked_id = ${users.id}) OR (bk.blocker_id = ${users.id} AND bk.blocked_id = ${V}))`,
    ))
    .orderBy(desc(memberOshi.createdAt), desc(memberOshi.oshiId))
    .limit(limit + 1)
    .offset(offset);
  const more = page.length > limit;
  const mine = page.slice(0, limit);
  const fr = mine.length ? new Set((await rows<{ id: string }>(d.db, sql`SELECT friend_id AS id FROM friendships WHERE user_id = ${V} AND status = 'mutual' AND friend_id IN (${sql.join(mine.map((r) => uid(r.u.id)), sql`, `)})`)).map((r) => r.id)) : new Set<string>();
  const items: OshiPeopleDto['items'] = mine.map(({ u }) => {
    const friend = fr.has(u.id);
    return { userId: u.id, displayName: u.displayName, memberColor: (u.memberColor as OshiPeopleDto['items'][number]['memberColor']) ?? null, ...lookOfRow(u, d.mediaBase), open: friend || mayEnter('guest', effectiveFriendsOnly(u, now)), friend };
  });
  return { items, max: OSHI_PEOPLE_MAX, nextCursor: more ? String(offset + limit) : null };
}
