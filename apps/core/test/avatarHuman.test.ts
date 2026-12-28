import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { AVATAR_KINDS, ChatMember, HUMAN_BEARD_IDS, HUMAN_CONTOUR_IDS, HUMAN_COVER_IDS, HUMAN_EARS_IDS, HUMAN_HAIR_IDS, HUMAN_MARK_IDS, ProfileDto, PublicProfileDto, RingDto, TIER_RULES } from '@obolo/core-types';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chatKit, json } from './chatKit';
import { users } from '../src/db/schema';
import { purgeUser } from '../src/account/delete';
import { FakeMediaBackend } from '../src/media/backend';
import { makeWorld, testConfig, type World } from './setup';

// Human maker (design/spec/moon-core/PROFILE-FLOW.md "Human maker"): avatar kind 'human' + humanSpec (users.avatar_human, migration 0022), the colour = memberColor, the look = avatarLook, the ears inside the spec.
let w: World;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ PROFILE_WRITE_ENABLED: 'true' }), start: '2026-12-20T12:00:00Z' }); });
afterAll(async () => void (await w.close()));

const BORN = { elementary: { year: 2018, month: 5 }, junior_high: { year: 2012, month: 5 }, high_school: { year: 2009, month: 5 }, adult: { year: 2000, month: 5 } } as const;
const SPEC = { v: 1, skin: 6, contour: 'mochi', hair: { id: 'hair-bob', c: 3 }, facial: { id: 'beard-full', c: 'same' }, cover: null, marks: ['mark-freckles'], ears: 'deer' };
const body = (o: Record<string, unknown> = {}) => ({ displayName: 'もも', birth: BORN.adult, memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'human' }, avatarLook: 'normal', humanSpec: SPEC, ...o });
const put = (as: string, b: unknown) => w.send('PUT', '/v1/me/profile', as, b);

describe('human avatar: round trip', () => {
  it('stores the spec and reads it back (own, public); ears are the spec ears; kind human has no id', async () => {
    const u = await w.user('hu-rt'); const viewer = await w.user('hu-rt-v');
    const r = await put(u, body());
    expect(r.statusCode, r.body).toBe(200);
    const j = ProfileDto.parse(r.json());
    expect(j).toMatchObject({ complete: true, avatar: { kind: 'human', id: null }, memberColor: 'sakura', avatarLook: 'normal', earsId: 'deer', glassesId: null, humanSpec: SPEC });
    const p = PublicProfileDto.parse((await w.get(`/v1/users/${u}/profile`, viewer)).json());
    expect(p).toMatchObject({ avatar: { kind: 'human', id: null }, humanSpec: SPEC, avatarLook: 'normal' });
    const [row] = await w.db.select().from(users).where(eq(users.id, u));
    expect(row).toMatchObject({ avatarKind: 'human', avatarId: null, earsId: 'deer', avatarLook: 'normal' }); expect(row.avatarHuman).toEqual(SPEC);
  });
  it('every part id, every colour range edge, every ear animal and contour is accepted and read back', async () => {
    const u = await w.user('hu-all'); let n = 0;
    const save = async (humanSpec: Record<string, unknown>, extra: Record<string, unknown> = {}) => { const r = await put(u, body({ humanSpec, ...extra })); expect(r.statusCode, `${JSON.stringify(humanSpec)} ${r.body}`).toBe(200); expect(ProfileDto.parse(r.json()).humanSpec).toEqual(humanSpec); n++; };
    for (const h of HUMAN_HAIR_IDS) for (const c of [0, 13]) await save({ ...SPEC, hair: { id: h, c }, facial: null });
    for (const b of HUMAN_BEARD_IDS) for (const c of ['same', 0, 13]) await save({ ...SPEC, facial: { id: b, c } });
    for (const cv of HUMAN_COVER_IDS) for (const c of ['robe', 0, 11]) await save({ ...SPEC, cover: { id: cv, c } });
    for (const m of HUMAN_MARK_IDS) await save({ ...SPEC, marks: [m] });
    await save({ ...SPEC, marks: ['mark-agelines', 'mark-freckles', 'mark-vitiligo'] });
    for (const e of HUMAN_EARS_IDS) for (const ct of HUMAN_CONTOUR_IDS) await save({ ...SPEC, ears: e, contour: ct });
    for (const skin of [0, 11]) for (const look of ['soft', 'normal', 'bold']) await save({ ...SPEC, skin }, { avatarLook: look });
    await save({ ...SPEC, hair: null, facial: null, cover: null, marks: [] }, { avatarLook: undefined });
    expect(n).toBeGreaterThan(100);
    expect('avatarLook' in (await w.get('/v1/me/profile', u)).json()).toBe(false); // none stored = ふつう
  }, 120_000);
  it('marks are stored in catalog order whatever order they came in', async () => {
    const u = await w.user('hu-order');
    const r = await put(u, body({ humanSpec: { ...SPEC, marks: ['mark-vitiligo', 'mark-agelines'] } }));
    expect(r.json().humanSpec.marks).toEqual(['mark-agelines', 'mark-vitiligo']);
  });
  it('a repeat is not a write (jsonb key order does not matter); a changed spec is', async () => {
    const u = await w.user('hu-idem');
    const r1 = (await put(u, body())).json(); const [a] = await w.db.select().from(users).where(eq(users.id, u)); w.advance(5000);
    expect((await put(u, body({ humanSpec: { ears: 'deer', marks: ['mark-freckles'], cover: null, facial: { c: 'same', id: 'beard-full' }, hair: { c: 3, id: 'hair-bob' }, contour: 'mochi', skin: 6, v: 1 } }))).json()).toEqual(r1);
    const [b] = await w.db.select().from(users).where(eq(users.id, u)); expect(b.updatedAt).toEqual(a.updatedAt);
    expect((await put(u, body({ humanSpec: { ...SPEC, skin: 7 } }))).json().humanSpec.skin).toBe(7);
  });
});

