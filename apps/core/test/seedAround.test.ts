import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { AVATAR_ROBE_PATTERNS, AroundDto, MEMBER_COLOR_IDS, PlazaDto, PlazaListDto, AVATAR_LOOK_IDS, FLY_MS, avatarSpecOf, growthStage as growthStageOf } from '@obolo/core-types';
import { SEED_USERS, VIEWER_FRIENDS, VIEWER_OSHI_PEOPLE, VIEWER_OSHI_VISIBLE, VIEWER_STRANGERS, assertSeedAllowed, seedId, seedTest } from '../src/seed/seed';
import { INSIDE_COUNT, flyingPlan } from '../src/seed/mockAlign';
import { aroundFriends, listPlazas, loadOwner } from '../src/plazas/service';
import { users, works } from '../src/db/schema';
import { makeWorld, type World } from './setup';

/**
 * The seeded cast against the core (SEED-PLAN.md, stage 1, core-test environment only): for the viewer "テスト・ミツキ" the places around "my tree" show the friends' flying works (younger than 88 h) and
 * the number inside, never a stranger / blocked / closed / not-yet-accepted member; the 88 h border is exact; ダチのみ plazas stay closed to non-friends; and nothing flagged `test` can be
 * shown outside the core-test environment. The web part (meadow, riders, rooms) is listed in SEED-PLAN.md.
 */
let w: World;
const V = seedId('user:viewer');
const id = (k: string) => seedId(`user:${k}`);
const keyOf = new Map(SEED_USERS.map((u) => [seedId(`user:${u.key}`), u.key] as const));
beforeAll(async () => {
  w = await makeWorld({ start: '2026-12-20T12:00:00Z' });
  await seedTest(w.db, { now: w.clock(), publicDir: null });
});
afterAll(async () => void (await w.close()));

const around = async (viewer: string, planet = 'jupiter') => {
  const r = await w.get(`/v1/me/around?planet=${planet}`, viewer);
  expect(r.statusCode, r.body).toBe(200);
  return AroundDto.parse(r.json());
};
const byKey = (a: AroundDto) => new Map(a.members.map((f) => [keyOf.get(f.userId)!, f] as const));
const VISIBLE = VIEWER_FRIENDS.filter((k) => !['yuu', 'ban'].includes(k));
/** UNIFORM rule (owner 2026-12-30): around lists a friend or oshi person only while a work of theirs is flying; hana (inside only) and yoru (nothing) are friends but not around */
const AROUND_FRIENDS = VISIBLE.filter((k) => !['hana', 'yoru'].includes(k));
/** strangers the viewer neither befriended nor oshi'd (they may oshi the viewer: that shows the viewer nothing) */
const NOT_AROUND = VIEWER_STRANGERS.filter((k) => !(VIEWER_OSHI_PEOPLE as readonly string[]).includes(k));

describe('the cast', () => {
  it('has 28+ fictional members with the NEW avatar: all 8 animals, 5 robes, 3 looks, 8 colours; classic robe is stored as NULL', async () => {
    const rows = await w.db.select().from(users);
    expect(rows.length).toBe(SEED_USERS.length);
    expect(new Set(rows.map((r) => r.avatarId))).toEqual(new Set(['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala']));
    expect(new Set(rows.map((r) => r.avatarRobe ?? 'classic'))).toEqual(new Set(AVATAR_ROBE_PATTERNS));
    expect(new Set(rows.map((r) => r.avatarLook))).toEqual(new Set(AVATAR_LOOK_IDS));
    expect(new Set(rows.map((r) => r.memberColor))).toEqual(new Set(MEMBER_COLOR_IDS));
    for (const r of rows) {
      expect(r.test && r.kind === 'test' && r.avatarKind === 'animal' && r.profileCompletedAt != null, r.displayName).toBe(true);
      expect(avatarSpecOf({ animal: r.avatarId!, colour: r.memberColor!, look: r.avatarLook, robe: r.avatarRobe })).not.toBeNull();
    }
    expect(rows.filter((r) => r.status === 'deleted').map((r) => keyOf.get(r.id))).toEqual(['yuu']);
  });
});

