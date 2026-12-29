import { and, asc, desc, eq, inArray, isNull, ne, notInArray, or, sql } from 'drizzle-orm';
import { MY_PLAZA_CAP, growthStage, isPlanetOpen, type AroundDto, type PlanetId, type PlazaDto, type PlazaPatchBody, type Relation } from '@obolo/core-types';
import { isOnline } from '../auth/users';
import type { Db } from '../db/db';
import { blocks, friendships, plazas, users, works } from '../db/schema';
import { CoreError, notFound } from '../errors';
import { recordEvent } from '../obs/events';
import { effectiveFriendsOnly, mayEnter, viewerRelation } from '../relation';
import { insideCount, listFlying, listInside, type WorksDeps } from '../works/service';
import { lookOfRow } from '../chat/look';
import { activeOshiIds } from '../oshi/service';
import { memberOshi } from '../db/schema-collect';

export interface PlazaDeps extends WorksDeps {
  db: Db;
}
type UserRow = typeof users.$inferSelect;

/** `extra` = the flagged planets the server has opened (openPlanetsOf(cfg)); default none */
export function assertReleased(planet: string, extra: readonly PlanetId[] = []): asserts planet is PlanetId {
  if (!isPlanetOpen(planet, extra)) throw new CoreError('PLANET_NOT_OPEN', 'This planet is not open yet');
}

/** the owner of a plaza as the viewer may know them: a missing or deleted owner and a blocked pair are the same 404 */
export async function loadOwner(d: PlazaDeps, viewerId: string, ownerId: string): Promise<{ owner: UserRow; relation: Relation }> {
  const [owner] = await d.db.select().from(users).where(eq(users.id, ownerId)).limit(1);
  if (!owner || owner.status !== 'active') throw notFound('Not found');
  if (d.testRows === false && owner.test) throw notFound('Not found'); // a test row is never visible outside the core-test environment
  const rel = await viewerRelation(d.db, viewerId, ownerId);
  if (rel === 'blocked') throw notFound('Not found');
  return { owner, relation: rel };
}

/** 403 FRIENDS_ONLY when the owner's ダチのみ switch keeps this viewer out */
export function assertMayEnter(d: PlazaDeps, owner: UserRow, relation: Relation): void {
  if (!mayEnter(relation, effectiveFriendsOnly(owner, d.clock()))) throw new CoreError('FRIENDS_ONLY', 'This plaza is for friends only');
}

function ringsFor(row: { rings: { id: string; name: string; order: number; workIds: string[] }[] } | undefined, visible: Set<string>) {
  return (row?.rings ?? []).map((r) => ({ ...r, workIds: r.workIds.filter((id) => visible.has(id)) }));
}

/** the whole plaza shape in one go (the viewer has already passed the ダチのみ check) */
export async function buildPlaza(d: PlazaDeps, owner: UserRow, planet: PlanetId, relation: Relation): Promise<PlazaDto> {
  const self = relation === 'self';
  const now = d.clock();
  const [row] = await d.db.select().from(plazas).where(and(eq(plazas.userId, owner.id), eq(plazas.planet, planet))).limit(1);
  const worksCount = await insideCount(d, owner.id, planet, self);
  let rings = row?.rings ?? [];
  if (rings.length) {
    const inside = await listInside(d, { ownerId: owner.id, planet, self, ringWorkIds: null, cursor: 0, limit: MY_PLAZA_CAP });
    rings = ringsFor(row, new Set(inside.items.map((w) => w.id)));
  }
  return {
    userId: owner.id,
    planet,
    displayName: owner.displayName,
    memberColor: (owner.memberColor as PlazaDto['memberColor']) ?? null,
    worksCount,
    stage: growthStage(worksCount),
    oshi: (row?.oshi ?? []).slice(0, 8),
    online: self ? true : isOnline(owner.lastSeenAt, now),
    friendsOnly: effectiveFriendsOnly(owner, now),
    relation,
    gated: false,
    rings,
    form: row?.form ?? null,
    version: row?.version ?? 0,
  };
}

/** a ダチのみ plaza of a stranger seen in a list: who it is, nothing about what is inside */
function gatedShell(owner: UserRow, planet: PlanetId, relation: Relation, now: Date): PlazaDto {
  return {
    userId: owner.id, planet, displayName: owner.displayName, memberColor: (owner.memberColor as PlazaDto['memberColor']) ?? null,
    worksCount: 0, stage: 0, oshi: [], online: false, friendsOnly: effectiveFriendsOnly(owner, now), relation, gated: true, rings: [], form: null, version: 0,
  };
}

/**
 * GET /v1/plazas?planet=&near=me: the viewer's mutual friends first (in the order they became ダチ), then the seeded test / npc users
 * (M1: "friends + a few seeded users"). Blocked pairs never appear. A ダチのみ plaza of a stranger is a shell (`gated: true`).
 */
