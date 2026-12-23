import { asc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/db';
import { placements, placementState } from '../db/schema-collect';
import { CoreError } from '../errors';
import { PLACEMENT_CATALOG } from './catalog';
import { canPlace, normRot, type Reason } from './rules';

/**
 * The member's placed 3D items on their own planet, stored in the core (stage 3A step 3). Only their OWN items; the first release draws only the viewer's own
 * (PLACEMENT.md, owner decision 12/22). The core validates again with the same rules as the web (src/placement/rules.ts, pinned by a test).
 * Schema v2: spot 's1'..'s8', rot = 45-degree turns 0..7. `version` is bumped by every change (If-Match is optional: 409 STALE_VERSION when it differs).
 */
export interface PlacedItemDto { spot: string; item: string; rot: number; at: number }
export interface PlacementDocDto { v: 2; items: PlacedItemDto[]; version: number }
export type PlaceResult = { doc: PlacementDocDto; check: { ok: true } };

export async function listPlacements(db: Db, userId: string): Promise<PlacementDocDto> {
  const rows = await db.select().from(placements).where(eq(placements.userId, userId)).orderBy(asc(placements.spot));
  const [st] = await db.select().from(placementState).where(eq(placementState.userId, userId)).limit(1);
  return { v: 2, items: rows.map((r) => ({ spot: r.spot, item: r.item, rot: r.rot, at: r.placedAt.getTime() })), version: st?.version ?? 1 };
}
const bump = async (db: Db, userId: string, now: Date, test: boolean) =>
  void (await db.insert(placementState).values({ userId, version: 2, test, updatedAt: now }).onConflictDoUpdate({ target: placementState.userId, set: { version: sql`${placementState.version} + 1`, updatedAt: now } }));

const REASON_FIELD: Record<Reason, string> = { 'no-spot': 'spot', 'no-item': 'item', 'bad-item': 'item', 'too-big': 'item', quota: 'item', budget: 'item' };

/** PUT /v1/me/placements/:spot: put an item on a spot (replacing the member's own item there). A refused placement is a 422 whose details.reason is the web's `Reason`. */
export async function placeItem(db: Db, o: { userId: string; spot: string; item: string; rot: number; now: Date; ifMatch: number | null; test: boolean }): Promise<PlaceResult> {
  await db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    await x.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'place:' + o.userId}))`);
    const cur = await listPlacements(x, o.userId);
    if (o.ifMatch !== null && o.ifMatch !== cur.version) throw new CoreError('STALE_VERSION', 'Out of date: reload and try again');
    const check = canPlace(cur.items, o.spot, o.item, PLACEMENT_CATALOG);
    if (!check.ok) throw new CoreError('BAD_REQUEST', `Cannot place: ${check.reason}`, 422, { field: REASON_FIELD[check.reason], reason: check.reason });
    await x.insert(placements).values({ userId: o.userId, spot: o.spot, item: o.item, rot: normRot(o.rot), placedAt: o.now, test: o.test })
      .onConflictDoUpdate({ target: [placements.userId, placements.spot], set: { item: o.item, rot: normRot(o.rot), placedAt: o.now } });
    await bump(x, o.userId, o.now, o.test);
  });
  return { doc: await listPlacements(db, o.userId), check: { ok: true } };
}

/** DELETE /v1/me/placements/:spot: take the item off (an empty spot is fine, nothing changes) */
export async function removePlacement(db: Db, o: { userId: string; spot: string; now: Date; ifMatch: number | null; test: boolean }): Promise<PlacementDocDto> {
  await db.transaction(async (tx) => {
    const x = tx as unknown as Db;
    await x.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'place:' + o.userId}))`);
    const cur = await listPlacements(x, o.userId);
    if (o.ifMatch !== null && o.ifMatch !== cur.version) throw new CoreError('STALE_VERSION', 'Out of date: reload and try again');
    if (!cur.items.some((p) => p.spot === o.spot)) return;
    await x.delete(placements).where(sql`${placements.userId} = ${o.userId}::uuid AND ${placements.spot} = ${o.spot}`);
    await bump(x, o.userId, o.now, o.test);
  });
  return listPlacements(db, o.userId);
}

/** "Delete me": the member's placed items go */
export async function deleteUserPlacements(db: Db, userId: string): Promise<number> {
  const gone = await db.delete(placements).where(eq(placements.userId, userId)).returning({ s: placements.spot });
  await db.delete(placementState).where(eq(placementState.userId, userId));
  return gone.length;
}