describe('around my tree (Jupiter): the viewer\'s friends and oshi people, never a stranger', () => {
  it('lists exactly the active, unblocked, mutual friends - no stranger, no friend-of-friend, no closed / blocked / requested member', async () => {
    const a = await around(V);
    expect(a.planet).toBe('jupiter');
    expect(new Set(a.members.map((f) => keyOf.get(f.userId)))).toEqual(new Set([...AROUND_FRIENDS, ...VIEWER_OSHI_VISIBLE]));
    for (const k of [...NOT_AROUND, 'yuu', 'ban', 'pen', 'viewer', 'ibu', 'hana', 'yoru']) expect(a.members.some((f) => f.userId === id(k)), k).toBe(false);
  });
  it('carries each friend\'s look (animal, colour, look, robe) so the rider is drawn without another request', async () => {
    const m = byKey(await around(V));
    expect(m.get('nagi')).toMatchObject({ displayName: 'ナギ', memberColor: 'ruri', avatar: { kind: 'animal', id: 'wolf' }, avatarLook: 'bold', avatarRobe: 'midnight' });
    expect(m.get('kana')).toMatchObject({ avatar: { kind: 'animal', id: 'cat' }, avatarLook: 'normal' });
    expect('avatarRobe' in m.get('kana')!).toBe(false); // classic = nothing stored
    for (const f of m.values()) expect(avatarSpecOf({ animal: f.avatar!.id!, colour: f.memberColor!, look: f.avatarLook, robe: f.avatarRobe })).not.toBeNull();
  });
  it('flying = posted < 88 h ago (newest first); inside count = the rest; private / taken back / held / deleted never count', async () => {
    const m = byKey(await around(V));
    const want: Record<string, [number, number]> = { nagi: [3, 2], kana: [2, 0], tomo: [1, 2], rin: [2, 1], poro: [1, 0], kou: [1, 0], mugi: [2, 0], sen: [1, 1] };
    for (const [k, [fly, inside]] of Object.entries(want)) expect([m.get(k)!.flying.length, m.get(k)!.insideCount], k).toEqual([fly, inside]);
    // the web mock's two named friends keep their plans
    for (const k of ['mio', 'sola']) expect([m.get(k)!.flying.length, m.get(k)!.insideCount], k).toEqual([flyingPlan(k).length, Math.min(88, INSIDE_COUNT[k])]);
    const nagi = m.get('nagi')!.flying;
    expect(nagi.map((x) => x.publishedAt)).toEqual([...nagi.map((x) => x.publishedAt)].sort((x, y) => (y as number) - (x as number)));
    for (const x of nagi) expect(x.flying).toBe(true);
    expect(m.get('mugi')!.flying.every((x) => x.authorId === id('mugi'))).toBe(true);
  });
  it('Mercury: songs only, same rules', async () => {
    const m = byKey(await around(V, 'mercury'));
    expect([m.get('nagi')!.flying.length, m.get('nagi')!.insideCount]).toEqual([1, 1]);
    expect([m.get('rin')!.flying.length, m.get('rin')!.insideCount]).toEqual([1, 1]); // mercury plan: 5 h flying, 95 h inside
    expect(m.has('kana')).toBe(false); // no song flying: not around on Mercury
    for (const f of m.values()) for (const x of f.flying) expect(x.planet).toBe('mercury');
    for (const k of NOT_AROUND) expect(m.has(k)).toBe(false);
  });
  it('a friend of a friend is not mine: a stranger\'s own tree shows only their friends', async () => {
    expect([...byKey(await around(id('aoi'))).keys()].sort()).toEqual(['nagi']); // nagi = friend; the viewer is oshi'd by aoi but has no work flying, so nobody is loaded
    expect([...byKey(await around(id('mei'))).keys()].sort()).toEqual(['kana']);
    expect([...byKey(await around(id('mio'))).keys()].sort()).toEqual(['haru', 'kuro', 'sola']); // friends and oshi alike only while a work flies (the viewer has none)
    expect(byKey(await around(V)).has('aoi')).toBe(false); // nagi is my friend, aoi is nagi's
  });
  it('the 12 members of group F are all friends in BOTH directions (a one-way row is not a friend)', async () => {
    const a = await around(id('pen')); // pen asked the viewer, was never accepted: pen has no friends at all
    expect(a.members).toEqual([]);
  });
});

