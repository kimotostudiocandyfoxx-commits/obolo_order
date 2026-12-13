import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { PlanetHomeService } from './planet-home.service';
import { PlanetWorksService } from './planet-works.service';

/**
 * 旅 (client 2026-12-13) on a real Postgres with every migration applied: the three lanes are strangers' public Mars works,
 * never a followed maker's, never one already kept; trend follows the week's ☆ and keeps, recommended the main tags of what
 * you kept, fresh leaves out makers you kept from; a young viewer meets no stranger. Skipped without a database:
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/planets/planet-trip.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!URL)('旅 lanes (Postgres)', () => {
  let db: Database;
  let home: PlanetHomeService;
  const q = async <T = Record<string, unknown>>(s: ReturnType<typeof sql>) => ((await db.write.execute(s)) as unknown as { rows: T[] }).rows;
  const user = async (name: string, birthYear = 1990) =>
    (await q<{ id: string }>(sql`INSERT INTO users (email, handle, display_name, onboarding_json) VALUES (${`${name}@trip.test`}, ${`trip_${name}`}, ${name}, ${JSON.stringify({ birthYear })}::jsonb) RETURNING id`))[0].id;
  const post = async (by: string, title: string, main: string | null) => {
    const id = (await q<{ id: string }>(sql`INSERT INTO planet_posts (user_id, planet, kind, url, title) VALUES (${by}, 'mars', 'film', 'https://x/f.mp4', ${title}) RETURNING id`))[0].id;
    await q(sql`INSERT INTO planet_work_meta (kind, work_id, user_id, planet, main, visibility, check_state) VALUES ('planet_post', ${id}, ${by}, 'mars', ${main}, 'public', 'ok')`);
    return id;
  };
  const wipe = async () => {
    const mine = sql`(SELECT id FROM users WHERE email LIKE '%@trip.test')`;
    for (const t of ['bluena_saves', 'trip_passes', 'work_hides', 'star_events', 'planet_work_meta', 'planet_posts']) await db.write.execute(sql`DELETE FROM ${sql.raw(t)} WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM follows WHERE follower_id IN ${mine} OR followee_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@trip.test'`);
  };
  let me = '';
  let kid = '';
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 4 } as AppConfig);
    home = Object.assign(Object.create(PlanetHomeService.prototype), { db }) as PlanetHomeService;
    await wipe();
    me = await user('me');
    kid = await user('kid', 2020);
    const followed = await user('followed');
    const a = await user('a');
    const b = await user('b');
    const c = await user('c');
    await q(sql`INSERT INTO follows (follower_id, followee_id) VALUES (${me}, ${followed})`);
    ids.followed = await post(followed, 'followed', 'rock');
    ids.hot = await post(a, 'hot', 'jazz');
    ids.kept = await post(b, 'kept', 'rock');
    ids.rock = await post(c, 'rock', 'rock');
    ids.b2 = await post(b, 'b2', 'pop');
    // the week's ☆ on "hot" (from b and c), and me keeping b's "kept"
    await q(sql`INSERT INTO star_events (user_id, target_type, target_id) VALUES (${b}, 'planet_post', ${ids.hot}), (${c}, 'planet_post', ${ids.hot})`);
    await q(sql`INSERT INTO bluena_saves (user_id, kind, post_id) VALUES (${me}, 'planet_post', ${ids.kept})`);
  });
  afterAll(async () => {
    await wipe();
    await db.close();
  });

  it('strangers only, never a kept work; trend first by the week, recommended by kept tags, fresh without kept makers', async () => {
    const got = await home.trip(me, 'mars');
    // only this test's works (other Postgres tests may run at the same time, with their own strangers)
    const ours = new Set(Object.values(ids));
    const v = { ...got, trend: got.trend.filter((w) => ours.has(w.id)), recommended: got.recommended.filter((w) => ours.has(w.id)), fresh: got.fresh.filter((w) => ours.has(w.id)) };
    const all = [...v.trend, ...v.recommended, ...v.fresh].map((w) => w.id);
    expect(v.young).toBe(false);
    expect(all).not.toContain(ids.followed);
    expect(all).not.toContain(ids.kept);
    expect(v.trend[0].id).toBe(ids.hot);
    expect(v.recommended[0].id).toBe(ids.rock); // rock: the main tag of what I kept
    expect(v.fresh.map((w) => w.id)).not.toContain(ids.b2); // b: I kept from them
    expect(v.fresh.map((w) => w.id)).toEqual(expect.arrayContaining([ids.hot, ids.rock]));
    expect(v.trend.every((w) => w.rel === 'stranger')).toBe(true);
  });

  it('a young viewer meets no stranger', async () => {
    const v = await home.trip(kid, 'mars');
    expect(v.young).toBe(true);
    expect([...v.trend, ...v.recommended, ...v.fresh].filter((w) => w.rel === 'stranger')).toEqual([]);
  });

  // client 2026-12-13: 8 slots per planet (kept on a trip, freed when watched or let go) and the lane you keep from most
  it('trip keeps fill the slots, watched or let go frees one; full → TRIP_SLOTS_FULL', async () => {
    const works = Object.assign(Object.create(PlanetWorksService.prototype), { db }) as PlanetWorksService;
    // the visibility checks are the works service's own (tested there): here only the slots
    Object.assign(works, { facts: async () => ({ userId: 'someone-else' }), blockedWith: async () => false, canSee: async () => true });
    const maker = await user('slotmaker');
    const made: string[] = [];
    for (let i = 0; i < 9; i++) made.push(await post(maker, `slot${i}`, 'ambient'));
    const mine = await user('slotme');
    for (let i = 0; i < 8; i++) await works.save(mine, 'planet_post', made[i], true, { planet: 'mars', lane: i < 6 ? 'fresh' : 'trend' });
    let v = await home.trip(mine, 'mars');
    expect(v.slots?.map((w) => w.id)).toEqual(made.slice(0, 8)); // oldest first
    expect(v.lean).toBe('fresh'); // 6 of 8 from まだ知らない人
    await expect(works.save(mine, 'planet_post', made[8], true, { planet: 'mars', lane: 'trend' })).rejects.toMatchObject({ response: { error: { code: 'TRIP_SLOTS_FULL' } } });
    // other planets' slots are their own
    expect((await home.trip(mine, 'jupiter')).slots ?? []).toEqual([]);
    expect((await works.watched(mine, 'planet_post', made[0])).freed).toBe(true);
    expect((await works.watched(mine, 'planet_post', made[0])).freed).toBe(false); // once
    await works.save(mine, 'planet_post', made[1], false); // let go
    v = await home.trip(mine, 'mars');
    expect(v.slots?.map((w) => w.id)).toEqual(made.slice(2, 8));
    await works.save(mine, 'planet_post', made[8], true, { planet: 'mars', lane: 'trend' });
    expect((await home.trip(mine, 'mars')).slots).toHaveLength(7);
    // a kept work outside a trip takes no slot and cannot be "watched" out of one
    const other = await post(maker, 'plain', 'ambient');
    await works.save(mine, 'planet_post', other, true);
    expect((await home.trip(mine, 'mars')).slots).toHaveLength(7);
    expect((await works.watched(mine, 'planet_post', other)).freed).toBe(false);
  });

  it('a main tag let go of twice (never kept) goes last in あなたにおすすめ', async () => {
    const v0 = await user('tasteme');
    const m = await user('tastemaker');
    const d1 = await post(m, 'drop1', 'noise');
    const d2 = await post(m, 'drop2', 'noise');
    const n3 = await post(m, 'noise3', 'noise');
    const ok = await post(m, 'calm', 'calm');
    await q(sql`INSERT INTO work_hides (user_id, kind, target_id) VALUES (${v0}, 'planet_post', ${d1}), (${v0}, 'planet_post', ${d2})`);
    const got = (await home.trip(v0, 'mars')).recommended.map((w) => w.id).filter((id) => id === n3 || id === ok);
    expect(got).toEqual([ok, n3]);
  });
  // polish round 2 (client 2026-12-13): taken, nothing chosen, faded — passed: a mild no (not offered for TRIP_PASS_DAYS)
  it('a passed work is not offered again for a while, takes no slot and is not hidden; later it may come back', async () => {
    const v0 = await user('passer');
    const m = await user('passmaker');
    const p1 = await post(m, 'pass1', 'jazz');
    const works = Object.assign(Object.create(PlanetWorksService.prototype), { db }) as PlanetWorksService;
    const offered = async (at = new Date()) => {
      const v = await home.trip(v0, 'mars', at);
      return [...v.trend, ...v.recommended, ...v.fresh].some((w) => w.id === p1);
    };
    expect(await offered()).toBe(true);
    expect((await works.pass(v0, 'planet_post', p1, { planet: 'mars', lane: 'fresh' })).passed).toBe(true);
    expect((await works.pass(v0, 'planet_post', p1, { planet: 'mars', lane: 'trend' })).passed).toBe(true); // again: no error
    expect(await offered()).toBe(false);
    expect((await home.trip(v0, 'mars')).slots ?? []).toEqual([]);
    expect(await q(sql`SELECT 1 FROM work_hides WHERE user_id = ${v0}`)).toHaveLength(0);
    // passed long ago: offered again
    await q(sql`UPDATE trip_passes SET created_at = now() - interval '15 days' WHERE user_id = ${v0}`);
    expect(await offered()).toBe(true);
  });
});
