import { MockProvider } from '@obolo/ai';
import type { HomePlanet, WorkScope } from '@obolo/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { NovelService } from '../craft/novel.service';
import { Database } from '../db/db';
import { JupiterService } from '../jupiter/jupiter.service';
import { RadioService } from '../radio/radio.service';
import { SaturnService } from '../saturn/saturn.service';
import { ContinentsService } from './continents.service';
import { PlanetHomeService } from './planet-home.service';
import { PlanetWorksService } from './planet-works.service';

/**
 * M-R352 — the three-level visibility of works (planet / dachi / mine) on a real Postgres with every migration applied:
 * the owner sees all; a dachi sees planet + dachi; a 推し who is not a dachi and any stranger see planet only; a blocked
 * person sees nothing. Every work still sits in the owner's own place. Skipped without a database:
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/planets/work-scope.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;
const of = <T>(cls: { prototype: T }, deps: Record<string, unknown>): T => Object.assign(Object.create(cls.prototype as object), deps) as T;

describe.skipIf(!URL)('M-R352 work scope: owner / dachi / 推し / stranger / blocked (Postgres)', () => {
  let db: Database;
  let me = '';
  let dachi = '';
  let oshi = '';
  let stranger = '';
  let blocked = '';
  const llm = new MockProvider();
  let works: PlanetWorksService;
  let home: PlanetHomeService;
  let continents: ContinentsService;
  let jupiter: JupiterService;
  const posts: Record<WorkScope, string> = { planet: '', dachi: '', mine: '' };

  const q = async <T = Record<string, unknown>>(s: ReturnType<typeof sql>) => ((await db.write.execute(s)) as unknown as { rows: T[] }).rows;
  const user = async (name: string) =>
    (await q<{ id: string }>(sql`INSERT INTO users (email, handle, display_name, onboarding_json) VALUES (${`${name}@scope.test`}, ${`scope_${name}`}, ${name}, '{"birthYear":1990}'::jsonb) RETURNING id`))[0].id;
  const wipe = async () => {
    const mine = sql`(SELECT id FROM users WHERE email LIKE '%@scope.test')`;
    for (const t of ['bluena_saves', 'star_events', 'planet_work_meta', 'jupiter_posts', 'jupiter_roots', 'saturn_posts', 'radio_shows', 'books', 'planet_homes'])
      await db.write.execute(sql`DELETE FROM ${sql.raw(t)} WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM user_blocks WHERE blocker_id IN ${mine} OR blocked_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM follows WHERE follower_id IN ${mine} OR followee_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@scope.test'`);
  };

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 4 } as AppConfig);
    await wipe();
    [me, dachi, oshi, stranger, blocked] = [await user('me'), await user('dachi'), await user('oshi'), await user('stranger'), await user('blocked')];
    // dachi = mutual follows; oshi follows me (I am their 推し) but I do not follow back; blocked was a dachi, then blocked
    await db.write.execute(sql`INSERT INTO follows (follower_id, followee_id) VALUES (${me}, ${dachi}), (${dachi}, ${me}), (${oshi}, ${me}), (${me}, ${blocked}), (${blocked}, ${me})`);
    await db.write.execute(sql`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${me}, ${blocked})`);
    works = new PlanetWorksService(db, llm);
    home = new PlanetHomeService(db);
    continents = new ContinentsService(db);
    jupiter = of(JupiterService, { db, llm, works });
    for (const scope of ['planet', 'dachi', 'mine'] as const) {
      const [{ id: rootId }] = await q<{ id: string }>(sql`INSERT INTO jupiter_roots (user_id, kind, url, title) VALUES (${me}, 'photo', ${`https://x/${scope}.png`}, ${scope}) RETURNING id`);
      posts[scope] = (await jupiter.create(me, { rootId, text: '', filter: 'none', branch: 0, scope } as never)).id;
      // made public and checked, so only the scope decides whether it reaches strangers' continents
      await works.setVisibility(me, 'jupiter_post', posts[scope], 'public');
    }
  });
  afterAll(async () => {
    await wipe();
    await db.close();
  });

  const aroundOf = async (viewer: string, planet: HomePlanet = 'jupiter') => (await home.feed(viewer, planet)).around.filter((w) => w.author.id === me).map((w) => w.id).sort();
  const continentOf = async (viewer: string) =>
    ((await (continents as unknown as { works(v: string, p: HomePlanet, r: null): Promise<{ id: string }[]> }).works(viewer, 'jupiter', null)) ?? []).map((w) => w.id).filter((id) => Object.values(posts).includes(id)).sort();
  const personOf = async (viewer: string) => (await home.person(viewer, 'jupiter', me)).works.map((w) => w.id).sort();
  const sorted = (...s: WorkScope[]) => s.map((k) => posts[k]).sort();

  it('the owner: every work in their own place, with its scope', async () => {
    const own = (await home.feed(me, 'jupiter')).own.filter((w) => Object.values(posts).includes(w.id));
    expect(own.map((w) => w.id).sort()).toEqual(sorted('planet', 'dachi', 'mine'));
    expect(Object.fromEntries(own.map((w) => [w.id, w.scope]))).toEqual({ [posts.planet]: 'planet', [posts.dachi]: 'dachi', [posts.mine]: 'mine' });
    expect(await personOf(me)).toEqual(sorted('planet', 'dachi', 'mine'));
  });

  it('a dachi: planet + dachi, on their home and on the owner’s profile', async () => {
    expect(await aroundOf(dachi)).toEqual(sorted('planet', 'dachi'));
    expect(await personOf(dachi)).toEqual(sorted('planet', 'dachi'));
    expect(await works.canSee(dachi, 'jupiter_post', posts.dachi)).toBe(true);
    expect(await works.canSee(dachi, 'jupiter_post', posts.mine)).toBe(false);
  });

  it('a 推し who is not a dachi, and a stranger: planet only (continents too)', async () => {
    expect(await aroundOf(oshi)).toEqual(sorted('planet'));
    expect(await personOf(oshi)).toEqual(sorted('planet'));
    expect(await continentOf(stranger)).toEqual(sorted('planet'));
    expect(await continentOf(dachi)).toEqual(sorted('planet'));
    expect(await works.canSee(stranger, 'jupiter_post', posts.planet)).toBe(true);
    expect(await works.canSee(stranger, 'jupiter_post', posts.dachi)).toBe(false);
    // ★ (ranking) and ☆ (Bluena) only on what one may see
    await expect(jupiter.setStar(stranger, posts.dachi, true)).rejects.toMatchObject({ status: 404 });
    await expect(jupiter.setStar(stranger, posts.planet, true)).resolves.toMatchObject({ starredByMe: true });
    await expect(works.save(oshi, 'jupiter_post', posts.dachi, true)).rejects.toMatchObject({ status: 404 });
    await expect(works.save(dachi, 'jupiter_post', posts.dachi, true)).resolves.toEqual({ saved: true });
  });

  it('a blocked person: nothing', async () => {
    expect(await aroundOf(blocked)).toEqual([]);
    expect(await personOf(blocked)).toEqual([]);
    expect(await continentOf(blocked)).toEqual([]);
    expect(await works.canSee(blocked, 'jupiter_post', posts.planet)).toBe(false);
  });

  it('the owner changes a scope later (profile); nobody else can', async () => {
    await works.setScope(me, 'jupiter_post', posts.mine, 'planet');
    expect(await aroundOf(oshi)).toEqual(sorted('planet', 'mine'));
    await works.setScope(me, 'jupiter_post', posts.mine, 'mine');
    expect(await aroundOf(oshi)).toEqual(sorted('planet'));
    await expect(works.setScope(dachi, 'jupiter_post', posts.mine, 'planet')).rejects.toMatchObject({ status: 404 });
  });

  it('every kind takes the scope it is sent with: a kororin (mine), a show (dachi), a book (planet → dachi)', async () => {
    const [{ id: koro }] = await q<{ id: string }>(sql`INSERT INTO saturn_posts (user_id, text, voice_audio_url, room) VALUES (${me}, 'ひみつ', 'https://x/v.m4a', 1) RETURNING id`);
    await of(SaturnService, { db }).publish(me, koro, 'mine');
    expect((await home.feed(me, 'saturn')).own.some((w) => w.id === koro && w.scope === 'mine')).toBe(true);
    expect((await home.feed(dachi, 'saturn')).around.some((w) => w.id === koro)).toBe(false);

    const [{ id: show }] = await q<{ id: string }>(sql`INSERT INTO radio_shows (user_id, title, audio_url, seconds, cues_json) VALUES (${me}, 'ばんぐみ', 'https://x/r.m4a', 30, '[]'::jsonb) RETURNING id`);
    await of(RadioService, { db, works }).publishShow(me, show, true, 'dachi');
    expect((await home.feed(dachi, 'venus')).around.some((w) => w.id === show)).toBe(true);
    expect((await home.feed(oshi, 'venus')).around.some((w) => w.id === show)).toBe(false);

    const [{ id: book }] = await q<{ id: string }>(sql`INSERT INTO books (user_id, title, spell_json, done) VALUES (${me}, 'ほん', '[]'::jsonb, true) RETURNING id`);
    const novels = of(NovelService, { db, works });
    await novels.fly(me, book, true);
    expect((await home.feed(oshi, 'pluto')).around.some((w) => w.id === book)).toBe(true);
    await novels.fly(me, book, true, 'dachi');
    expect((await home.feed(oshi, 'pluto')).around.some((w) => w.id === book)).toBe(false);
    expect((await home.feed(dachi, 'pluto')).around.some((w) => w.id === book)).toBe(true);
  });
});
