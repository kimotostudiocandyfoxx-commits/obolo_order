import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { AVATAR_LOOK_IDS, AVATAR_ROBE_PATTERNS, ChatMember, MEMBER_COLOR_IDS, ProfileDto, PublicProfileDto, RingDto, avatarSpecKey, avatarSpecOf } from '@obolo/core-types';
import { createCoreAdapter } from '../../web/lib/profile/coreAdapter';
import { createCoreStartApi } from '../../web/lib/temple/fp/coreApi';
import { memberLookOf } from '../../web/lib/core/memberLook';
import { ROBE_IDS } from '../../web/lib/profile/robePattern';
import { PROFILE_ANIMAL_IDS } from '../../web/lib/profile/defaultProfile';
import { chatKit, json } from './chatKit';
import { users } from '../src/db/schema';
import { makeWorld, testConfig, type World } from './setup';

/**
 * The temple start as the REAL entry (design/spec/moon-core/TEMPLE-START.md section 19, CONSISTENCY-PLAN G16) against the PGlite core: a new member makes the two PUTs through the web's own start adapter
 * (reception: name + birth with the default avatar; avatar: animal x colour x look x robe, no birth), GET returns them, and `memberLookOf` turns the profile into the avatar spec every screen draws.
 * Migration 0022 (avatar_robe) is what stores the robe.
 */
let w: World;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ PROFILE_WRITE_ENABLED: 'true' }), start: '2026-12-29T12:00:00Z' }); });
afterAll(async () => void (await w.close()));

