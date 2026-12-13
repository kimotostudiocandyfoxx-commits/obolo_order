import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { LlmProvider, moderateText, showTopicTags, voiceTopicTags } from '@obolo/ai';
import {
  artTags,
  effectiveVisibility,
  genericTags,
  mvTags,
  PLANET_WORK_DEFAULT_VISIBILITY,
  radioTags,
  readTags,
  songTags,
  type HomePlanet,
  type PlanetWorkKind,
  type WorkCheckState,
  type WorkTags,
  type WorkVisibility,
  type WorkVisibilityView,
  DEFAULT_WORK_SCOPE,
  scopeVisible,
  WORK_SCOPES,
  type ScopeViewer,
  type WorkScope,
  type BluenaSendable,
  type DachiWorkCardView,
  keptSendable,
  TRIP_SLOTS,
  type TripLane,
} from '@obolo/shared';
import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { bluenaSaves, tripPasses, books, games, goods, jupiterPosts, jupiterRoots, marsBackstage, mvProjects, personHides, planetPosts, planetWorkMeta, radioShows, saturnPosts, songs, userBlocks, users } from '../db/schema';
import { bookFacts, gameFacts, goodsFacts } from '../craft/craft.store';
import { LLM } from '../infra/tokens';

type Meta = typeof planetWorkMeta.$inferSelect;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** M-R352: each planet store's table (its `scope`, `user_id` and `id` columns are named alike in every one) */
export const SCOPE_TABLES = { saturn_post: saturnPosts, jupiter_post: jupiterPosts, planet_post: planetPosts, radio_show: radioShows, goods, book: books, game: games } as const;


/** what is known of one planet work to tag it: its maker, its planet, its tags, the words the check reads */
export interface WorkFacts {
  userId: string;
  planet: HomePlanet;
  tags: WorkTags;
  /** the title / words that go through the automatic check before the work may go public */
  words: string;
  /** Venus: what is said about / in the show, when it is known (its topic reads it with the title) */
  talk?: string | null;
}

/**
 * 2-2 in SQL: the work in `kind` / `idCol` is public in effect — its maker chose public (or never chose and the default
 * is public) and the automatic check passed. A work with no row at all is never public.
 */
export const isPublicWork = (kind: PlanetWorkKind, idCol: SQL): SQL =>
  sql`EXISTS (SELECT 1 FROM planet_work_meta pm WHERE pm.kind = ${kind} AND pm.work_id = ${idCol} AND COALESCE(pm.visibility, ${PLANET_WORK_DEFAULT_VISIBILITY}) = 'public' AND pm.check_state = 'ok')`;

export const metaView = (kind: PlanetWorkKind, id: string, m: Pick<Meta, 'visibility' | 'checkState' | 'checkReason'> | null | undefined): WorkVisibilityView => {
  const chosen = (m?.visibility as WorkVisibility | null) ?? null;
  const check = (m?.checkState as WorkCheckState | undefined) ?? 'unchecked';
  return { kind, id, chosen, visibility: effectiveVisibility(chosen, check), check, reason: m?.checkReason ?? null };
};

/**
 * 惑星の作り直し 2-1〜2-3, 2-5 (docs/planets.md):
 *  - tag(): every planet work gets its hidden tags the moment it is made (the store's create calls it), from the
 *    spell / settings (a song's designJson, a painted root's spell; other kinds: the generic shape), and goes through
 *    the automatic check once (the words check of the makings, @obolo/ai moderateText). A work that fails stays dachi.
 *  - setVisibility(): the maker's dachi / public (owner only); public needs the check passed
 *  - save(): ☆ = kept in Bluena (bluena_saves, any planet work kind)
 *  - backfill(): the works made before this existed (admin)
 */
@Injectable()
export class PlanetWorksService {
  private readonly log = new Logger('PlanetWorks');
  constructor(
    private readonly db: Database,
    @Inject(LLM) private readonly llm: LlmProvider,
  ) {}

  /**
   * 2-3 the automatic check before public: the words (title, text, the tags themselves). PLACEHOLDER (P-MOD-1): no
   * picture check exists in the app yet — pictures painted in the app come from spells that went through the same words
   * check; an uploaded photo is not looked at (see docs/planets.md).
   */
  async check(words: string): Promise<{ state: WorkCheckState; reason: string | null }> {
    const w = words.trim();
    if (!w) return { state: 'ok', reason: null };
    const r = await moderateText(w, this.llm);
    return r.flagged ? { state: 'held', reason: r.categories.join(',') || 'other' } : { state: 'ok', reason: null };
  }

