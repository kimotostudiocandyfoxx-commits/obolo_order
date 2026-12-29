import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { OSHI_PEOPLE_MAX, ageBandOf, type OshiPeopleDto } from '@obolo/core-types';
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
 *  - limit: OSHI_PEOPLE_MAX (88).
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

/** GET /v1/me/oshi: the people the viewer follows, newest added first (no ranking, no counts); closed / blocked members are left out; `friend` marks one who is also a friend; `open` = their plaza shows something to the viewer now */
export async function listOshiPeople(d: OshiDeps, viewerId: string): Promise<OshiPeopleDto> {
  const now = d.clock();
  const guard = d.testRows === false ? eq(users.test, false) : undefined;
  const os = await d.db
    .select({ u: users })
    .from(memberOshi)
    .innerJoin(users, eq(users.id, memberOshi.oshiId))
    .where(and(eq(memberOshi.userId, viewerId), eq(users.status, 'active'), guard))
    .orderBy(desc(memberOshi.createdAt), desc(memberOshi.oshiId));
  const items: OshiPeopleDto['items'] = [];
  for (const { u } of os) {
    const rel = await viewerRelation(d.db, viewerId, u.id);
    if (rel === 'blocked') continue;
    const friend = rel === 'dachi';
    items.push({ userId: u.id, displayName: u.displayName, memberColor: (u.memberColor as OshiPeopleDto['items'][number]['memberColor']) ?? null, ...lookOfRow(u, d.mediaBase), open: friend || mayEnter('guest', effectiveFriendsOnly(u, now)), friend });
  }
  return { items, max: OSHI_PEOPLE_MAX };
}

/** the oshi people (not friends) the viewer may see now: open plaza, not blocked / closed / hidden test rows, and NEVER for a viewer under 15 (old API: a young viewer sees only dachi) */
export async function activeOshiIds(d: Pick<OshiDeps, 'db' | 'clock' | 'testRows'>, viewerId: string): Promise<string[]> {
  const now = d.clock();
  const [me] = await d.db.select().from(users).where(eq(users.id, viewerId)).limit(1);
  if (!me || isYoung(me, now)) return [];
  const rs = await d.db
    .select({ u: users })
    .from(memberOshi)
    .innerJoin(users, eq(users.id, memberOshi.oshiId))
    .where(and(eq(memberOshi.userId, viewerId), eq(users.status, 'active'), d.testRows === false ? eq(users.test, false) : undefined))
    .orderBy(desc(memberOshi.createdAt), desc(memberOshi.oshiId));
  const out: string[] = [];
  for (const { u } of rs) {
    const rel = await viewerRelation(d.db, viewerId, u.id);
    if (rel === 'blocked' || rel === 'dachi') continue; // a friend is already a friend
    if (mayEnter(rel, effectiveFriendsOnly(u, now))) out.push(u.id);
  }
  return out;
}