export async function listPlazas(d: PlazaDeps, viewerId: string, planet: PlanetId, limit: number): Promise<PlazaDto[]> {
  const now = d.clock();
  const blockedRows = await d.db
    .select({ a: blocks.blockerId, b: blocks.blockedId })
    .from(blocks)
    .where(or(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, viewerId)));
  const hidden = new Set(blockedRows.map((r) => (r.a === viewerId ? r.b : r.a)));
  const friendRows = await d.db
    .select({ id: friendships.friendId, at: friendships.createdAt })
    .from(friendships)
    .where(and(eq(friendships.userId, viewerId), eq(friendships.status, 'mutual')))
    .orderBy(asc(friendships.createdAt), asc(friendships.friendId));
  const friendIds = friendRows.map((r) => r.id).filter((id) => !hidden.has(id));
  const friendSet = new Set(friendIds);
  const others = await d.db
    .select({ id: users.id })
    .from(users)
    // the seeded strangers (kind 'test') exist only in the core-test environment; outside it only 'npc' rows may be listed and never one flagged test
    .where(and(inArray(users.kind, d.testRows === false ? ['npc'] : ['test', 'npc']), d.testRows === false ? eq(users.test, false) : undefined, eq(users.status, 'active'), ne(users.id, viewerId), hidden.size ? notInArray(users.id, [...hidden]) : undefined))
    .orderBy(asc(users.displayName), asc(users.id));
  const ids = [...friendIds, ...others.map((o) => o.id).filter((id) => !friendSet.has(id))].slice(0, limit);
  if (!ids.length) return [];
  const owners = new Map((await d.db.select().from(users).where(and(inArray(users.id, ids), eq(users.status, 'active'), d.testRows === false ? eq(users.test, false) : undefined))).map((u) => [u.id, u] as const));
  const out: PlazaDto[] = [];
  for (const id of ids) {
    const owner = owners.get(id);
    if (!owner) continue;
    const relation: Relation = friendSet.has(id) ? 'dachi' : 'guest';
    out.push(mayEnter(relation, effectiveFriendsOnly(owner, now)) ? await buildPlaza(d, owner, planet, relation) : gatedShell(owner, planet, relation, now));
  }
  return out;
}

/**
 * GET /v1/me/around?planet=: who and what is "around my tree" for the viewer: the viewer's mutual friends (relation 'friend') FIRST, then the people the viewer oshi'd (relation 'oshi', newest first like the old API's 推し list;
 * added; only while their plaza is open to the viewer). Blocked pairs, closed accounts and, outside the core-test environment, test rows never. Each has the works still flying (posted < 88 h ago,
 * newest first) and the number of works inside. A stranger who is neither friend nor oshi never appears, whatever their ダチのみ switch says (their open plaza is reachable by its own address, it is
 * not part of "my" Jupiter). The room (works past 88 h) is read with GET /v1/plazas/:userId/:planet/works.
 */
export async function aroundFriends(d: PlazaDeps, viewerId: string, planet: PlanetId, limit = 100): Promise<AroundDto> {
  const blockedRows = await d.db.select({ a: blocks.blockerId, b: blocks.blockedId }).from(blocks).where(or(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, viewerId)));
  const hidden = new Set(blockedRows.map((r) => (r.a === viewerId ? r.b : r.a)));
  const guard = d.testRows === false ? eq(users.test, false) : undefined;
  const rows = await d.db
    .select({ u: users })
    .from(friendships)
    .innerJoin(users, eq(users.id, friendships.friendId))
    .where(and(eq(friendships.userId, viewerId), eq(friendships.status, 'mutual'), eq(users.status, 'active'), guard))
    .orderBy(asc(friendships.createdAt), asc(friendships.friendId));
  const oshiIds = new Set(await activeOshiIds(d, viewerId));
  const now = d.clock();
  const items: AroundDto['members'] = [];
  const seen = new Set<string>();
  const push = async (u: UserRow, relation: 'friend' | 'oshi') => {
    seen.add(u.id);
    items.push({
      userId: u.id, displayName: u.displayName, memberColor: (u.memberColor as PlazaDto['memberColor']) ?? null, ...lookOfRow(u, d.mediaBase), relation,
      online: isOnline(u.lastSeenAt, now), insideCount: await insideCount(d, u.id, planet, false), flying: await listFlying(d, { ownerId: u.id, planet, self: false }),
    });
  };
  for (const { u } of rows) {
    if (hidden.has(u.id) || u.id === viewerId || items.length >= limit) continue;
    // a friend whose own mutual row is missing (a half-deleted pair) is not a friend
    if ((await viewerRelation(d.db, viewerId, u.id)) !== 'dachi') continue;
    await push(u, 'friend');
  }
  // then the people the viewer oshi'd (newest first, like the old API): only while their plaza is open to the viewer; a stranger who is NOT oshi'd never gets here
  if (oshiIds.size) {
    const orows = await d.db
      .select({ u: users })
      .from(memberOshi)
      .innerJoin(users, eq(users.id, memberOshi.oshiId))
      .where(and(eq(memberOshi.userId, viewerId), eq(users.status, 'active'), guard))
      .orderBy(desc(memberOshi.createdAt), desc(memberOshi.oshiId));
    for (const { u } of orows) {
      if (seen.has(u.id) || !oshiIds.has(u.id) || items.length >= limit) continue;
      await push(u, 'oshi');
    }
  }
  return { planet, members: items };
}