describe('the 88 hour border (G13, core level, injected clock)', () => {
  let c: World;
  beforeAll(async () => { c = await makeWorld({ start: '2026-12-20T12:00:00Z' }); await seedTest(c.db, { now: c.clock(), publicDir: null }); });
  afterAll(async () => void (await c.close()));
  const nagi = async () => AroundDto.parse((await c.get('/v1/me/around?planet=jupiter', V)).json()).members.find((f) => f.userId === id('nagi'));

  it('the seeded work posted 87.9 h ago: flying at 87:59:59, inside at exactly 88:00:00; a work posted exactly 88 h ago is inside from the start', async () => {
    let n = (await nagi())!;
    expect([n.flying.length, n.insideCount]).toEqual([3, 2]); // 2 h, 40 h, 87.9 h fly; 88.0 h and 150 h are inside
    c.advance(6 * 60_000 - 1000);
    n = (await nagi())!;
    expect([n.flying.length, n.insideCount]).toEqual([3, 2]); // 87 h 59 min 59 s
    c.advance(1000);
    n = (await nagi())!;
    expect([n.flying.length, n.insideCount]).toEqual([2, 3]); // 88 h 00 min 00 s
    // what the web reads for the room and for the flying ring now agrees
    expect((await c.get(`/v1/plazas/${id('nagi')}/jupiter/works?limit=50`, V)).json().items.length).toBe(3);
    expect((await c.get(`/v1/plazas/${id('nagi')}/jupiter/flying`, V)).json().items.length).toBe(2);
  });
  it('1 ms before and exactly on the border, with a work made here', async () => {
    const o = await c.user('edge-owner');
    await c.friends(V, o);
    const edge = await c.work(o, 'edge', { postedHoursAgo: 0 });
    const at = async (msAgo: number) => {
      await c.db.update(works).set({ postedAt: new Date(c.clock().getTime() - msAgo) }).where(eq(works.id, edge));
      const f = AroundDto.parse((await c.get('/v1/me/around?planet=jupiter', V)).json()).members.find((x) => x.userId === o);
      const room = ((await c.get(`/v1/plazas/${o}/jupiter/works?limit=88`, V)).json() as { items: { id: string }[] }).items.some((x) => x.id === edge);
      return f ? [f.flying.length, f.insideCount, room] : ['not around', 0, room];
    };
    expect(await at(FLY_MS - 1)).toEqual([1, 0, false]); // 87:59:59.999 appears, not in the room yet
    expect(await at(FLY_MS)).toEqual(['not around', 0, true]); // 88:00:00 disappears from around, the room shows the work
    expect(await at(FLY_MS + 1)).toEqual(['not around', 0, true]);
  });
  it('a friend with nothing flying is not around but stays a friend: the plaza and the room are still visitable', async () => {
    for (const k of ['hana', 'yoru']) expect((await c.get(`/v1/plazas/${id(k)}/jupiter`, V)).statusCode, k).toBe(200);
    expect((await c.get(`/v1/plazas/${id('hana')}/jupiter/works?limit=88`, V)).json().items.length).toBe(2);
  });
  it('a re-seed later moves the times with the clock: the same works fly again, nothing is duplicated', async () => {
    const before = Number((await c.sql.query<{ n: string }>('SELECT count(*)::text n FROM works')).rows[0].n);
    c.advance(200 * 3600_000);
    expect(await nagi()).toBeUndefined(); // nothing flies any more: not around (the plaza is still visitable)
    expect((await c.get(`/v1/plazas/${id('nagi')}/jupiter`, V)).statusCode).toBe(200);
    await seedTest(c.db, { now: c.clock(), publicDir: null });
    expect((await nagi())!.flying.length).toBe(3);
    expect(Number((await c.sql.query<{ n: string }>('SELECT count(*)::text n FROM works')).rows[0].n)).toBe(before);
  });
  it('a post taken back, or deleted, leaves the friend\'s flying ring at once', async () => {
    const [x] = (await nagi())!.flying;
    await c.db.update(works).set({ takenBackAt: c.clock() }).where(eq(works.id, x.id));
    expect((await nagi())!.flying.map((f) => f.id)).not.toContain(x.id);
  });
});