describe('human avatar: refusals', () => {
  const bad = async (name: string, b: Record<string, unknown>, field: string, reason?: string) => {
    const u = await w.user(`hu-bad-${name}`); const r = await put(u, b);
    expect(r.statusCode, `${name} ${r.body}`).toBe(400); expect(r.json().details ?? r.json()).toMatchObject({ field, ...(reason ? { reason } : {}) });
  };
  it('the spec is strict: unknown ids / fields, out-of-range colours, version, marks, ears', async () => {
    const spec = (o: Record<string, unknown>) => ({ ...SPEC, ...o });
    await bad('noSpec', body({ humanSpec: undefined }), 'humanSpec', 'required');
    for (const [n, hs] of Object.entries({ v2: spec({ v: 2 }), extra: spec({ x: 1 }), skin: spec({ skin: 12 }), contour: spec({ contour: 'square' }), hair: spec({ hair: { id: 'hair-nope', c: 1 } }), hairC: spec({ hair: { id: 'hair-bob', c: 14 } }), facialC: spec({ facial: { id: 'beard-full', c: 'robe' } }), coverC: spec({ cover: { id: 'hijab', c: 12 } }), coverS: spec({ cover: { id: 'hijab', c: 'same' } }), marksDup: spec({ marks: ['mark-moles', 'mark-moles'] }), marks4: spec({ marks: ['mark-agelines', 'mark-birthmark', 'mark-freckles', 'mark-moles'] }), bear: spec({ ears: 'bear' }), noEars: { ...SPEC, ears: undefined } }))
      await bad(n, body({ humanSpec: hs }), 'humanSpec');
  });
  it('a spec without the kind, a separate earsId / glasses / consent with a human, and a spec with another kind are refused', async () => {
    await bad('specAnimal', body({ avatar: { kind: 'animal', id: 'dog' } }), 'humanSpec', 'not_allowed');
    await bad('specMask', body({ avatar: { kind: 'mask', id: 'kitsune' }, avatarLook: undefined }), 'humanSpec', 'not_allowed');
    await bad('ears', body({ earsId: 'dog' }), 'earsId', 'not_allowed');
    await bad('glasses', body({ glassesId: 'round' }), 'glassesId', 'not_allowed');
    await bad('consent', body({ faceConsent: { version: '1' } }), 'faceConsent', 'consent_not_allowed');
    await bad('id', body({ avatar: { kind: 'human', id: 'x' } }), 'avatar');
  });
  it('the database refuses a spec on a non-human row, a human row without a spec, and a look on a mask (CHECKs)', async () => {
    const u = await w.user('hu-chk');
    await put(u, body());
    await expect(w.db.update(users).set({ avatarHuman: null }).where(eq(users.id, u))).rejects.toThrow();
    await expect(w.db.update(users).set({ avatarKind: 'animal', avatarId: 'dog' }).where(eq(users.id, u))).rejects.toThrow();
    await w.db.update(users).set({ avatarKind: 'animal', avatarId: 'dog', avatarHuman: null, earsId: null }).where(eq(users.id, u)); // look 'normal' is fine on an animal
    await expect(w.db.update(users).set({ avatarKind: 'mask', avatarId: 'oni' }).where(eq(users.id, u))).rejects.toThrow(); // the look is still there
  });
});

