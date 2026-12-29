import { and, desc, eq, inArray, isNotNull, isNull, ne, gt, lte, sql } from 'drizzle-orm';
import { FLY_MS, MY_PLAZA_CAP, growthStage, kindsOfPlanet, type PlanetId, type WorkDto } from '@obolo/core-types';
import type { Db } from '../db/db';
import { media, plazas, users, works, workVersions } from '../db/schema';
import { toWorkDto, type MapCtx } from './mapping';

type WorkRow = typeof works.$inferSelect;

export interface WorksDeps {
  db: Db;
  mediaBase: string;
  clock: () => Date;
  /** false = this is NOT the core-test environment: rows flagged `test` (seed, dev-auth members) are never shown to anyone (app.ts sets it from CORE_ENV; absent = no extra filter, for older callers) */
  testRows?: boolean;
}

/**
 * What a visitor may see of an owner's works on one planet (CORE-DESIGN §1): posted, not taken back, not deleted, not held by the check,
 * of the kinds of that planet. The owner sees held works too. The ダチのみ switch is checked by the caller BEFORE any of this runs.
 */
function shownWhere(ownerId: string, planet: PlanetId, self: boolean) {
  return and(
    eq(works.ownerId, ownerId),
    inArray(works.kind, kindsOfPlanet(planet)),
    isNotNull(works.postedAt),
    isNull(works.takenBackAt),
    isNull(works.deletedAt),
    self ? undefined : ne(works.checkState, 'held'),
  );
}

export async function loadCtx(d: WorksDeps, rows: WorkRow[]): Promise<MapCtx> {
  const ownerIds = [...new Set(rows.map((r) => r.ownerId))];
  const ids = rows.map((r) => r.id);
  const authorNames = new Map<string, string>();
  if (ownerIds.length) for (const u of await d.db.select({ id: users.id, n: users.displayName }).from(users).where(inArray(users.id, ownerIds))) authorNames.set(u.id, u.n);
  const versions = new Map<string, typeof workVersions.$inferSelect>();
  const mediaIds = new Set<string>();
  for (const r of rows) if (r.coverMediaId) mediaIds.add(r.coverMediaId);
  if (ids.length) {
    for (const v of await d.db.select().from(workVersions).where(inArray(workVersions.workId, ids))) {
      versions.set(`${v.workId}:${v.version}`, v);
    }
    for (const r of rows) for (const ref of versions.get(`${r.id}:${r.currentVersion}`)?.mediaRefs ?? []) mediaIds.add(ref.mediaId);
  }
  const mediaById = new Map<string, typeof media.$inferSelect>();
  if (mediaIds.size) for (const m of await d.db.select().from(media).where(and(inArray(media.id, [...mediaIds]), eq(media.state, 'ready')))) mediaById.set(m.id, m);
  return { mediaBase: d.mediaBase, now: d.clock(), authorNames, mediaById, versions };
}

export async function toDtos(d: WorksDeps, rows: WorkRow[]): Promise<WorkDto[]> {
  const ctx = await loadCtx(d, rows);
  return rows.map((r) => toWorkDto(r, ctx)).filter((x): x is WorkDto => x !== null);
}

/** inside = posted works whose 88 hours are over, pinned first then newest; the My-○○ shows at most 88 (the oldest unpinned leaves the view) */
async function insideRows(d: WorksDeps, ownerId: string, planet: PlanetId, self: boolean): Promise<WorkRow[]> {
  const cutoff = new Date(d.clock().getTime() - FLY_MS);
  return d.db
    .select()
    .from(works)
    .where(and(shownWhere(ownerId, planet, self), lte(works.postedAt, cutoff)))
    .orderBy(desc(works.pinned), desc(works.postedAt), desc(works.id))
    .limit(MY_PLAZA_CAP);
}

export async function insideCount(d: WorksDeps, ownerId: string, planet: PlanetId, self: boolean): Promise<number> {
  const cutoff = new Date(d.clock().getTime() - FLY_MS);
  const [r] = await d.db
    .select({ n: sql<number>`count(*)::int` })
    .from(works)
    .where(and(shownWhere(ownerId, planet, self), lte(works.postedAt, cutoff)));
  return Math.min(MY_PLAZA_CAP, r?.n ?? 0);
}

export const stageFor = growthStage;

/** GET .../works?ring=&cursor=&limit=  (cursor = the position in the capped, ordered list) */
export async function listInside(
  d: WorksDeps,
  o: { ownerId: string; planet: PlanetId; self: boolean; ringWorkIds: string[] | null; cursor: number; limit: number },
): Promise<{ items: WorkDto[]; nextCursor: string | null }> {
  let rows = await insideRows(d, o.ownerId, o.planet, o.self);
  if (o.ringWorkIds) {
    const order = new Map(o.ringWorkIds.map((id, i) => [id, i] as const));
    rows = rows.filter((r) => order.has(r.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  }
  const page = rows.slice(o.cursor, o.cursor + o.limit);
  const next = o.cursor + o.limit < rows.length ? String(o.cursor + o.limit) : null;
  return { items: await toDtos(d, page), nextCursor: next };
}

/** GET .../flying: posted and still inside the 88 hours, newest first */
export async function listFlying(d: WorksDeps, o: { ownerId: string; planet: PlanetId; self: boolean }): Promise<WorkDto[]> {
  const since = new Date(d.clock().getTime() - FLY_MS);
  const rows = await d.db
    .select()
    .from(works)
    .where(and(shownWhere(o.ownerId, o.planet, o.self), gt(works.postedAt, since)))
    .orderBy(desc(works.postedAt), desc(works.id))
    .limit(MY_PLAZA_CAP);
  return toDtos(d, rows);
}

export async function getWorkRow(d: WorksDeps, id: string): Promise<WorkRow | undefined> {
  const [w] = await d.db.select().from(works).where(and(eq(works.id, id), isNull(works.deletedAt))).limit(1);
  return w;
}

/** the plaza row of (user, planet): rings and the version; a plaza nobody wrote yet has no row */
export async function getPlazaRow(d: WorksDeps, userId: string, planet: PlanetId) {
  const [p] = await d.db.select().from(plazas).where(and(eq(plazas.userId, userId), eq(plazas.planet, planet))).limit(1);
  return p;
}