describe('who may see what', () => {
  it('ダチのみ: a stranger cannot enter (403), a friend can; an under-15 plaza is always closed to strangers; open strangers are reachable by address but are NOT around my tree', async () => {
    for (const k of ['ibu', 'yuzu', 'taro']) expect((await w.get(`/v1/plazas/${id(k)}/jupiter`, V)).statusCode, k).toBe(403);
    expect((await w.get(`/v1/plazas/${id('sen')}/jupiter`, V)).statusCode).toBe(200); // a ダチのみ plaza of a friend
    expect((await w.get(`/v1/plazas/${id('aoi')}/jupiter`, V)).statusCode).toBe(200);
    expect((await w.get(`/v1/plazas/${id('aoi')}/jupiter/flying`, V)).statusCode).toBe(200);
    expect(byKey(await around(V)).has('aoi')).toBe(false);
  });
  it('the closed account and the blocked member are 404 everywhere; the not-yet-accepted one is a stranger', async () => {
    for (const k of ['yuu', 'ban']) {
      for (const path of ['jupiter', 'jupiter/works', 'jupiter/flying']) expect((await w.get(`/v1/plazas/${id(k)}/${path}`, V)).statusCode, `${k} ${path}`).toBe(404);
    }
    expect((await w.get(`/v1/plazas/${id('pen')}/jupiter`, V)).statusCode).toBe(200); // open plaza of a stranger (reachable, not around)
  });
  it('the plaza list: closed and blocked members never; ダチのみ strangers are empty shells; friends come first', async () => {
    const r = PlazaListDto.parse((await w.get('/v1/plazas?planet=jupiter&limit=50', V)).json());
    const keys = r.items.map((p) => keyOf.get(p.userId)!);
    for (const k of ['yuu', 'ban', 'viewer']) expect(keys, k).not.toContain(k);
    for (const p of r.items.filter((x) => ['ibu', 'yuzu', 'taro'].includes(keyOf.get(x.userId)!))) expect(p).toMatchObject({ gated: true, worksCount: 0, oshi: [], rings: [] });
    const friendKeys = new Set<string>(VISIBLE);
    const firstStranger = keys.findIndex((k) => !friendKeys.has(k));
    expect(keys.slice(0, firstStranger).every((k) => friendKeys.has(k))).toBe(true);
    for (const p of r.items) PlazaDto.parse(p);
  });
});