describe('human avatar: tiers and switching', () => {
  it('every tier may pick a human (no photo needed; the face flags are off in this world); junior high too', async () => {
    for (const tier of ['elementary', 'junior_high', 'high_school', 'adult'] as const) {
      expect(TIER_RULES[tier].avatarKinds).toContain('human');
      const u = await w.user(`hu-tier-${tier}`); const r = await put(u, body({ birth: BORN[tier] }));
      expect(r.statusCode, `${tier} ${r.body}`).toBe(200); expect(r.json().permissions.avatarKinds).toContain('human');
    }
    expect(AVATAR_KINDS).toContain('human');
  });
  it('switching human -> animal -> human clears and refills the spec; the look follows', async () => {
    const u = await w.user('hu-switch'); await put(u, body());
    const a = await put(u, body({ avatar: { kind: 'animal', id: 'cat' }, humanSpec: undefined, avatarLook: 'bold' }));
    expect(a.statusCode, a.body).toBe(200); expect('humanSpec' in a.json()).toBe(false); expect(a.json()).toMatchObject({ avatar: { kind: 'animal', id: 'cat' }, avatarLook: 'bold', earsId: null });
    let [row] = await w.db.select().from(users).where(eq(users.id, u)); expect(row.avatarHuman).toBeNull();
    const h = await put(u, body({ avatarLook: 'soft' })); expect(h.json()).toMatchObject({ avatar: { kind: 'human' }, avatarLook: 'soft', humanSpec: SPEC });
    const m = await put(u, body({ avatar: { kind: 'mask', id: 'kitsune' }, humanSpec: undefined, avatarLook: undefined })); expect(m.statusCode, m.body).toBe(200);
    [row] = await w.db.select().from(users).where(eq(users.id, u)); expect(row).toMatchObject({ avatarHuman: null, earsId: null, avatarLook: null });
  });
});