/** the If-Match / ETag value: the plaza's version, with or without quotes */
export function parseIfMatch(h: string | undefined): number {
  if (h === undefined || h === '') throw new CoreError('PRECONDITION_REQUIRED', 'If-Match is required');
  const m = /^(?:W\/)?"?(\d{1,9})"?$/.exec(h.trim());
  if (!m) throw new CoreError('BAD_REQUEST', 'If-Match must be the plaza version');
  return Number(m[1]);
}

/** PATCH /v1/plazas/me/:planet: rings, oshi, form; optimistic concurrency on `version` (0 = not written yet) */
export async function patchOwnPlaza(d: PlazaDeps, me: UserRow, planet: PlanetId, body: PlazaPatchBody, ifMatch: number): Promise<PlazaDto> {
  if (body.rings) {
    const ringIds = new Set<string>();
    const seen = new Set<string>();
    for (const r of body.rings) {
      if (ringIds.has(r.id)) throw new CoreError('BAD_REQUEST', 'Ring ids must be unique');
      ringIds.add(r.id);
      for (const w of r.workIds) {
        if (seen.has(w)) throw new CoreError('BAD_REQUEST', 'A work can be in one ring only');
        seen.add(w);
      }
    }
    if (seen.size) {
      const own = await d.db
        .select({ id: works.id })
        .from(works)
        .where(and(inArray(works.id, [...seen]), eq(works.ownerId, me.id), isNull(works.deletedAt)));
      if (own.length !== seen.size) throw new CoreError('BAD_REQUEST', 'A ring holds a work that is not yours');
    }
  }
  const now = d.clock();
  const set: Partial<typeof plazas.$inferInsert> = { updatedAt: now };
  if (body.rings) set.rings = body.rings.map((r, i) => ({ ...r, order: i }));
  if (body.oshi) set.oshi = body.oshi;
  if (body.form !== undefined) set.form = body.form;
  let version: number;
  if (ifMatch === 0) {
    const ins = await d.db
      .insert(plazas)
      .values({ userId: me.id, planet, rings: set.rings ?? [], oshi: set.oshi ?? [], form: set.form ?? null, version: 1, updatedAt: now, test: me.test })
      .onConflictDoNothing()
      .returning({ v: plazas.version });
    if (!ins.length) throw new CoreError('STALE_VERSION', 'The plaza changed; reload and try again');
    version = ins[0].v;
  } else {
    const upd = await d.db
      .update(plazas)
      .set({ ...set, version: sql`${plazas.version} + 1` })
      .where(and(eq(plazas.userId, me.id), eq(plazas.planet, planet), eq(plazas.version, ifMatch)))
      .returning({ v: plazas.version });
    if (!upd.length) throw new CoreError('STALE_VERSION', 'The plaza changed; reload and try again');
    version = upd[0].v;
  }
  await recordEvent(d.db, { actorId: me.id, type: 'plaza.edit', ref: `${me.id}:${planet}`, data: { version, fields: Object.keys(body) }, test: me.test });
  return buildPlaza(d, me, planet, 'self');
}

/** PUT /v1/me/friends-only (ONE ダチのみ switch for all planets); an under-15 user cannot switch it off */
export async function setFriendsOnly(d: PlazaDeps, me: UserRow, friendsOnly: boolean): Promise<UserRow> {
  // an under-15 user's switch is ON whatever is asked (R-DATA-17, legal review L1)
  if (!friendsOnly && effectiveFriendsOnly({ friendsOnly: false, birthYear: me.birthYear }, d.clock())) throw new CoreError('AGE_RESTRICTED', 'This plaza stays friends only');
  const [u] = await d.db.update(users).set({ friendsOnly, updatedAt: d.clock() }).where(eq(users.id, me.id)).returning();
  await recordEvent(d.db, { actorId: me.id, type: 'friends_only.set', ref: me.id, data: { friendsOnly }, test: me.test });
  return u;
}
