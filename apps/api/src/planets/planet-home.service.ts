import { HttpStatus, Injectable } from '@nestjs/common';
import {
  TRIP_PASS_DAYS,
  autoRecordColour,
  DAY2_COLOUR_KEY,
  CHILD_AGE,
  HOME_FAR_MAX,
  MERCURY_MINI_KEY,
  MERCURY_SHIP_KEY,
  mercuryMiniViewOf,
  MARS_RIDER_KEY,
  marsColourOf,
  marsRiderRecordOf,
  marsRiderViewOf,
  mercuryShipViewOf,
  PLANET_FIGURE_OF,
  PLANET_HOMES,
  flyingSince,
  orderOwn,
  seesOnlyDachi,
  type HomeOshi,
  type HomePlanet,
  type HomeRel,
  type HomeWork,
  type PlanetHomeView,
  type PlanetPersonView,
  type PlanetTripView,
  TRIP_LIST_MAX,
  TRIP_SLOTS,
  tripLean,
  PERSON_WORKS_MAX,
  type PlanetWorkKind,
  isKororinPic,
  kororinOf,
  type KororinChoice,
  readTags,
  WORK_SCOPES,
  type WorkScope,
} from '@obolo/shared';
import { and, asc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { dachiOf, notHidden, notPersonHidden, scopePlanet, scopeSeen, viewerIsYoung } from '../common/child';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { bluenaSaves, books, follows, games, goods, jupiterPosts, planetHomes, planetPosts, planetWorkMeta, radioShows, saturnPosts, userBlocks, users } from '../db/schema';
import { decodeWings, WINGS_KEY } from '../look/figures';
import { newestOfArt, newestOfSource, takeOutTwinsOfArt, takeOutTwinsOfSource } from './one-post';
import { isPublicWork, metaView } from './planet-works.service';

/**
 * 星のホーム (M-R258; Saturn M-R257). One feed for every planet's home:
 *  - own:    the viewer's works on this planet, forever (their arrangement first, then newest first)
 *  - around: their dachi's and 推し's works flown in the last 88 hours (a young viewer: dachi only), not hidden, not blocked
 *  - far:    a few strangers' works for the far scenery — never for a young viewer, never a young maker's, never on Saturn
 * 推し = the people the viewer follows (follows); dachi = mutual follows, in the list by themselves.
 * The same rules as @obolo/shared splitHome / homeRelOf (pure, tested there); the SQL here is pinned by planet-home.test.ts.
 */

/** one planet store, seen the same way: who made it, when it was flown, what plays */
type Store = {
  t: typeof saturnPosts | typeof jupiterPosts | typeof planetPosts | typeof radioShows | typeof goods | typeof books | typeof games;
  id: SQL;
  userId: SQL;
  flownAt: SQL;
  text: SQL;
  title: SQL;
  url: SQL;
  thumb: SQL;
  seconds: SQL;
  /** what counts as "on the planet" at all (flown, not removed) */
  live: SQL;
  /** M-R352: the work's scope (planet | dachi | mine) */
  scope: SQL;
};

/** 05 Pluto: how much of a book's first chapter the home carries (the open book's right page shows its start) */
export const BOOK_OPENING_CHARS = 160;

/**
 * the maker's face on the new homes (author.pic): their painted puni picture, else (client 2026-11-29, members whose
 * planet figures were never painted) the round icon cut from the look they chose (look.icon: no painting) — so a member
 * without figures still comes as the planet's sprite with their own face, never a faceless one
 */
export const homeFace = sql<string | null>`COALESCE(${users.puniPicUrl}, ${users.onboardingJson} ->> 'look.icon')`;

export function storeOf(planet: HomePlanet): Store | null {
  const cfg = PLANET_HOMES[planet];
  switch (cfg.store) {
    case 'saturn_post':
      return {
        t: saturnPosts,
        id: sql`${saturnPosts.id}`,
        scope: sql`${saturnPosts.scope}`,
        userId: sql`${saturnPosts.userId}`,
        flownAt: sql`${saturnPosts.createdAt}`,
        text: sql`${saturnPosts.text}`,
        title: sql`''`,
        url: sql`${saturnPosts.voiceAudioUrl}`,
        thumb: sql`${saturnPosts.photoUrl}`,
        seconds: sql`${saturnPosts.voiceDurationSec}`,
        // flown (not kept in the room), not a reply, not deleted
        live: sql`(${saturnPosts.deletedAt} IS NULL AND ${saturnPosts.replyToId} IS NULL AND ${saturnPosts.room} = 0)`,
      };
    case 'jupiter_post':
      return {
        t: jupiterPosts,
        id: sql`${jupiterPosts.id}`,
        scope: sql`${jupiterPosts.scope}`,
        userId: sql`${jupiterPosts.userId}`,
        flownAt: sql`${jupiterPosts.createdAt}`,
        text: sql`${jupiterPosts.text}`,
        title: sql`COALESCE(${jupiterPosts.title}, '')`,
        url: sql`${jupiterPosts.url}`,
        thumb: sql`${jupiterPosts.posterUrl}`,
        seconds: sql`NULL::real`,
        // one work = one post (story 2026-11-27): an art flown twice before the rule shows once, as its newest post
        live: sql`(${jupiterPosts.deletedAt} IS NULL AND ${newestOfArt})`,
      };
    case 'planet_post':
      return {
        t: planetPosts,
        id: sql`${planetPosts.id}`,
        scope: sql`${planetPosts.scope}`,
        userId: sql`${planetPosts.userId}`,
        flownAt: sql`${planetPosts.createdAt}`,
        text: sql`${planetPosts.text}`,
        title: sql`${planetPosts.title}`,
        url: sql`${planetPosts.url}`,
        thumb: sql`${planetPosts.posterUrl}`,
        seconds: sql`${planetPosts.seconds}`,
        live: sql`(${planetPosts.deletedAt} IS NULL AND ${planetPosts.planet} = ${cfg.storePlanet} AND ${newestOfSource})`,
      };
    case 'radio_show':
      return {
        t: radioShows,
        id: sql`${radioShows.id}`,
        scope: sql`${radioShows.scope}`,
        userId: sql`${radioShows.userId}`,
        flownAt: sql`${radioShows.publishedAt}`,
        text: sql`''`,
        title: sql`${radioShows.title}`,
        url: sql`${radioShows.audioUrl}`,
        thumb: sql`${radioShows.thumbUrl}`,
        seconds: sql`${radioShows.seconds}`,
        live: sql`(${radioShows.deletedAt} IS NULL AND ${radioShows.removedAt} IS NULL AND ${radioShows.status} = 'public' AND ${radioShows.publishedAt} IS NOT NULL)`,
      };
    // story 2026-11-25 Uranus: a goods item made on the Moon, once flown (POST /moon/goods/:id/fly). Its words are its kind
    // (the app draws that mock-up), its picture the art printed on it
    case 'goods':
      return {
        t: goods,
        id: sql`${goods.id}`,
        scope: sql`${goods.scope}`,
        userId: sql`${goods.userId}`,
        flownAt: sql`${goods.flownAt}`,
        text: sql`${goods.kind}`,
        title: sql`${goods.title}`,
        url: sql`NULL::text`,
        thumb: sql`${goods.artUrl}`,
        seconds: sql`NULL::real`,
        live: sql`(${goods.deletedAt} IS NULL AND ${goods.flownAt} IS NOT NULL)`,
      };
    // 05 Pluto: a book made on the Moon, once flown (POST /moon/books/:id/fly). Its words are the opening of its first
    // chapter (the open book's right page), its picture the painted cover (none: the page is plain paper)
    case 'book':
      return {
        t: books,
        id: sql`${books.id}`,
        scope: sql`${books.scope}`,
        userId: sql`${books.userId}`,
        flownAt: sql`${books.flownAt}`,
        text: sql`LEFT(COALESCE(${books.chaptersJson} -> 0 ->> 'text', ''), ${BOOK_OPENING_CHARS})`,
        title: sql`${books.title}`,
        url: sql`NULL::text`,
        thumb: sql`${books.coverUrl}`,
        seconds: sql`NULL::real`,
        live: sql`(${books.deletedAt} IS NULL AND ${books.flownAt} IS NOT NULL)`,
      };
    // 05 Neptune: a game made on the Moon, once flown; its words are how to play the version on its face (the code is
    // fetched when PRESS START is pressed: GET /moon/games/:id)
    case 'game':
      return {
        t: games,
        id: sql`${games.id}`,
        scope: sql`${games.scope}`,
        userId: sql`${games.userId}`,
        flownAt: sql`${games.flownAt}`,
        text: sql`COALESCE(${games.versionsJson} -> ${games.active} ->> 'howTo', '')`,
        title: sql`COALESCE(NULLIF(${games.versionsJson} -> ${games.active} ->> 'title', ''), ${games.title})`,
        url: sql`NULL::text`,
        // story 2026-11-25: the case's picture (one of the maker's arts); none: the app's neon face
        thumb: sql`${games.coverUrl}`,
        seconds: sql`NULL::real`,
        live: sql`(${games.deletedAt} IS NULL AND ${games.flownAt} IS NOT NULL)`,
      };
    default:
      return null;
  }
}

/** the author in `col` is under CHILD_AGE or has no birth year (never reaches strangers) */
export const authorIsYoung = (col: SQL): SQL =>
  sql`EXISTS (SELECT 1 FROM users a WHERE a.id = ${col} AND COALESCE(NULLIF(a.onboarding_json->>'birthYear', '')::int, 9999) > EXTRACT(YEAR FROM now())::int - ${CHILD_AGE})`;
const followsOf = (viewerId: string): SQL => sql`SELECT f.followee_id FROM follows f WHERE f.follower_id = ${viewerId}`;
export const blockedWith = (viewerId: string, col: SQL): SQL =>
  sql`EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = ${viewerId} AND b.blocked_id = ${col}) OR (b.blocker_id = ${col} AND b.blocked_id = ${viewerId}))`;

/** own works: no time limit at all (kept forever) */
export const ownWhere = (s: Store, viewerId: string): SQL => sql`(${s.live} AND ${s.userId} = ${viewerId})`;

/** who reaches the viewer's home: dachi always; 推し only for a viewer who is not young, and never a young maker who is not a dachi; not hidden, not blocked */
/** M-R352: a dachi sees planet + dachi works, a 推し who is not a dachi planet works only (scopeSeen) */
const reachWhere = (s: Store, viewerId: string, kind: PlanetWorkKind): SQL =>
  sql`${s.userId} <> ${viewerId} AND (${s.userId} IN (${dachiOf(viewerId)}) OR (${s.userId} IN (${followsOf(viewerId)}) AND NOT ${viewerIsYoung(viewerId)} AND NOT ${authorIsYoung(s.userId)})) AND ${notHidden(viewerId, kind, s.id)} AND ${notPersonHidden(viewerId, s.userId)} AND NOT ${blockedWith(viewerId, s.userId)} AND ${scopeSeen(viewerId, s.userId, s.scope)}`;

/** dachi always (within 88h); 推し only for a viewer who is not young, and never a young maker who is not a dachi */
export const aroundWhere = (s: Store, viewerId: string, kind: PlanetWorkKind, since: Date): SQL => sql`(${s.live} AND ${s.flownAt} > ${since} AND ${reachWhere(s, viewerId, kind)})`;

/** 04 §3 a profile's past works: yourself → your own; someone else → only one who reaches your home (no 88 hours) */
export const personWhere = (s: Store, viewerId: string, kind: PlanetWorkKind, personId: string): SQL =>
  personId === viewerId ? ownWhere(s, viewerId) : sql`(${s.live} AND ${s.userId} = ${personId} AND ${reachWhere(s, viewerId, kind)})`;

/**
 * strangers (not followed), for a viewer who is not young, never a young maker, within 88h — and (planets 2-2) only a
 * work that is public in effect: a dachi work never reaches a stranger
 */
export const farWhere = (s: Store, viewerId: string, kind: PlanetWorkKind, since: Date): SQL =>
  sql`(${s.live} AND ${s.flownAt} > ${since} AND ${s.userId} <> ${viewerId} AND ${s.userId} NOT IN (${followsOf(viewerId)}) AND NOT ${viewerIsYoung(viewerId)} AND NOT ${authorIsYoung(s.userId)} AND ${notHidden(viewerId, kind, s.id)} AND ${notPersonHidden(viewerId, s.userId)} AND NOT ${blockedWith(viewerId, s.userId)} AND ${isPublicWork(kind, s.id)} AND ${scopePlanet(s.scope)})`;

/**
 * 旅 (client 2026-12-13, @obolo/shared planetTrip): the three lanes' orders, over the same strangers as the far scenery
 * (farWhere: never a young viewer, never a young maker, public works only, not hidden, not blocked) within TRIP_SINCE_DAYS,
 * never one you already kept. The counts only order the lists: nobody ever sees them.
 */
export const TRIP_SINCE_DAYS = 30;
const TRIP_WEEK_MS = 7 * 86400_000;
/** not already kept in your Bluena */
export const notKept = (s: Store, viewerId: string, kind: PlanetWorkKind): SQL =>
  sql`NOT EXISTS (SELECT 1 FROM bluena_saves k WHERE k.user_id = ${viewerId} AND k.kind = ${kind} AND k.post_id = ${s.id})`;
/** not passed on a trip lately (polish round 2: taken, nothing chosen — a mild no for TRIP_PASS_DAYS) */
export const notPassed = (s: Store, viewerId: string, kind: PlanetWorkKind, now: Date): SQL =>
  sql`NOT EXISTS (SELECT 1 FROM trip_passes p WHERE p.user_id = ${viewerId} AND p.kind = ${kind} AND p.post_id = ${s.id} AND p.created_at > ${new Date(now.getTime() - TRIP_PASS_DAYS * 86400_000)})`;
/** いま流行り: ☆ and Bluena keeps in the last week (a keep weighs double), then the newest */
export const trendOrder = (s: Store, kind: PlanetWorkKind, now: Date): SQL => {
  const week = new Date(now.getTime() - TRIP_WEEK_MS);
  return sql`((SELECT count(*) FROM star_events e WHERE e.target_type = ${kind} AND e.target_id = ${s.id} AND e.created_at > ${week}) + 2 * (SELECT count(*) FROM bluena_saves b WHERE b.kind = ${kind} AND b.post_id = ${s.id} AND b.created_at > ${week})) DESC, ${s.flownAt} DESC`;
};
/**
 * あなたにおすすめ: a work whose main tag is one of the ones you kept first; a main tag you let go of twice or more on
 * trips (いらない) and never kept goes last (client 2026-12-13); then at random
 */
export const tasteOrder = (s: Store, kind: PlanetWorkKind, viewerId: string): SQL =>
  sql`(EXISTS (SELECT 1 FROM planet_work_meta m WHERE m.kind = ${kind} AND m.work_id = ${s.id} AND m.main IS NOT NULL AND m.main IN (SELECT km.main FROM bluena_saves k JOIN planet_work_meta km ON km.kind = k.kind AND km.work_id = k.post_id WHERE k.user_id = ${viewerId} AND km.main IS NOT NULL))) DESC, (EXISTS (SELECT 1 FROM planet_work_meta m WHERE m.kind = ${kind} AND m.work_id = ${s.id} AND m.main IN (SELECT hm.main FROM work_hides h JOIN planet_work_meta hm ON hm.kind = h.kind AND hm.work_id = h.target_id WHERE h.user_id = ${viewerId} AND hm.main IS NOT NULL GROUP BY hm.main HAVING count(*) >= 2 EXCEPT SELECT km.main FROM bluena_saves k JOIN planet_work_meta km ON km.kind = k.kind AND km.work_id = k.post_id WHERE k.user_id = ${viewerId} AND km.main IS NOT NULL))) ASC, random()`;
/** まだ知らない人: makers you never kept anything from */
export const freshWhere = (s: Store, viewerId: string): SQL =>
  sql`${s.userId} NOT IN (SELECT km.user_id FROM bluena_saves k JOIN planet_work_meta km ON km.kind = k.kind AND km.work_id = k.post_id WHERE k.user_id = ${viewerId})`;

/** one row per maker, in order (the lean-to-まだ知らない人 list) */
export function onePerMakerRows<T extends { userId: string }>(rows: readonly T[], max: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of rows) {
    if (seen.has(r.userId)) continue;
    seen.add(r.userId);
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

type Row = { id: string; userId: string; scope?: string | null; flownAt: Date | string; text: string | null; title: string | null; url: string | null; thumb: string | null; seconds: number | null; name: string; pic: string | null; chibi?: string | null; kPic?: number | null; figure?: string | null; ball?: string | null; wings?: string | null; shipRec?: string | null; miniRec?: string | null; riderRec?: string | null; look?: string | null; shipColour?: string | null; marsColour?: string | null; mcDay2?: string | null; mcRider?: string | null };

export function toWork(r: Row, kind: PlanetWorkKind, rel: HomeRel): HomeWork {
  return {
    id: r.id,
    kind,
    author: { id: r.userId, name: r.name, pic: r.pic, chibi: r.chibi ?? null, kororin: kororinOf({ pic: r.kPic }), figure: r.figure ?? null, ball: r.ball ?? null, ...(r.wings !== undefined ? { wings: r.figure ? decodeWings(r.wings) : null } : {}), ...(r.shipRec !== undefined ? { ship: mercuryShipViewOf(r.userId, r.look ?? null, { [MERCURY_SHIP_KEY]: r.shipRec, [DAY2_COLOUR_KEY]: r.shipColour ?? null }), mini: mercuryMiniViewOf(r.userId, r.look ?? null, { [MERCURY_SHIP_KEY]: r.shipRec, [MERCURY_MINI_KEY]: r.miniRec ?? null, [DAY2_COLOUR_KEY]: r.shipColour ?? null }), shipColour: r.shipColour ?? null } : {}), ...(r.riderRec !== undefined ? { rider: marsRiderViewOf(r.userId, r.look ?? null, { [MARS_RIDER_KEY]: r.riderRec }, r.marsColour ?? null) } : {}), ...(r.mcDay2 !== undefined ? { colour: marsColourOf({ colour: r.mcDay2, measured: marsRiderRecordOf({ [MARS_RIDER_KEY]: r.mcRider ?? null })?.colour, id: r.userId }) } : {}) },
    rel,
    ...(r.scope && (WORK_SCOPES as readonly string[]).includes(r.scope) ? { scope: r.scope as WorkScope } : {}),
    text: r.text ?? '',
    title: r.title || undefined,
    url: r.url,
    thumbUrl: r.thumb,
    seconds: r.seconds,
    flownAt: (r.flownAt instanceof Date ? r.flownAt : new Date(r.flownAt)).toISOString(),
  };
}

@Injectable()
export class PlanetHomeService {
  constructor(private readonly db: Database) {}

  /** `planet`: the maker's figure on it (client 2026-11-25: the figures of the look they wear now) and, on Saturn, their ball */
  private async rows(s: Store, where: SQL, order: SQL, limit: number, planet?: HomePlanet): Promise<Row[]> {
    const fig = (f: string) => sql<string | null>`(${users.planetFigures} -> ${users.avatarUrl} ->> ${f})`;
    // Jupiter (03 §1): also where that figure is cut into wings and body
    // Mercury (client 2026-12-04, 水星の船): the maker's own ship (their look's record 'look.ship', mercuryShip.ts: the
    // catalog ship and their painted picture on it) and their day-2 colour (a faint light of it on the water)
    const extra = planet ? { figure: fig(PLANET_FIGURE_OF[planet]), ...(planet === 'saturn' ? { ball: fig('saturnBall') } : {}), ...(planet === 'jupiter' ? { wings: fig(WINGS_KEY) } : {}), ...(planet === 'mercury' ? { shipRec: sql<string | null>`(${users.onboardingJson} ->> ${MERCURY_SHIP_KEY})`, miniRec: sql<string | null>`(${users.onboardingJson} ->> ${MERCURY_MINI_KEY})`, look: users.avatarUrl, shipColour: sql<string | null>`(${users.onboardingJson} ->> 'd2.f_d03_colour')` } : {}), ...(planet === 'mars' ? { riderRec: sql<string | null>`(${users.onboardingJson} ->> ${MARS_RIDER_KEY})`, look: users.avatarUrl, marsColour: sql<string | null>`(${users.onboardingJson} ->> 'd2.f_d03_colour')` } : {}), mcDay2: sql<string | null>`(${users.onboardingJson} ->> 'd2.f_d03_colour')`, mcRider: sql<string | null>`(${users.onboardingJson} ->> ${MARS_RIDER_KEY})` } : {};
    // client 2026-12-06: every planet's home carries each maker's member colour (author.colour — their day-2 pick, else the
    // one measured from their look, else a stable one: marsColourOf) for the buttons and the glow of their places
    return (await this.db.read
      .select({ id: s.id, userId: s.userId, scope: s.scope, flownAt: s.flownAt, text: s.text, title: s.title, url: s.url, thumb: s.thumb, seconds: s.seconds, name: users.displayName, pic: homeFace, chibi: users.chibiPicUrl, kPic: users.kororinPic, ...extra })
      .from(s.t as typeof saturnPosts)
      .innerJoin(users, sql`${users.id} = ${s.userId}`)
      .where(and(where, isNull(users.deletedAt)))
      .orderBy(order)
      .limit(limit)) as Row[];
  }

  async home(userId: string, planet: HomePlanet) {
    const [h] = await this.db.read.select().from(planetHomes).where(and(eq(planetHomes.userId, userId), eq(planetHomes.planet, planet)));
    return h ?? null;
  }

  private async dachiIds(viewerId: string): Promise<Set<string>> {
    const r = await this.db.read.execute<{ id: string }>(sql`SELECT f.followee_id AS id FROM follows f JOIN follows g ON g.follower_id = f.followee_id AND g.followee_id = f.follower_id WHERE f.follower_id = ${viewerId}`);
    return new Set(r.rows.map((x) => x.id));
  }

  async feed(viewerId: string, planet: HomePlanet, now = new Date()): Promise<PlanetHomeView> {
    const cfg = PLANET_HOMES[planet];
    const [me] = await this.db.read.select({ id: users.id, name: users.displayName, onboarding: users.onboardingJson }).from(users).where(eq(users.id, viewerId));
    if (!me) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'User not found');
    const young = seesOnlyDachi((me.onboarding as { birthYear?: number } | null)?.birthYear ?? null, now);
    const h = await this.home(viewerId, planet);
    // client 2026-12-05: the record colour is automatic — from the day-2 favourite colour, else a stable hash (the stored
    // record_colour of the old picker is no longer read)
    const story = (me.onboarding ?? {}) as Record<string, unknown>;
    const pick = typeof story[DAY2_COLOUR_KEY] === 'string' ? (story[DAY2_COLOUR_KEY] as string) : null;
    const recordColour = planet === 'saturn' ? autoRecordColour({ colour: pick, id: me.id }) : null;
    const base = { planet, owner: { id: me.id, name: me.name }, young, lastVisitAt: h?.lastVisitAt?.toISOString() ?? null, recordColour };
    const s = storeOf(planet);
    if (!s || !cfg.store) return { ...base, live: false, own: [], around: [], far: [] };
    const kind = cfg.store;
    const since = flyingSince(now);
    const newest = sql`${s.flownAt} DESC`;
    const [own, around, far, dachi] = await Promise.all([
      this.rows(s, ownWhere(s, viewerId), newest, 300, planet),
      this.rows(s, aroundWhere(s, viewerId, kind, since), newest, 60, planet),
      cfg.far && !young ? this.rows(s, farWhere(s, viewerId, kind, since), sql`random()`, HOME_FAR_MAX, planet) : Promise.resolve([] as Row[]),
      this.dachiIds(viewerId),
    ]);
    // planets 2-1 / 2-2: every work carries its hidden tags; your own also their visibility (and why one is held)
    const ids = [...own, ...around, ...far].map((r) => r.id);
    const metas = ids.length ? (((await this.db.read.select().from(planetWorkMeta).where(and(eq(planetWorkMeta.kind, kind), inArray(planetWorkMeta.workId, ids)))) ?? []) as (typeof planetWorkMeta.$inferSelect)[]) : [];
    const byId = new Map(metas.map((m) => [m.workId, m]));
    const tagged = (w: HomeWork, mine = false): HomeWork => {
      const m = byId.get(w.id);
      const tags = m ? readTags(m.main, m.moodsJson, m.bpm) : undefined;
      if (!mine) return tags ? { ...w, tags } : w;
      const v = metaView(kind, w.id, m);
      return { ...w, ...(tags ? { tags } : {}), visibility: v.visibility, heldReason: v.check === 'held' ? v.reason : null };
    };
    return {
      ...base,
      live: true,
      own: orderOwn(
        own.map((r) => tagged(toWork(r, kind, 'own'), true)),
        h?.orderJson,
      ),
      around: around.map((r) => tagged(toWork(r, kind, dachi.has(r.userId) ? 'dachi' : 'oshi'))),
      far: far.map((r) => tagged(toWork(r, kind, 'stranger'))),
    };
  }

  /**
   * 旅 (client 2026-12-13): the three lanes for the viewer. Strangers' public works (farWhere) within TRIP_SINCE_DAYS, not
   * kept yet; a young viewer (or a planet without far scenery) gets their dachi's and 推し's instead (aroundWhere), never
   * a stranger. trend = ☆ and keeps of the week; recommended = the main tags of what they kept, else random; fresh =
   * makers they never kept from, newest first.
   */
  async trip(viewerId: string, planet: HomePlanet, now = new Date()): Promise<PlanetTripView> {
    const cfg = PLANET_HOMES[planet];
    const [me] = await this.db.read.select({ onboarding: users.onboardingJson }).from(users).where(eq(users.id, viewerId));
    if (!me) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'User not found');
    const young = seesOnlyDachi((me.onboarding as { birthYear?: number } | null)?.birthYear ?? null, now);
    const s = storeOf(planet);
    const kind = cfg.store;
    if (!s || !kind) return { planet, young, trend: [], recommended: [], fresh: [], lean: null, slots: [] };
    const since = new Date(now.getTime() - TRIP_SINCE_DAYS * 86400_000);
    const strangers = cfg.far && !young;
    const base = sql`(${strangers ? farWhere(s, viewerId, kind, since) : aroundWhere(s, viewerId, kind, since)} AND ${notKept(s, viewerId, kind)} AND ${notPassed(s, viewerId, kind, now)})`;
    const rel: HomeRel = strangers ? 'stranger' : 'oshi';
    // client 2026-12-13: the lane you keep from most (trip keeps, every planet) and this planet's slots (kept, not watched)
    const [laneRows, slotRows] = await Promise.all([
      this.db.read
        .select({ lane: bluenaSaves.tripLane, n: sql<number>`count(*)::int` })
        .from(bluenaSaves)
        .where(and(eq(bluenaSaves.userId, viewerId), sql`${bluenaSaves.tripLane} IS NOT NULL`))
        .groupBy(bluenaSaves.tripLane),
      this.db.read
        .select({ id: bluenaSaves.postId })
        .from(bluenaSaves)
        .where(and(eq(bluenaSaves.userId, viewerId), eq(bluenaSaves.tripPlanet, planet), eq(bluenaSaves.kind, kind), isNull(bluenaSaves.watchedAt)))
        .orderBy(asc(bluenaSaves.createdAt))
        .limit(TRIP_SLOTS),
    ]);
    const lean = tripLean(Object.fromEntries(laneRows.map((r) => [r.lane, r.n])));
    const slotIds = slotRows.map((r) => r.id);
    const [trend, recommended, freshAll, slots] = await Promise.all([
      this.rows(s, base, trendOrder(s, kind, now), TRIP_LIST_MAX, planet),
      this.rows(s, base, tasteOrder(s, kind, viewerId), TRIP_LIST_MAX, planet),
      // keeps from まだ知らない人 most: more people there (one work each), from a longer list
      this.rows(s, sql`(${base} AND ${freshWhere(s, viewerId)})`, sql`${s.flownAt} DESC`, lean === 'fresh' ? TRIP_LIST_MAX * 3 : TRIP_LIST_MAX, planet),
      slotIds.length ? this.rows(s, sql`${s.id} IN (${sql.join(slotIds.map((id) => sql`${id}`), sql`, `)})`, sql`${s.flownAt} DESC`, TRIP_SLOTS, planet) : Promise.resolve([] as Row[]),
    ]);
    const fresh = lean === 'fresh' ? onePerMakerRows(freshAll, TRIP_LIST_MAX) : freshAll;
    const ids = [...new Set([...trend, ...recommended, ...fresh, ...slots].map((r) => r.id))];
    const metas = ids.length ? (((await this.db.read.select().from(planetWorkMeta).where(and(eq(planetWorkMeta.kind, kind), inArray(planetWorkMeta.workId, ids)))) ?? []) as (typeof planetWorkMeta.$inferSelect)[]) : [];
    const byId = new Map(metas.map((m) => [m.workId, m]));
    const out = (r: Row): HomeWork => {
      const w = toWork(r, kind, rel);
      const m = byId.get(w.id);
      const tags = m ? readTags(m.main, m.moodsJson, m.bpm) : undefined;
      return tags ? { ...w, tags } : w;
    };
    const slotOrder = new Map(slotIds.map((id, i) => [id, i]));
    const slotWorks = slots
      .map(out)
      .sort((a, b) => (slotOrder.get(a.id) ?? 0) - (slotOrder.get(b.id) ?? 0));
    return { planet, young, trend: trend.map(out), recommended: recommended.map(out), fresh: fresh.map(out), lean, slots: slotWorks };
  }

  /**
   * 04 §3: one person's past works on this planet for their profile (newest first). Yourself: your own; a dachi or a
   * 推し you may see: theirs, without the 88 hours; anyone else: nothing (no person either, so nothing is told).
   */
  async person(viewerId: string, planet: HomePlanet, personId: string): Promise<PlanetPersonView> {
    const s = storeOf(planet);
    const kind = PLANET_HOMES[planet].store;
    if (!s || !kind) return { planet, person: null, rel: null, works: [] };
    const rows = await this.rows(s, personWhere(s, viewerId, kind, personId), sql`${s.flownAt} DESC`, PERSON_WORKS_MAX, planet);
    if (!rows.length) return { planet, person: null, rel: null, works: [] };
    const rel: HomeRel = personId === viewerId ? 'own' : (await this.dachiIds(viewerId)).has(personId) ? 'dachi' : 'oshi';
    const works = rows.map((r) => toWork(r, kind, rel));
    const a = works[0].author;
    return { planet, person: { id: a.id, name: a.name, figure: a.figure ?? null, ball: a.ball ?? null }, rel, works };
  }

  /** opened: remember when (the next visit sparkles what came after); returns the visit before */
  async visit(userId: string, planet: HomePlanet, now = new Date()): Promise<{ lastVisitAt: string | null }> {
    const h = await this.home(userId, planet);
    await this.db.write
      .insert(planetHomes)
      .values({ userId, planet, lastVisitAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: [planetHomes.userId, planetHomes.planet], set: { lastVisitAt: now, updatedAt: now } });
    return { lastVisitAt: h?.lastVisitAt?.toISOString() ?? null };
  }

  /** M-R262: your record's colour (kept with the home) */
  async setColour(userId: string, planet: HomePlanet, colour: string): Promise<{ colour: string }> {
    await this.db.write
      .insert(planetHomes)
      .values({ userId, planet, recordColour: colour, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [planetHomes.userId, planetHomes.planet], set: { recordColour: colour, updatedAt: new Date() } });
    return { colour };
  }

  /** M-R275: the member's kororin picture (1–24; null = not chosen) */
  async kororin(userId: string): Promise<{ pic: number | null } | null> {
    const [u] = await this.db.read.select({ pic: users.kororinPic }).from(users).where(eq(users.id, userId));
    return u ?? null;
  }

  async setKororin(userId: string, pic: number): Promise<KororinChoice> {
    if (!isKororinPic(pic)) throw apiError(HttpStatus.BAD_REQUEST, 'VALIDATION', 'Not a kororin picture');
    await this.db.write.update(users).set({ kororinPic: pic, updatedAt: new Date() }).where(eq(users.id, userId));
    return { pic };
  }

  /** 並べかえ: your own works in your place (only your own ids are kept) */
  async reorder(userId: string, planet: HomePlanet, ids: string[]): Promise<{ ids: string[] }> {
    const s = storeOf(planet);
    if (!s) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'No works on this planet yet');
    const mine = ids.length ? await this.rows(s, and(ownWhere(s, userId), inArray(s.id as never, ids))!, sql`${s.flownAt} DESC`, 500) : [];
    const ok = new Set(mine.map((r) => r.id));
    const kept = [...new Set(ids)].filter((id) => ok.has(id));
    await this.db.write
      .insert(planetHomes)
      .values({ userId, planet, orderJson: kept, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [planetHomes.userId, planetHomes.planet], set: { orderJson: kept, updatedAt: new Date() } });
    return { ids: kept };
  }

  /**
   * 外す (your own work, from your place): it goes back into Bluena only — the kororin back to the room, the show back to
   * private; a Jupiter / Mercury / Mars post is taken down (its art / song / film stays in Bluena).
   */
  async takeOut(userId: string, planet: HomePlanet, id: string): Promise<void> {
    const cfg = PLANET_HOMES[planet];
    let n = 0;
    if (cfg.store === 'saturn_post')
      n = (await this.db.write.update(saturnPosts).set({ room: 1, updatedAt: new Date() }).where(and(eq(saturnPosts.id, id), eq(saturnPosts.userId, userId), eq(saturnPosts.room, 0), isNull(saturnPosts.deletedAt))).returning({ id: saturnPosts.id })).length;
    else if (cfg.store === 'jupiter_post') {
      const out = await this.db.write.update(jupiterPosts).set({ deletedAt: new Date() }).where(and(eq(jupiterPosts.id, id), eq(jupiterPosts.userId, userId), isNull(jupiterPosts.deletedAt))).returning({ id: jupiterPosts.id, rootId: jupiterPosts.rootId });
      n = out.length;
      // an art flown twice before the one-post rule: its other posts leave with it (else an older one would show up)
      if (out[0]) await takeOutTwinsOfArt(this.db, userId, out[0]);
    }
    else if (cfg.store === 'planet_post') {
      const out = await this.db.write.update(planetPosts).set({ deletedAt: new Date() }).where(and(eq(planetPosts.id, id), eq(planetPosts.userId, userId), eq(planetPosts.planet, cfg.storePlanet!), isNull(planetPosts.deletedAt))).returning({ id: planetPosts.id, planet: planetPosts.planet, sourceId: planetPosts.sourceId });
      n = out.length;
      if (out[0]) await takeOutTwinsOfSource(this.db, userId, out[0]);
    }
    else if (cfg.store === 'radio_show')
      n = (await this.db.write.update(radioShows).set({ status: 'private', publishedAt: null, updatedAt: new Date() }).where(and(eq(radioShows.id, id), eq(radioShows.userId, userId))).returning({ id: radioShows.id })).length;
    // 05: a book / a game / a goods item goes back to the Moon only (not flown; the work itself stays)
    else if (cfg.store === 'goods')
      n = (await this.db.write.update(goods).set({ flownAt: null, updatedAt: new Date() }).where(and(eq(goods.id, id), eq(goods.userId, userId), isNull(goods.deletedAt))).returning({ id: goods.id })).length;
    else if (cfg.store === 'book')
      n = (await this.db.write.update(books).set({ flownAt: null, updatedAt: new Date() }).where(and(eq(books.id, id), eq(books.userId, userId), isNull(books.deletedAt))).returning({ id: books.id })).length;
    else if (cfg.store === 'game')
      n = (await this.db.write.update(games).set({ flownAt: null, updatedAt: new Date() }).where(and(eq(games.id, id), eq(games.userId, userId), isNull(games.deletedAt))).returning({ id: games.id })).length;
    if (!n) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Work not found');
  }

  // --- 推し -------------------------------------------------------------------------------------------------------

  /** your 推し: everyone you follow; dachi (mutual) marked, they are in by themselves */
  async oshiList(viewerId: string): Promise<HomeOshi[]> {
    const rows = await this.db.read
      .select({ id: users.id, name: users.displayName, pic: users.puniPicUrl })
      .from(follows)
      .innerJoin(users, eq(users.id, follows.followeeId))
      .where(and(eq(follows.followerId, viewerId), isNull(users.deletedAt)))
      .orderBy(sql`${follows.createdAt} DESC`)
      .limit(500);
    const dachi = await this.dachiIds(viewerId);
    return rows.map((r) => ({ ...r, dachi: dachi.has(r.id) })).sort((a, b) => Number(b.dachi) - Number(a.dachi));
  }

  private async birthYear(id: string): Promise<{ exists: boolean; by: number | null }> {
    const [u] = await this.db.read.select({ onboarding: users.onboardingJson, deletedAt: users.deletedAt }).from(users).where(eq(users.id, id));
    return { exists: !!u && !u.deletedAt, by: (u?.onboarding as { birthYear?: number } | null)?.birthYear ?? null };
  }

  /**
   * 〔推す〕: follow someone seen on a planet. A young viewer cannot push strangers (no button either), and a young
   * maker cannot be pushed by a stranger (their works never reach strangers anyway). Blocks stop it as on Earth.
   */
  async push(viewerId: string, userId: string, now = new Date()): Promise<HomeOshi[]> {
    if (viewerId === userId) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'You cannot push yourself');
    const [me, them] = await Promise.all([this.birthYear(viewerId), this.birthYear(userId)]);
    if (!them.exists) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'User not found');
    const dachi = (await this.dachiIds(viewerId)).has(userId);
    if (!dachi && (seesOnlyDachi(me.by, now) || seesOnlyDachi(them.by, now))) throw apiError(HttpStatus.FORBIDDEN, 'CHILD', 'Not for under 15');
    const [blocked] = await this.db.read
      .select({ x: userBlocks.blockerId })
      .from(userBlocks)
      .where(or(and(eq(userBlocks.blockerId, viewerId), eq(userBlocks.blockedId, userId)), and(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, viewerId))))
      .limit(1);
    if (blocked) throw apiError(HttpStatus.FORBIDDEN, 'BLOCKED', 'You cannot push this person');
    await this.db.write.insert(follows).values({ followerId: viewerId, followeeId: userId }).onConflictDoNothing();
    return this.oshiList(viewerId);
  }

  /** 外す from the 推し list (a dachi stays: taking them out would end the dachi) */
  async unpush(viewerId: string, userId: string): Promise<HomeOshi[]> {
    if ((await this.dachiIds(viewerId)).has(userId)) throw apiError(HttpStatus.CONFLICT, 'DACHI', 'A dachi is in by themselves');
    await this.db.write.delete(follows).where(and(eq(follows.followerId, viewerId), eq(follows.followeeId, userId)));
    return this.oshiList(viewerId);
  }
}