describe('human avatar: friends, chat, options, purge, an older web', () => {
  it('the ring, chat members and thread lists carry kind + spec + look + ears; other kinds carry no spec', async () => {
    const me = await w.user('hu-me'), a = await w.user('hu-a'), b = await w.user('hu-b');
    await w.friends(me, a); await w.friends(me, b);
    expect((await put(a, body({ memberColor: 'ruri', avatarLook: 'bold' }))).statusCode).toBe(200);
    expect((await put(b, body({ memberColor: 'mint', avatar: { kind: 'animal', id: 'deer' }, humanSpec: undefined }))).statusCode).toBe(200);
    const ring = RingDto.parse(json(await w.get('/v1/me/moon/friends', me)));
    expect(ring.items.find((x) => x.userId === a)).toMatchObject({ memberColor: 'ruri', avatar: { kind: 'human', id: null }, avatarLook: 'bold', humanSpec: SPEC, earsId: 'deer' });
    expect('humanSpec' in ring.items.find((x) => x.userId === b)!).toBe(false);
    const t = await chatKit(w).dm(me, a);
    const m = ChatMember.parse(json(await w.get(`/v1/threads/${t}`, me)).members.find((x: { userId: string }) => x.userId === a));
    expect(m).toMatchObject({ avatar: { kind: 'human' }, humanSpec: SPEC, avatarLook: 'bold' });
    expect(json(await w.get('/v1/me/threads', me)).items.find((x: { id: string }) => x.id === t).members[0]).toMatchObject({ humanSpec: SPEC });
  });
  it('the contour is optional (absent = the one mochi head, stored filled in) and the retired round-3 ids stay valid for old saved specs', async () => {
    const u = await w.user('hu-contour'); const { contour: _c, ...noContour } = SPEC; void _c;
    const r = await put(u, body({ humanSpec: noContour })); expect(r.statusCode, r.body).toBe(200); expect(ProfileDto.parse(r.json()).humanSpec).toEqual({ ...noContour, contour: 'mochi' });
    for (const old of ['round', 'wide', 'slim']) { const o = await put(u, body({ humanSpec: { ...SPEC, contour: old } })); expect(o.statusCode, o.body).toBe(200); expect(ProfileDto.parse(o.json()).humanSpec?.contour).toBe(old); }
    expect((await put(u, body({ humanSpec: { ...SPEC, contour: 'square' } }))).statusCode).toBe(400);
  });
  it('GET /v1/profile/options serves the parts (the web hides the human choice without them)', async () => {
    const u = await w.user('hu-opt'); const o = (await w.get('/v1/profile/options', u)).json();
    expect(o.humanParts).toMatchObject({ v: 1, contours: ['round', 'wide', 'slim', 'mochi'], skins: 12, hairColours: 14, clothColours: 12, marksMax: 3, ears: [...HUMAN_EARS_IDS] });
    expect(o.humanParts.hair).toHaveLength(20); expect(o.humanParts.beard).toHaveLength(8); expect(o.humanParts.cover).toHaveLength(8); expect(o.humanParts.marks).toHaveLength(5);
    expect(o.ageTiers.every((t: { avatarKinds: string[] }) => t.avatarKinds.includes('human'))).toBe(true);
  });
  it('the web ids equal the core ids (parts, ears, contours), so nothing the web draws can be refused and nothing refused can be drawn', () => {
    const cat = JSON.parse(readFileSync(path.resolve(__dirname, '../../web/public/profile-human/catalog.json'), 'utf8'));
    expect(cat.lists.hair).toEqual([...HUMAN_HAIR_IDS]); expect(cat.lists.beard).toEqual([...HUMAN_BEARD_IDS]); expect(cat.lists.cover).toEqual([...HUMAN_COVER_IDS]); expect(cat.lists.mark).toEqual([...HUMAN_MARK_IDS]);
    expect(Object.keys(cat.contours)).toEqual(['mochi']); for (const c of Object.keys(cat.contours)) expect(HUMAN_CONTOUR_IDS as readonly string[]).toContain(c);   // one shipped head (round 5); the retired ids stay valid for old saved specs expect(Object.keys(cat.ears.meta).sort()).toEqual([...HUMAN_EARS_IDS].sort());
    const web = readFileSync(path.resolve(__dirname, '../../web/lib/profile/human/spec.ts'), 'utf8');
    for (const id of [...HUMAN_HAIR_IDS, ...HUMAN_BEARD_IDS, ...HUMAN_COVER_IDS, ...HUMAN_MARK_IDS]) expect(web).toContain(`'${id}'`);
  });
  it('account purge and a deleted figure leave no human spec behind', async () => {
    const u = await w.user('hu-purge'); await put(u, body()); await w.db.update(users).set({ status: 'deleted' }).where(eq(users.id, u));
    expect(await purgeUser({ db: w.db, backend: new FakeMediaBackend(), clock: w.clock }, u)).toBe(true);
    const [row] = await w.db.select().from(users).where(eq(users.id, u)); expect(row).toMatchObject({ avatarKind: null, avatarHuman: null, avatarLook: null, earsId: null });
  });
  it('an older web (no humanSpec in the body, still the animal flow) saves exactly as before; the answer for a non-human has no new field', async () => {
    const u = await w.user('hu-old'); const r = await put(u, { displayName: 'もも', birth: BORN.adult, memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'soft' });
    expect(r.statusCode, r.body).toBe(200); expect('humanSpec' in r.json()).toBe(false); expect(r.json().avatar).toEqual({ kind: 'animal', id: 'dog' });
    // and an older web that sends the human kind WITHOUT a spec is told why (it would have asked /options first)
    const bad = await put(u, { displayName: 'もも', birth: BORN.adult, memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'human' } }); expect(bad.statusCode).toBe(400);
  });
});