  /**
   * 2-1 Saturn (M-R316): a voice kororin's topic and moods come from its words (the post's text — typed, or what the
   * speech-to-text heard before posting), asked of the ordinary cheap text model (LLM: the same Flash-Lite chain as the
   * words check). Its cost is a small cost of the request it runs in (cost-scope: the poster's free feature, accrued like
   * the words check); the admin backfill runs without a member, so there it is recorded only (the operator's).
   * null = not known (the model failed): the work keeps no topic and the backfill asks again.
   */
  async tagsFor(kind: PlanetWorkKind, facts: WorkFacts): Promise<WorkTags> {
    // story 2026-11-25 Venus: a show's topic is asked of the same model (its title, and what is said in it when known);
    // its moods stay how it is spoken (radioTags); the word rules stand when the model has no answer
    if (kind === 'radio_show') {
      const t = await showTopicTags(facts.words, facts.talk, this.llm).catch(() => null);
      return t?.main ? { ...facts.tags, main: t.main } : facts.tags;
    }
    if (kind !== 'saturn_post' || facts.tags.main) return facts.tags;
    return (await voiceTopicTags(facts.words, this.llm).catch(() => null)) ?? facts.tags;
  }

  /** 2-1: the tags (and the check) of a work just made; never fails the making (logged and left to the backfill) */
  async tag(kind: PlanetWorkKind, workId: string, facts0: WorkFacts): Promise<void> {
    try {
      const facts = { ...facts0, tags: await this.tagsFor(kind, facts0) };
      const c = await this.check([facts.words, facts.tags.main ?? '', ...facts.tags.moods].join(' '));
      const now = new Date();
      await this.db.write
        .insert(planetWorkMeta)
        .values({ kind, workId, userId: facts.userId, planet: facts.planet, main: facts.tags.main, moodsJson: facts.tags.moods, bpm: facts.tags.bpm ?? null, checkState: c.state, checkReason: c.reason, checkedAt: now })
        .onConflictDoUpdate({ target: [planetWorkMeta.kind, planetWorkMeta.workId], set: { main: facts.tags.main, moodsJson: facts.tags.moods, bpm: facts.tags.bpm ?? null, checkState: c.state, checkReason: c.reason, checkedAt: now, updatedAt: now } });
    } catch (e) {
      this.log.warn(`tags of ${kind} ${workId} not kept: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** the facts of a stored work, read from its store (null = gone) */
  protected async facts(kind: PlanetWorkKind, id: string): Promise<WorkFacts | null> {
    if (kind === 'planet_post') {
      const [r] = await this.db.read
        .select({ userId: planetPosts.userId, planet: planetPosts.planet, kind: planetPosts.kind, title: planetPosts.title, text: planetPosts.text, design: songs.designJson })
        .from(planetPosts)
        .leftJoin(songs, eq(songs.id, planetPosts.sourceId))
        .where(and(eq(planetPosts.id, id), isNull(planetPosts.deletedAt)));
      if (!r) return null;
      const tags = r.kind === 'song' ? songTags(r.design) : await this.mvTagsOf(id);
      return { userId: r.userId, planet: r.planet === 'mars' ? 'mars' : 'mercury', tags, words: `${r.title} ${r.text}` };
    }
    if (kind === 'book') {
      const [r] = await this.db.read.select().from(books).where(and(eq(books.id, id), isNull(books.deletedAt)));
      return r ? bookFacts(r) : null;
    }
    if (kind === 'game') {
      const [r] = await this.db.read.select().from(games).where(and(eq(games.id, id), isNull(games.deletedAt)));
      return r ? gameFacts(r) : null;
    }
    if (kind === 'goods') {
      const [r] = await this.db.read
        .select({ userId: goods.userId, kind: goods.kind, title: goods.title, spell: jupiterRoots.spellJson })
        .from(goods)
        .leftJoin(jupiterRoots, eq(jupiterRoots.id, goods.rootId))
        .where(and(eq(goods.id, id), isNull(goods.deletedAt)));
      return r ? goodsFacts(r, r.spell) : null;
    }
    if (kind === 'jupiter_post') {
      const [r] = await this.db.read
        .select({ userId: jupiterPosts.userId, text: jupiterPosts.text, spell: jupiterRoots.spellJson })
        .from(jupiterPosts)
        .leftJoin(jupiterRoots, eq(jupiterRoots.id, jupiterPosts.rootId))
        .where(and(eq(jupiterPosts.id, id), isNull(jupiterPosts.deletedAt)));
      return r ? { userId: r.userId, planet: 'jupiter', tags: artTags(r.spell), words: r.text } : null;
    }
    if (kind === 'saturn_post') {
      const [r] = await this.db.read.select({ userId: saturnPosts.userId, text: saturnPosts.text }).from(saturnPosts).where(and(eq(saturnPosts.id, id), isNull(saturnPosts.deletedAt)));
      return r ? { userId: r.userId, planet: 'saturn', tags: genericTags(null), words: r.text } : null;
    }
    const [r] = await this.db.read
      .select({ userId: radioShows.userId, title: radioShows.title, loop: radioShows.loop, cues: radioShows.cuesJson, at: radioShows.createdAt })
      .from(radioShows)
      .where(and(eq(radioShows.id, id), isNull(radioShows.deletedAt)));
    return r ? { userId: r.userId, planet: 'venus', tags: radioTags({ title: r.title, loop: r.loop, cues: Array.isArray(r.cues) ? r.cues.length : null, at: r.at }), words: r.title } : null;
  }

  /** 05 Mars: a video post that is an MV takes its song's genre and moods (its 裏スタジオ video → the MV → the song) */
  protected async mvTagsOf(postId: string): Promise<WorkTags> {
    const [r] = await this.db.read
      .select({ design: songs.designJson })
      .from(planetPosts)
      .innerJoin(marsBackstage, eq(marsBackstage.id, planetPosts.sourceId))
      .innerJoin(mvProjects, sql`${mvProjects.userId} = ${planetPosts.userId} AND (${mvProjects.videoUrl} = ${marsBackstage.url} OR ${mvProjects.lyricsVideoUrl} = ${marsBackstage.url})`)
      .innerJoin(songs, eq(songs.id, mvProjects.songId))
      .where(eq(planetPosts.id, postId))
      .limit(1);
    return r ? mvTags(r.design) : genericTags(null);
  }

  async meta(kind: PlanetWorkKind, id: string): Promise<Meta | null> {
    const [m] = await this.db.read.select().from(planetWorkMeta).where(and(eq(planetWorkMeta.kind, kind), eq(planetWorkMeta.workId, id)));
    return m ?? null;
  }

  /** the tags of works (for a feed); missing ones are absent */
  async tagsOf(kind: PlanetWorkKind, ids: string[]): Promise<Map<string, { tags: WorkTags; view: WorkVisibilityView }>> {
    const out = new Map<string, { tags: WorkTags; view: WorkVisibilityView }>();
    if (!ids.length) return out;
    const rows = ((await this.db.read
      .select()
      .from(planetWorkMeta)
      .where(and(eq(planetWorkMeta.kind, kind), inArray(planetWorkMeta.workId, ids)))) ?? []) as Meta[];
    for (const m of rows) out.set(m.workId, { tags: readTags(m.main, m.moodsJson, m.bpm), view: metaView(kind, m.workId, m) });
    return out;
  }

  /** 2-2: the maker's own visibility of a work (with what is in effect) */
  async visibility(userId: string, kind: PlanetWorkKind, id: string): Promise<WorkVisibilityView> {
    const f = await this.facts(kind, id);
    if (!f || f.userId !== userId) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Work not found');
    return metaView(kind, id, await this.meta(kind, id));
  }

  /**
   * 2-2: the maker sets dachi / public (owner only). Going public runs the check when it has not passed yet; a work that
   * fails keeps its choice but stays dachi in effect, with the reason.
   */
  async setVisibility(userId: string, kind: PlanetWorkKind, id: string, visibility: WorkVisibility): Promise<WorkVisibilityView> {
    const f = await this.facts(kind, id);
    if (!f || f.userId !== userId) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Work not found');
    let m = await this.meta(kind, id);
    if (!m || (visibility === 'public' && m.checkState === 'unchecked')) {
      await this.tag(kind, id, f);
      m = await this.meta(kind, id);
    }
    const now = new Date();
    await this.db.write
      .insert(planetWorkMeta)
      .values({ kind, workId: id, userId, planet: f.planet, main: f.tags.main, moodsJson: f.tags.moods, bpm: f.tags.bpm ?? null, visibility })
      .onConflictDoUpdate({ target: [planetWorkMeta.kind, planetWorkMeta.workId], set: { visibility, updatedAt: now } });
    return metaView(kind, id, { visibility, checkState: m?.checkState ?? 'unchecked', checkReason: m?.checkReason ?? null });
  }

  // --- M-R352 scope (planet / dachi / mine) -------------------------------------------------------------------------

  /** a work's maker and scope (null = gone) */
  async scopeOf(kind: PlanetWorkKind, id: string): Promise<{ userId: string; scope: WorkScope } | null> {
    const t = SCOPE_TABLES[kind];
    const [r] = (await this.db.read
      .select({ userId: t.userId, scope: t.scope })
      .from(t as typeof saturnPosts)
      .where(and(eq(t.id, id), isNull(t.deletedAt)))
      .limit(1)) as { userId: string; scope: string }[];
    return r ? { userId: r.userId, scope: (WORK_SCOPES as readonly string[]).includes(r.scope) ? (r.scope as WorkScope) : DEFAULT_WORK_SCOPE } : null;
  }

  /** how `viewerId` stands to `ownerId` for the scope rule */
  async viewerOf(viewerId: string, ownerId: string): Promise<ScopeViewer> {
    if (viewerId === ownerId) return 'owner';
    if (await this.blockedWith(viewerId, ownerId)) return 'blocked';
    const r = await this.db.read.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM follows f JOIN follows g ON g.follower_id = f.followee_id AND g.followee_id = f.follower_id WHERE f.follower_id = ${viewerId} AND f.followee_id = ${ownerId}`,
    );
    return Number(r.rows[0]?.n ?? 0) > 0 ? 'dachi' : 'other';
  }

  /** may this viewer see this work by its scope (owner all; dachi planet + dachi; others planet; blocked nothing) */
  async canSee(viewerId: string, kind: PlanetWorkKind, id: string): Promise<boolean> {
    const w = await this.scopeOf(kind, id);
    return !!w && scopeVisible(w.scope, await this.viewerOf(viewerId, w.userId));
  }

  /** the owner changes a work's scope later (from their profile); it stays in their own place whatever it is */
  async setScope(userId: string, kind: PlanetWorkKind, id: string, scope: WorkScope): Promise<{ kind: PlanetWorkKind; id: string; scope: WorkScope }> {
    const t = SCOPE_TABLES[kind];
    const out = (await this.db.write
      .update(t as typeof saturnPosts)
      .set({ scope, updatedAt: new Date() })
      .where(and(eq(t.id, id), eq(t.userId, userId), isNull(t.deletedAt)))
      .returning({ id: t.id })) as { id: string }[];
    if (!out.length) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Work not found');
    return { kind, id, scope };
  }

  // --- 2-5 ☆ Bluena ------------------------------------------------------------------------------------------------

  /** ☆ (M-R309): someone else's work into your Bluena (a link); not your own, not a blocked person's, not a gone one */
  async save(userId: string, kind: PlanetWorkKind, id: string, on: boolean, trip?: { planet: HomePlanet; lane: TripLane }): Promise<{ saved: boolean }> {
    if (!on) {
      await this.db.write.delete(bluenaSaves).where(and(eq(bluenaSaves.userId, userId), eq(bluenaSaves.kind, kind), eq(bluenaSaves.postId, id)));
      return { saved: false };
    }
    const f = await this.facts(kind, id);
    // M-R352: only a work this viewer may see by its scope
    if (!f || f.userId === userId || (await this.blockedWith(userId, f.userId)) || !(await this.canSee(userId, kind, id))) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not found');
    if (trip) {
      // client 2026-12-13: a planet's trip holds TRIP_SLOTS kept works until they are watched or let go
      const [n] = await this.db.read
        .select({ n: sql<number>`count(*)::int` })
        .from(bluenaSaves)
        .where(and(eq(bluenaSaves.userId, userId), eq(bluenaSaves.tripPlanet, trip.planet), isNull(bluenaSaves.watchedAt)));
      if ((n?.n ?? 0) >= TRIP_SLOTS) throw apiError(HttpStatus.CONFLICT, 'TRIP_SLOTS_FULL', 'The trip slots are full');
    }
    await this.db.write
      .insert(bluenaSaves)
      .values({ userId, kind, postId: id, tripPlanet: trip?.planet ?? null, tripLane: trip?.lane ?? null })
      .onConflictDoNothing();
    return { saved: true };
  }

  /**
   * 旅 (polish round 2, client 2026-12-13): taken on a trip, nothing chosen, its card faded — passed. A mild no: not offered
   * on this viewer's trips for TRIP_PASS_DAYS (planet-home.service notPassed); not kept, not hidden, the lane lean unchanged.
   */
  async pass(userId: string, kind: PlanetWorkKind, id: string, trip: { planet: HomePlanet; lane: TripLane }, now = new Date()): Promise<{ passed: boolean }> {
    await this.db.write
      .insert(tripPasses)
      .values({ userId, kind, postId: id, planet: trip.planet, lane: trip.lane, createdAt: now })
      .onConflictDoUpdate({ target: [tripPasses.userId, tripPasses.kind, tripPasses.postId], set: { createdAt: now, planet: trip.planet, lane: trip.lane } });
    return { passed: true };
  }

  /** client 2026-12-13 (旅): watched — the trip slot it took is free again (it stays kept in Bluena) */
  async watched(userId: string, kind: PlanetWorkKind, id: string, now = new Date()): Promise<{ freed: boolean }> {
    const out = await this.db.write
      .update(bluenaSaves)
      .set({ watchedAt: now })
      .where(and(eq(bluenaSaves.userId, userId), eq(bluenaSaves.kind, kind), eq(bluenaSaves.postId, id), sql`${bluenaSaves.tripPlanet} IS NOT NULL`, isNull(bluenaSaves.watchedAt)))
      .returning({ id: bluenaSaves.postId });
    return { freed: out.length > 0 };
  }

  /** your ☆ works (newest first): kind + id, the planet UIs open them from their stores */
  async saved(userId: string): Promise<{ kind: PlanetWorkKind; id: string; savedAt: string }[]> {
    const rows = await this.db.read
      .select({ kind: bluenaSaves.kind, id: bluenaSaves.postId, at: bluenaSaves.createdAt })
      .from(bluenaSaves)
      .where(eq(bluenaSaves.userId, userId))
      .orderBy(desc(bluenaSaves.createdAt))
      .limit(500);
    return rows.map((r) => ({ kind: r.kind as PlanetWorkKind, id: r.id, savedAt: r.at.toISOString() }));
  }

  // --- M-R360 〔Bluenaから送る〕 ----------------------------------------------------------------------------------

  /** a stored work as a ダチ card, from its own store (null = gone); the maker's id with it */
  async workCard(kind: PlanetWorkKind, id: string): Promise<{ ownerId: string; card: DachiWorkCardView } | null> {
    const one = async <T>(q: Promise<T[]>) => (await q)[0];
    const kept = { kind, id };
    let r: { ownerId: string; card: DachiWorkCardView } | null = null;
    if (kind === 'saturn_post') {
      const p = await one(this.db.read.select().from(saturnPosts).where(and(eq(saturnPosts.id, id), isNull(saturnPosts.deletedAt))));
      if (p) r = { ownerId: p.userId, card: { kind: 'kororin', title: '', text: clip(p.text, 200), ...(p.voiceAudioUrl ? { url: p.voiceAudioUrl } : {}), ...(p.photoUrl ? { posterUrl: p.photoUrl } : {}), refId: id, kept } };
    } else if (kind === 'jupiter_post') {
      const p = await one(this.db.read.select().from(jupiterPosts).where(and(eq(jupiterPosts.id, id), isNull(jupiterPosts.deletedAt))));
      if (p) r = { ownerId: p.userId, card: { kind: p.kind === 'video' ? 'video' : 'art', title: clip(p.title ?? '', 60), text: clip(p.text ?? '', 200), ...(p.url ? { url: p.url } : {}), ...(p.posterUrl ? { posterUrl: p.posterUrl } : {}), refId: id, kept } };
    } else if (kind === 'planet_post') {
      const p = await one(this.db.read.select().from(planetPosts).where(and(eq(planetPosts.id, id), isNull(planetPosts.deletedAt))));
      if (p) r = { ownerId: p.userId, card: { kind: p.kind === 'video' ? 'video' : 'song', title: clip(p.title, 60), text: clip(p.text, 200), ...(p.url ? { url: p.url } : {}), ...(p.posterUrl ? { posterUrl: p.posterUrl } : {}), refId: id, kept } };
    } else if (kind === 'radio_show') {
      const p = await one(this.db.read.select().from(radioShows).where(and(eq(radioShows.id, id), isNull(radioShows.deletedAt), isNull(radioShows.removedAt))));
      if (p) r = { ownerId: p.userId, card: { kind: 'radio', title: clip(p.title, 60), text: '', ...(p.audioUrl ? { url: p.audioUrl } : {}), ...(p.thumbUrl ? { posterUrl: p.thumbUrl } : {}), refId: id, kept } };
    } else if (kind === 'book') {
      const p = await one(this.db.read.select().from(books).where(and(eq(books.id, id), isNull(books.deletedAt))));
      if (p) r = { ownerId: p.userId, card: { kind: 'book', title: clip(p.title, 60), text: '', ...(p.coverUrl ? { posterUrl: p.coverUrl } : {}), refId: id, kept } };
    } else if (kind === 'game') {
      const p = await one(this.db.read.select().from(games).where(and(eq(games.id, id), isNull(games.deletedAt))));
      if (p) r = { ownerId: p.userId, card: { kind: 'game', title: clip(p.title, 60), text: '', ...(p.coverUrl ? { posterUrl: p.coverUrl } : {}), refId: id, kept } };
    } else if (kind === 'goods') {
      const p = await one(this.db.read.select().from(goods).where(and(eq(goods.id, id), isNull(goods.deletedAt))));
      if (p) r = { ownerId: p.userId, card: { kind: 'art', title: clip(p.title, 60), text: '', ...(p.artUrl ? { posterUrl: p.artUrl } : {}), refId: id, kept } };
    }
    if (!r) return null;
    const [u] = await this.db.read.select({ name: users.displayName }).from(users).where(and(eq(users.id, r.ownerId), isNull(users.deletedAt), isNull(users.suspendedAt)));
    if (!u) return null;
    return { ownerId: r.ownerId, card: { ...r.card, by: clip(u.name ?? '', 40) } };
  }

  /**
   * The card of a work kept in `senderId`'s Bluena, for `recipientId` (a ダチ): only while the sender still keeps it and
   * may see it, and the ダチ may see it by its scope (blocks either way included). 404 otherwise (nothing told).
   */
  async keptCard(senderId: string, recipientId: string, ref: { kind: PlanetWorkKind; id: string }): Promise<DachiWorkCardView> {
    const saved = (await this.db.read.select({ x: bluenaSaves.postId }).from(bluenaSaves).where(and(eq(bluenaSaves.userId, senderId), eq(bluenaSaves.kind, ref.kind), eq(bluenaSaves.postId, ref.id))).limit(1)).length > 0;
    const w = saved ? await this.workCard(ref.kind, ref.id) : null;
    const ok = !!w && keptSendable({ saved, senderSees: await this.canSee(senderId, ref.kind, ref.id), recipientSees: await this.canSee(recipientId, ref.kind, ref.id) });
    if (!w || !ok) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not found');
    return w.card;
  }

  /** the 〔Bluenaから送る〕 picker: the sender's kept works (newest first), each with whether this ダチ may see it */
  async sendable(senderId: string, recipientId: string, limit = 60): Promise<BluenaSendable[]> {
    const out: BluenaSendable[] = [];
    for (const s of (await this.saved(senderId)).slice(0, limit)) {
      const w = await this.workCard(s.kind, s.id);
      if (!w || !(await this.canSee(senderId, s.kind, s.id))) continue;
      out.push({ kind: s.kind, id: s.id, card: w.card, savedAt: s.savedAt, ok: await this.canSee(recipientId, s.kind, s.id) });
    }
    return out;
  }

  private async blockedWith(a: string, b: string): Promise<boolean> {
    const r = await this.db.read
      .select({ x: userBlocks.blockerId })
      .from(userBlocks)
      .where(sql`(${userBlocks.blockerId} = ${a} AND ${userBlocks.blockedId} = ${b}) OR (${userBlocks.blockerId} = ${b} AND ${userBlocks.blockedId} = ${a})`)
      .limit(1);
    if (r.length) return true;
    // 2-3 (M-R317): a person the viewer reported is hidden for them (one way)
    const h = await this.db.read.select({ x: personHides.userId }).from(personHides).where(and(eq(personHides.userId, a), eq(personHides.hiddenId, b))).limit(1);
    return h.length > 0;
  }

  // --- backfill -----------------------------------------------------------------------------------------------------

  /**
   * 2-1 for the works made before tags existed: `limit` of each store at a time (oldest first) get their tags (a
   * song's from its designJson, an art's from its root's spell when known, a voice kororin's from its words) and the
   * check. Their visibility stays the default (null). Saturn also again: the kororins whose topic is not known yet (the
   * model failed when they were made) — counted only when they get one now, so the repeat ends at 0 even while the model
   * is down.
   */
  async backfill(limit = 200): Promise<Record<PlanetWorkKind, number>> {
    const missing = (kind: PlanetWorkKind, id: SQL) => sql`NOT EXISTS (SELECT 1 FROM planet_work_meta pm WHERE pm.kind = ${kind} AND pm.work_id = ${id})`;
    const pick = async (kind: PlanetWorkKind, t: typeof planetPosts | typeof jupiterPosts | typeof saturnPosts | typeof radioShows | typeof books | typeof games | typeof goods, extra?: SQL) =>
      (
        await this.db.read
          .select({ id: t.id })
          .from(t as typeof planetPosts)
          .where(and(isNull(t.deletedAt), missing(kind, sql`${t.id}`), extra))
          .orderBy(t.createdAt)
          .limit(limit)
      ).map((r) => r.id);
    const done = { saturn_post: 0, jupiter_post: 0, planet_post: 0, radio_show: 0, goods: 0, book: 0, game: 0 } as Record<PlanetWorkKind, number>;
    const lists: [PlanetWorkKind, string[]][] = [
      ['planet_post', await pick('planet_post', planetPosts)],
      ['jupiter_post', await pick('jupiter_post', jupiterPosts)],
      ['saturn_post', await pick('saturn_post', saturnPosts, isNull(saturnPosts.replyToId))],
      ['radio_show', await pick('radio_show', radioShows)],
      ['book', await pick('book', books)],
      ['game', await pick('game', games)],
    ];
    for (const [kind, ids] of lists)
      for (const id of ids) {
        const f = await this.facts(kind, id);
        if (!f) continue;
        await this.tag(kind, id, f);
        done[kind]++;
      }
    // 2-1 Saturn: the kororins tagged without a topic (the model failed then), asked again
    const untopiced = (
      await this.db.read
        .select({ id: planetWorkMeta.workId })
        .from(planetWorkMeta)
        .where(and(eq(planetWorkMeta.kind, 'saturn_post'), isNull(planetWorkMeta.main)))
        .orderBy(planetWorkMeta.createdAt)
        .limit(limit)
    ).map((r) => r.id);
    for (const id of untopiced) {
      const f = await this.facts('saturn_post', id);
      if (!f) continue;
      const tags = await this.tagsFor('saturn_post', f);
      if (!tags.main) continue;
      await this.tag('saturn_post', id, { ...f, tags });
      done.saturn_post++;
    }
    // 05: Mars videos and Venus shows tagged before their values existed (no main class) — again where it can be had now
    // (an MV's song, a show's title); counted only when one is found, so the repeat ends at 0
    const untagged = async (kind: PlanetWorkKind, planet: HomePlanet) =>
      (
        await this.db.read
          .select({ id: planetWorkMeta.workId })
          .from(planetWorkMeta)
          .where(and(eq(planetWorkMeta.kind, kind), eq(planetWorkMeta.planet, planet), isNull(planetWorkMeta.main), sql`${planetWorkMeta.moodsJson} = '[]'::jsonb`))
          .orderBy(planetWorkMeta.createdAt)
          .limit(limit)
      ).map((r) => r.id);
    for (const [kind, planet] of [
      ['planet_post', 'mars'],
      ['radio_show', 'venus'],
    ] as const)
      for (const id of await untagged(kind, planet)) {
        const f = await this.facts(kind, id);
        if (!f || (!f.tags.main && !f.tags.moods.length)) continue;
        await this.tag(kind, id, f);
        done[kind]++;
      }
    return done;
  }
}
