import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { AVATAR_LOOK_IDS, ChatMember, ProfileDto, PublicProfileDto, RingDto } from '@obolo/core-types';
import { chatKit, json } from './chatKit';
import { users } from '../src/db/schema';
import { makeWorld, testConfig, type World } from './setup';

// Phase D (design/spec/moon-core/PROFILE-FLOW.md): the default profile = animal (avatar.id) x colour (memberColor) x look (avatarLook). Stored in users.avatar_look (migration 0021).
let w: World;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ PROFILE_WRITE_ENABLED: 'true' }), start: '2026-12-20T12:00:00Z' }); });
afterAll(async () => void (await w.close()));

const ANIMALS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const;
const COLOURS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'] as const;
const BORN = { elementary: { year: 2018, month: 5 }, junior_high: { year: 2012, month: 5 }, high_school: { year: 2009, month: 5 }, adult: { year: 2000, month: 5 } } as const;
const body = (o: Record<string, unknown> = {}) => ({ displayName: 'もも', birth: BORN.adult, memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'normal', ...o });
const put = (as: string, b: unknown) => w.send('PUT', '/v1/me/profile', as, b);

describe('avatarLook: animal x colour x look round trip', () => {
  it('every one of the 8 animals x 8 colours x 3 looks is accepted and read back (own profile, public profile)', async () => {
    const u = await w.user('look-all');
    const viewer = await w.user('look-all-v');
    let n = 0;
    for (const a of ANIMALS) for (const c of COLOURS) for (const l of AVATAR_LOOK_IDS) {
      const r = await put(u, body({ avatar: { kind: 'animal', id: a }, memberColor: c, avatarLook: l }));
      expect(r.statusCode, r.body).toBe(200);
      const j = ProfileDto.parse(r.json());
      expect(j).toMatchObject({ avatar: { kind: 'animal', id: a }, memberColor: c, avatarLook: l, complete: true });
      n++;
      if (n % 24 === 0) { // the public view (a friend / visitor) carries the same three values
        const p = PublicProfileDto.parse((await w.get(`/v1/users/${u}/profile`, viewer)).json());
        expect(p).toMatchObject({ avatar: { kind: 'animal', id: a }, memberColor: c, avatarLook: l });
      }
    }
    expect(n).toBe(192);
    expect(ProfileDto.parse((await w.get('/v1/me/profile', u)).json()).avatarLook).toBe('bold');
  }, 120_000);

  it('a repeat is not a write; a changed look is; omitted look = ふつう (no field in the answer, old clients see nothing new)', async () => {
    const u = await w.user('look-idem');
    const r1 = (await put(u, body({ avatarLook: 'soft' }))).json();
    const [a] = await w.db.select().from(users).where(eq(users.id, u));
    w.advance(5000);
    expect((await put(u, body({ avatarLook: 'soft' }))).json()).toEqual(r1);
    const [b] = await w.db.select().from(users).where(eq(users.id, u));
    expect(b.updatedAt).toEqual(a.updatedAt);
    expect((await put(u, body({ avatarLook: 'bold' }))).json().avatarLook).toBe('bold');
    const { avatarLook: _l, ...noLook } = body();
    const r = (await put(u, noLook)).json();
    expect('avatarLook' in r).toBe(false); // not sent = nothing stored = ふつう
    const [c] = await w.db.select().from(users).where(eq(users.id, u));
    expect(c.avatarLook).toBeNull();
    // an explicit null is the same as omitted
    expect('avatarLook' in (await put(u, body({ avatarLook: null }))).json()).toBe(false);
  });

  it('refuses an unknown look and a look on anything but an animal; a face / mask save clears it', async () => {
    const u = await w.user('look-bad');
    const bad = await put(u, body({ avatarLook: 'fierce' }));
    expect(bad.statusCode).toBe(400);
    expect(bad.json().details ?? bad.json()).toMatchObject({ field: 'avatarLook' });
    const mask = await put(u, body({ avatar: { kind: 'mask', id: 'kitsune' }, avatarLook: 'soft' }));
    expect(mask.statusCode).toBe(400);
    expect(mask.json().details ?? mask.json()).toMatchObject({ field: 'avatarLook', reason: 'not_allowed' });
    expect((await put(u, body({ avatarLook: 'bold' }))).statusCode).toBe(200);
    const m = await put(u, body({ avatar: { kind: 'mask', id: 'kitsune' }, avatarLook: undefined }));
    expect(m.statusCode, m.body).toBe(200);
    expect('avatarLook' in m.json()).toBe(false);
    const [row] = await w.db.select().from(users).where(eq(users.id, u));
    expect(row.avatarLook).toBeNull();
  });

  it('the database itself refuses a look on a non-animal row (CHECK users_avatar_look_chk)', async () => {
    const u = await w.user('look-chk');
    await put(u, body({ avatar: { kind: 'mask', id: 'kitsune' }, avatarLook: undefined }));
    await expect(w.db.update(users).set({ avatarLook: 'soft' }).where(eq(users.id, u))).rejects.toThrow();
    await put(u, body({ avatarLook: 'soft' }));
    await expect(w.db.update(users).set({ avatarLook: 'fierce' }).where(eq(users.id, u))).rejects.toThrow();
  });

  it('works for the tiers that may pick an animal (elementary, high school, adult); junior high keeps masks only', async () => {
    for (const tier of ['elementary', 'high_school', 'adult'] as const) {
      const u = await w.user(`look-tier-${tier}`);
      const r = await put(u, body({ birth: BORN[tier], avatarLook: 'bold' }));
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json().avatarLook).toBe('bold');
    }
    const jh = await w.user('look-tier-jh');
    expect((await put(jh, body({ birth: BORN.junior_high }))).statusCode).toBe(403);
  });

  it('an old animal id (panda, fox, bear: members from before the default profile) keeps working and may carry a look', async () => {
    const u = await w.user('look-legacy');
    for (const id of ['panda', 'fox', 'bear', 'red-panda']) {
      const r = await put(u, body({ avatar: { kind: 'animal', id }, avatarLook: 'soft' }));
      expect(r.statusCode, `${id}: ${r.body}`).toBe(200);
      expect(r.json()).toMatchObject({ avatar: { kind: 'animal', id } });
    }
  });
});