const fetchFor = (userId: string) => (async (url: string, init: RequestInit) => {
  const r = await w.app.inject({ method: init.method as 'GET' | 'PUT', url: url.replace('http://core.test', ''), headers: { 'x-dev-user': userId, ...(init.headers as Record<string, string>) }, payload: init.body as string | undefined });
  return new Response(r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
}) as unknown as typeof fetch;
const adapterFor = (userId: string) => createCoreAdapter({ baseUrl: 'http://core.test', token: () => userId, fetchImpl: fetchFor(userId) });
const NOW = () => new Date('2026-12-29T12:00:00Z');
const put = (as: string, b: unknown) => w.send('PUT', '/v1/me/profile', as, b);
const body = (o: Record<string, unknown> = {}) => ({ displayName: 'もも', birth: { year: 2000, month: 5 }, memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'normal', ...o });

describe('avatarRobe on the core (migration 0022)', () => {
  it('stores each of the five patterns for an animal, reads them back (own, public, friends ring, chat member), classic / omitted = nothing stored', async () => {
    const me = await w.user('robe-me'), a = await w.user('robe-a'), viewer = await w.user('robe-v');
    await w.friends(me, a); await w.friends(viewer, a);
    for (const robe of AVATAR_ROBE_PATTERNS) {
      const r = await put(a, body({ avatarRobe: robe, memberColor: 'ruri', avatar: { kind: 'animal', id: 'wolf' } }));
      expect(r.statusCode, r.body).toBe(200);
      const j = ProfileDto.parse(r.json());
      expect(j.avatarRobe).toBe(robe);
      expect(ProfileDto.parse((await w.get('/v1/me/profile', a)).json()).avatarRobe).toBe(robe);
      expect(PublicProfileDto.parse((await w.get(`/v1/users/${a}/profile`, viewer)).json()).avatarRobe).toBe(robe);
    }
    const ring = RingDto.parse(json(await w.get('/v1/me/moon/friends', me)));
    expect(ring.items.find((x) => x.userId === a)).toMatchObject({ avatarRobe: 'midnight', avatarLook: 'normal' });
    const t = await chatKit(w).dm(me, a);
    const m = ChatMember.parse(json(await w.get(`/v1/threads/${t}`, me)).members.find((x: { userId: string }) => x.userId === a));
    expect(m.avatarRobe).toBe('midnight');
    // omitted = classic = nothing stored; a repeat is not a write
    const r1 = await put(a, body({ avatarRobe: 'ombre' }));
    const [x] = await w.db.select().from(users).where(eq(users.id, a));
    w.advance(5000);
    expect((await put(a, body({ avatarRobe: 'ombre' }))).json()).toEqual(r1.json());
    const [y] = await w.db.select().from(users).where(eq(users.id, a));
    expect(y.updatedAt).toEqual(x.updatedAt);
    const none = (await put(a, body())).json();
    expect('avatarRobe' in none).toBe(false);
    expect((await w.db.select().from(users).where(eq(users.id, a)))[0].avatarRobe).toBeNull();
  });

  it('refuses an unknown pattern and a robe on anything but an animal; the CHECK refuses the same in the database', async () => {
    const u = await w.user('robe-bad');
    const bad = await put(u, body({ avatarRobe: 'rainbow' }));
    expect(bad.statusCode).toBe(400);
    expect(bad.json().details ?? bad.json()).toMatchObject({ field: 'avatarRobe' });
    const mask = await put(u, body({ avatar: { kind: 'mask', id: 'kitsune' }, avatarLook: undefined, avatarRobe: 'deep' }));
    expect(mask.statusCode).toBe(400);
    expect(mask.json().details ?? mask.json()).toMatchObject({ field: 'avatarRobe', reason: 'not_allowed' });
    expect((await put(u, body({ avatarRobe: 'deep' }))).statusCode).toBe(200);
    const m = await put(u, body({ avatar: { kind: 'mask', id: 'kitsune' }, avatarLook: undefined }));
    expect(m.statusCode, m.body).toBe(200);
    expect('avatarRobe' in m.json()).toBe(false); // a mask save clears the robe
    await expect(w.db.update(users).set({ avatarRobe: 'deep' }).where(eq(users.id, u))).rejects.toThrow();
    await put(u, body({ avatarRobe: 'deep' }));
    await expect(w.db.update(users).set({ avatarRobe: 'rainbow' }).where(eq(users.id, u))).rejects.toThrow();
  });

  it('GET /v1/profile/options lists the patterns (the web uses it to know this core stores them); the web list is the same list', async () => {
    const u = await w.user('robe-opt');
    expect((await w.get('/v1/profile/options', u)).json().avatarRobes).toEqual(['classic', 'whitish', 'ombre', 'deep', 'midnight']);
    expect([...ROBE_IDS]).toEqual([...AVATAR_ROBE_PATTERNS]);
  });

  it('account deletion clears the robe with the rest of the look', async () => {
    // the delete path nulls avatar_look; the robe column must go with it (same UPDATE): read the source, it is one statement
    const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/account/delete.ts', import.meta.url), 'utf8'));
    expect(src).toMatch(/avatar_look = NULL, avatar_robe = NULL/);
    expect(src).toMatch(/avatarLook: null, avatarRobe: null/);
  });
});

describe('the real entry: new member -> reception PUT -> avatar PUT -> GET -> memberLookOf', () => {
  it('a new member: incomplete, the reception makes the profile (default cat), the avatar save changes only the avatar fields and keeps the locked birth', async () => {
    const u = await w.user('entry-new');
    const ad = adapterFor(u);
    const g0 = await ad.get();
    expect(g0.ok && g0.value.complete).toBe(false);
    const api = createCoreStartApi({ adapter: ad, now: NOW });
    expect(await api.saveReception('  ももこ ', 2000, 5)).toEqual({ ok: true });
    const g1 = await ad.get();
    expect(g1.ok && g1.value).toMatchObject({ complete: true, displayName: 'ももこ', birthSet: true, ageTier: 'adult', memberColor: 'sakura', avatar: { kind: 'animal', id: 'cat' }, avatarLook: 'normal' });
    const [row] = await w.db.select().from(users).where(eq(users.id, u));
    expect([row.birthYear, row.birthMonth]).toEqual([2000, 5]);
    expect(await api.saveAvatar({ animal: 'deer', colour: 'mint', look: 'bold', robe: 'ombre' })).toEqual({ ok: true });
    const g2 = await ad.get();
    expect(g2.ok && g2.value).toMatchObject({ displayName: 'ももこ', memberColor: 'mint', avatar: { kind: 'animal', id: 'deer' }, avatarLook: 'bold', avatarRobe: 'ombre' });
    const [row2] = await w.db.select().from(users).where(eq(users.id, u));
    expect([row2.birthYear, row2.birthMonth]).toEqual([2000, 5]); // untouched
  });

  it('a different birth typed at the reception again is refused by the core (birth_locked) and mapped to BIRTH; the same one is idempotent', async () => {
    const u = await w.user('entry-lock');
    const ad = adapterFor(u);
    expect(await createCoreStartApi({ adapter: ad, now: NOW }).saveReception('ゆめ', 1995, 5)).toEqual({ ok: true });
    // a second page load (a fresh adapter object, nothing remembered): the same values pass, other ones are refused
    expect(await createCoreStartApi({ adapter: ad, now: NOW }).saveReception('ゆめ', 1995, 5)).toEqual({ ok: true });
    expect(await createCoreStartApi({ adapter: ad, now: NOW }).saveReception('ゆめ', 1996, 5)).toEqual({ ok: false, code: 'BIRTH' });
  });

  it('every age takes the same flow (the tier is computed by the core from the birth; the avatar is an animal for all)', async () => {
    for (const [tier, birth] of [['elementary', [2018, 5]], ['junior_high', [2012, 5]], ['high_school', [2009, 5]], ['adult', [1990, 5]]] as const) {
      const u = await w.user(`entry-${tier}`);
      const ad = adapterFor(u);
      const api = createCoreStartApi({ adapter: ad, now: NOW });
      expect(await api.saveReception('ゆめ', birth[0], birth[1])).toEqual({ ok: true });
      expect(await api.saveAvatar({ animal: 'rabbit', colour: 'fuji', look: 'soft', robe: 'deep' })).toEqual({ ok: true });
      const g = await ad.get();
      expect(g.ok && g.value).toMatchObject({ ageTier: tier, avatar: { kind: 'animal', id: 'rabbit' }, avatarRobe: 'deep' });
    }
  });

  it('animal x colour x look x robe: every animal, colour and look, every robe on every animal; GET returns it and memberLookOf makes the spec', async () => {
    const u = await w.user('entry-all');
    const friend = await w.user('entry-all-f');
    await w.friends(u, friend);
    const ad = adapterFor(u);
    const api = createCoreStartApi({ adapter: ad, now: NOW });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: true });
    let n = 0;
    const check = async (animal: (typeof PROFILE_ANIMAL_IDS)[number], colour: (typeof MEMBER_COLOR_IDS)[number], look: (typeof AVATAR_LOOK_IDS)[number], robe: (typeof ROBE_IDS)[number]) => {
      const r = await api.saveAvatar({ animal, colour, look, ...(robe === 'classic' ? {} : { robe }) });
      expect(r, `${animal} ${colour} ${look} ${robe}`).toEqual({ ok: true });
      const g = await ad.get();
      if (!g.ok) throw new Error('GET failed');
      const spec = memberLookOf(u, g.value, true).spec;
      const want = avatarSpecOf({ animal, colour, look, robe: robe === 'classic' ? null : robe });
      expect(spec).toEqual(want);
      expect(memberLookOf(u, g.value, true).tier).toBe('animal3d');
      expect(avatarSpecKey(spec!)).toBe(avatarSpecKey(want!));
      n++;
    };
    // all 8 x 8 x 3 combinations, the robe cycling through the five so every robe meets every animal and colour; then all 5 robes on every animal in the three looks
    let i = 0;
    for (const a of PROFILE_ANIMAL_IDS) for (const c of MEMBER_COLOR_IDS) for (const l of AVATAR_LOOK_IDS) await check(a, c, l, ROBE_IDS[i++ % ROBE_IDS.length]);
    for (const a of PROFILE_ANIMAL_IDS) for (const l of AVATAR_LOOK_IDS) for (const rb of ROBE_IDS) await check(a, 'sky', l, rb);
    expect(n).toBe(192 + 8 * 3 * 5);
    // the friend sees the last one in the ring, and the ring member gives the same spec
    const ring = RingDto.parse(json(await w.get('/v1/me/moon/friends', friend)));
    const mine = ring.items.find((x) => x.userId === u)!;
    expect(mine).toMatchObject({ avatarRobe: 'midnight', avatarLook: 'bold', memberColor: 'sky', avatar: { kind: 'animal', id: 'koala' } });
    expect(memberLookOf(u, mine as never).spec).toEqual(avatarSpecOf({ animal: 'koala', colour: 'sky', look: 'bold', robe: 'midnight' }));
  }, 300_000);

  it('an older core (does not list avatarRobes): the web keeps the robe on this device and never sends the field (a strict body would refuse it)', async () => {
    const sent: unknown[] = [];
    const inner = fetchFor(await w.user('entry-old'));
    const old = (async (url: string, init: RequestInit) => {
      if (String(url).endsWith('/v1/profile/options')) return new Response(JSON.stringify({ avatarLooks: ['soft', 'normal', 'bold'] }), { status: 200, headers: { 'content-type': 'application/json' } });
      if (init.method === 'PUT') sent.push(JSON.parse(init.body as string));
      return inner(url, init);
    }) as unknown as typeof fetch;
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    try {
      const ad = createCoreAdapter({ baseUrl: 'http://core.test', token: () => 'x', fetchImpl: old });
      const api = createCoreStartApi({ adapter: ad, now: NOW });
      expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: true });
      expect(await api.saveAvatar({ animal: 'cat', colour: 'sky', look: 'soft', robe: 'deep' })).toEqual({ ok: true });
      expect(sent.every((b) => !('avatarRobe' in (b as object)))).toBe(true);
      expect(store.get('obolo.profile.robe.v1')).toBe('deep');
      const g = await ad.get();
      expect(g.ok && g.value.avatarRobe).toBe('deep');
    } finally { delete (globalThis as { localStorage?: unknown }).localStorage; }
  });
});