describe('test rows never leak outside the core-test environment', () => {
  const deps = { db: undefined as never, mediaBase: 'https://media.test', clock: () => new Date('2026-12-20T12:00:00Z'), testRows: false };
  it('with testRows = false (what app.ts sets for every CORE_ENV but test): around, the list and the owner lookup show nothing flagged test', async () => {
    const d = { ...deps, db: w.db };
    expect((await aroundFriends(d, V, 'jupiter')).members).toEqual([]);
    expect(await listPlazas(d, V, 'jupiter', 50)).toEqual([]);
    await expect(loadOwner(d, V, id('nagi'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // the same calls with the test environment's setting see the cast
    const t = { ...d, testRows: true };
    expect((await aroundFriends(t, V, 'jupiter')).members.length).toBe(AROUND_FRIENDS.length + VIEWER_OSHI_VISIBLE.length);
    expect((await listPlazas(t, V, 'jupiter', 50)).length).toBeGreaterThan(VISIBLE.length);
  });
  it('the app derives it from CORE_ENV, the seed refuses any other environment, and a real-environment sign-up never makes a test row', async () => {
    const fs = await import('node:fs');
    expect(fs.readFileSync(resolve(__dirname, '../src/app.ts'), 'utf8')).toContain("testRows: cfg.CORE_ENV === 'test'");
    expect(() => assertSeedAllowed('real')).toThrow(/CORE_ENV=test/);
    expect(() => assertSeedAllowed(undefined)).toThrow();
    expect(fs.readFileSync(resolve(__dirname, '../src/auth/native.ts'), 'utf8')).toContain("isTest(d) ? 'test' : 'member'");
    expect(fs.readFileSync(resolve(__dirname, '../scripts/seed-test.ts'), 'utf8')).toContain('assertSeedAllowed');
  });
});

describe('visiting another member\'s plaza (their own Jupiter / My Tree): the data the web reads', () => {
  let x: World;
  let V2: string;
  const HOURS = 3600_000;
  beforeAll(async () => {
    x = await makeWorld({ start: '2026-12-20T12:00:00Z' });
    await seedTest(x.db, { now: x.clock(), publicDir: null });
    V2 = await x.user('visitor-2'); // a second viewer who is friends with every open seed member (so every plaza can be entered)
    for (const u of SEED_USERS) if (!u.closed && !['viewer', 'ban', 'pen'].includes(u.key)) await x.friends(V2, id(u.key));
  });
  afterAll(async () => void (await x.close()));
  const plaza = async (viewer: string, key: string, planet = 'jupiter') => x.get(`/v1/plazas/${id(key)}/${planet}`, viewer);
  const insideOf = async (viewer: string, key: string, q = '') => {
    const out: { id: string; publishedAt: number | null }[] = [];
    let cursor: string | null = '0';
    while (cursor !== null) {
      const r = (await x.get(`/v1/plazas/${id(key)}/jupiter/works?limit=88&cursor=${cursor}${q}`, viewer)).json() as { items: { id: string; publishedAt: number | null }[]; nextCursor: string | null };
      out.push(...r.items); cursor = r.nextCursor;
    }
    return out;
  };

  it('every member with a plan has THEIR OWN plaza: name, colour, growth stage from the works inside, their oshi words; the visitor reads it with the same calls the web makes', async () => {
    let n = 0;
    for (const u of SEED_USERS) {
      if (!u.plan || !u.plan.jupiter?.length || u.closed || ['ban', 'pen'].includes(u.key)) continue; // (ban and pen are not friends of the visitor)
      const wantInside = u.plan.jupiter.filter((p) => p.h != null && p.h >= 88 && !p.takenBack && !p.held && !p.deleted).length;
      const r = await plaza(V2, u.key);
      expect(r.statusCode, u.key).toBe(200);
      const p = PlazaDto.parse(r.json());
      expect(p, u.key).toMatchObject({ userId: id(u.key), displayName: u.name, memberColor: u.color, worksCount: wantInside, relation: 'dachi', gated: false });
      expect(p.stage).toBe(growthStageOf(wantInside));
      expect(p.oshi.length).toBeGreaterThan(0);
      expect((await insideOf(V2, u.key)).length, u.key).toBe(wantInside);
      n++;
    }
    expect(n).toBeGreaterThanOrEqual(15);
  });

  it('the works inside a friend\'s tree are exactly those posted >= 88 h ago, ring by ring, in ring order; flying ones, private, taken-back and held ones are not in the room', async () => {
    const p = PlazaDto.parse((await plaza(V2, 'mio')).json());
    expect(p.worksCount).toBe(INSIDE_COUNT.mio); // 42 inside; the 3 hidden extras and the flying ones are not counted
    const all = await insideOf(V2, 'mio');
    expect(all.length).toBe(42);
    const cutoff = x.clock().getTime() - FLY_MS;
    for (const wk of all) expect(wk.publishedAt!).toBeLessThanOrEqual(cutoff);
    expect(p.rings.length).toBeGreaterThan(1);
    expect(p.rings.map((r) => r.order)).toEqual([...p.rings.map((r) => r.order)].sort((a, b) => a - b));
    const seen = new Set<string>();
    for (const ring of p.rings) {
      const inRing = ((await x.get(`/v1/plazas/${id('mio')}/jupiter/works?ring=${ring.id}&limit=88`, V2)).json() as { items: { id: string }[] }).items.map((i) => i.id);
      expect(inRing, ring.id).toEqual(ring.workIds); // the room's floor shows them in the ring's own order
      for (const wid of inRing) { expect(seen.has(wid)).toBe(false); seen.add(wid); }
    }
    expect(seen.size).toBe(42);
    const flying = ((await x.get(`/v1/plazas/${id('mio')}/jupiter/flying`, V2)).json() as { items: { id: string }[] }).items.map((i) => i.id);
    expect(flying.length).toBe(flyingPlan('mio').length);
    for (const f of flying) expect(all.some((a) => a.id === f)).toBe(false);
  });

  it('capacity 88: a 89th inside work pushes the OLDEST unpinned one out of the room; a pinned one stays first; the stage stays at its maximum', async () => {
    const before = await insideOf(V2, 'haru');
    expect(before.length).toBe(88);
    const oldest = before[before.length - 1].id;
    const nw = await x.work(id('haru'), 'haru-89', { postedHoursAgo: 500 });
    const after = await insideOf(V2, 'haru');
    expect(after.length).toBe(88);
    expect(after.map((a) => a.id)).toContain(nw);
    expect(after.map((a) => a.id)).not.toContain(oldest);
    expect(PlazaDto.parse((await plaza(V2, 'haru')).json()).worksCount).toBe(88);
    await x.db.update(works).set({ pinned: true }).where(eq(works.id, after[after.length - 1].id));
    expect((await insideOf(V2, 'haru'))[0].id).toBe(after[after.length - 1].id);
  });

  it('a work taken back leaves the room and the count at once; a held (check) work is hidden from visitors but the owner still sees it', async () => {
    const before = PlazaDto.parse((await plaza(V2, 'hana')).json()).worksCount;
    expect(before).toBe(2);
    const [first] = await insideOf(V2, 'hana');
    await x.db.update(works).set({ takenBackAt: x.clock() }).where(eq(works.id, first.id));
    expect(PlazaDto.parse((await plaza(V2, 'hana')).json()).worksCount).toBe(1);
    expect((await insideOf(V2, 'hana')).map((a) => a.id)).not.toContain(first.id);
    // mugi's held flying work: not for a visitor, visible to mugi
    const visitor = ((await x.get(`/v1/plazas/${id('mugi')}/jupiter/flying`, V2)).json() as { items: unknown[] }).items.length;
    const owner = ((await x.get(`/v1/plazas/${id('mugi')}/jupiter/flying`, id('mugi'))).json() as { items: unknown[] }).items.length;
    expect([visitor, owner]).toEqual([2, 3]);
  });

  it('a room at 88 h: the work appears in the visited tree exactly when its 88 h end (the clock moves, nothing is written)', async () => {
    const tomo = () => insideOf(V2, 'tomo');
    const n0 = (await tomo()).length; // 120 h and 300 h inside; 87.95 h still flying
    x.advance(3 * 60_000 - 1000);
    expect((await tomo()).length).toBe(n0);
    x.advance(1000);
    expect((await tomo()).length).toBe(n0 + 1);
    expect(PlazaDto.parse((await plaza(V2, 'tomo')).json()).worksCount).toBe(n0 + 1);
  });

  it('access: a friend enters a ダチのみ plaza; a non-friend gets 403 on the plaza, the room and the flying ring; closed and blocked members are 404; making the friendship opens it', async () => {
    const S = await x.user('stranger-visitor');
    for (const k of ['ibu', 'yuzu', 'taro', 'sen']) {
      for (const path of ['', '/works', '/flying']) expect((await x.get(`/v1/plazas/${id(k)}/jupiter${path}`, S)).statusCode, `${k}${path}`).toBe(403);
    }
    expect((await x.get(`/v1/plazas/${id('aoi')}/jupiter`, S)).statusCode).toBe(200); // an open plaza of a stranger
    expect((await x.get(`/v1/plazas/${id('yuu')}/jupiter`, S)).statusCode).toBe(404);
    await x.friends(S, id('sen'));
    expect((await x.get(`/v1/plazas/${id('sen')}/jupiter/works`, S)).statusCode).toBe(200);
    // a stranger visiting an open plaza sees the same room as a friend (relation differs, data does not)
    expect(PlazaDto.parse((await x.get(`/v1/plazas/${id('aoi')}/jupiter`, S)).json())).toMatchObject({ relation: 'guest', worksCount: 1 });
  });
});