describe('avatarLook: the friends ring, chat members, options', () => {
  it('a friend with an animal profile shows animal + colour + look in the ring and in the chat; a friend without one shows no look', async () => {
    const me = await w.user('lk-me');
    const a = await w.user('lk-a');
    const b = await w.user('lk-b');
    await w.friends(me, a);
    await w.friends(me, b);
    expect((await put(a, body({ memberColor: 'ruri', avatar: { kind: 'animal', id: 'wolf' }, avatarLook: 'bold' }))).statusCode).toBe(200);
    expect((await put(b, body({ memberColor: 'mint', avatar: { kind: 'animal', id: 'deer' }, avatarLook: undefined }))).statusCode).toBe(200);
    const ring = RingDto.parse(json(await w.get('/v1/me/moon/friends', me)));
    expect(ring.items.find((x) => x.userId === a)).toMatchObject({ memberColor: 'ruri', avatar: { kind: 'animal', id: 'wolf' }, avatarLook: 'bold' });
    expect(ring.items.find((x) => x.userId === b)!.avatarLook ?? null).toBeNull();
    const k = chatKit(w);
    const t = await k.dm(me, a);
    const th = json(await w.get(`/v1/threads/${t}`, me));
    const m = ChatMember.parse(th.members.find((x: { userId: string }) => x.userId === a));
    expect(m).toMatchObject({ avatar: { kind: 'animal', id: 'wolf' }, avatarLook: 'bold' });
    const lst = json(await w.get('/v1/me/threads', me));
    expect(lst.items.find((x: { id: string }) => x.id === t).members[0]).toMatchObject({ avatarLook: 'bold' });
  });

  it('GET /v1/profile/options lists the looks (the web uses it to know this core stores them)', async () => {
    const u = await w.user('look-opt');
    const o = (await w.get('/v1/profile/options', u)).json();
    expect(o.avatarLooks).toEqual(['soft', 'normal', 'bold']);
    expect(o.avatarCatalog.animal).toEqual(expect.arrayContaining([...ANIMALS]));
  });
});
