import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { OldApiBridge } from '../src/auth/bridge';
import { faceConsents, users } from '../src/db/schema';
import { makeWorld, testConfig, type World } from './setup';

const ON = { PROFILE_WRITE_ENABLED: 'true' };
let w: World; // profile writing on, face flags OFF (the real default for faces)
let wFace: World; // all three on: only to prove the tier / consent logic that guards faces
beforeAll(async () => {
  w = await makeWorld({ cfg: testConfig(ON), start: '2026-12-20T12:00:00Z' });
  wFace = await makeWorld({ cfg: testConfig({ ...ON, FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true' }), start: '2026-12-20T12:00:00Z' });
});
afterAll(async () => void (await Promise.all([w.close(), wFace.close()])));

// December 2026: born 2018-05 = 8 (elementary), 2012-05 = 14 (junior high), 2009-05 = 17 (high school), 2000-05 = 26 (adult)
const BORN = { elementary: { year: 2018, month: 5 }, junior_high: { year: 2012, month: 5 }, high_school: { year: 2009, month: 5 }, adult: { year: 2000, month: 5 } } as const;
const body = (o: Record<string, unknown> = {}) => ({ displayName: 'たろう', birth: BORN.adult, memberColor: 'mint', robeStyle: 'whitish', avatar: { kind: 'animal', id: 'fox' }, ...o });
const put = (x: World, as: string, b: unknown) => x.send('PUT', '/v1/me/profile', as, b);

describe('GET /v1/me/profile before any profile', () => {
  it('a member without a profile is incomplete, with the strictest permissions, and nothing about birth', async () => {
    const u = await w.user('fresh');
    const r = await w.get('/v1/me/profile', u);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({
      complete: false, writable: true, displayName: 'fresh', memberColor: null, robeStyle: null, avatar: null, birthSet: false, ageTier: null,
      guardianConsent: false, faceConsent: null, guardianPermissionChecked: false, planetAvatar: null, glassesId: null,
      permissions: { planets: false, avatarKinds: ['mask', 'animal'], facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, purchases: 'blocked' },
    });
  });
  it('needs login', async () => {
    expect((await w.get('/v1/me/profile')).statusCode).toBe(401);
    expect((await w.send('PUT', '/v1/me/profile', 'not-a-user', body())).statusCode).toBe(401);
  });
});

describe('PUT /v1/me/profile: happy path, idempotency, no birth leak', () => {
  it('creates the profile, and the same PUT again changes nothing', async () => {
    const u = await w.user('p-happy');
    const r1 = await put(w, u, body());
    expect(r1.statusCode).toBe(200);
    const j = r1.json();
    expect(j).toMatchObject({ complete: true, displayName: 'たろう', memberColor: 'mint', robeStyle: 'whitish', avatar: { kind: 'animal', id: 'fox' }, birthSet: true, ageTier: 'adult' });
    expect(j.permissions).toEqual({ planets: true, avatarKinds: ['mask', 'animal'], facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, purchases: 'allowed' });
    expect(j.planetAvatar).toEqual({ kind: 'animal', id: 'fox' });
    expect(JSON.stringify(j)).not.toMatch(/2000|birthYear|birthMonth|"year"|"month"/);
    const [a] = await w.db.select().from(users).where(eq(users.id, u));
    w.advance(5000);
    const r2 = await put(w, u, body());
    expect(r2.statusCode).toBe(200);
    expect(r2.json()).toEqual(j);
    const [b] = await w.db.select().from(users).where(eq(users.id, u));
    expect(b.updatedAt).toEqual(a.updatedAt); // a repeat is not a write
    expect(b.birthYear).toBe(2000);
    expect(b.birthMonth).toBe(5);
  });
  it('later changes may leave birth out; colour / robe / avatar / name change', async () => {
    const u = await w.user('p-later');
    await put(w, u, body());
    const { birth: _b, ...rest } = body({ memberColor: 'ruri', robeStyle: 'full', displayName: 'はなこ', avatar: { kind: 'mask', id: 'kitsune' } });
    const r = await put(w, u, rest);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ memberColor: 'ruri', robeStyle: 'full', displayName: 'はなこ', avatar: { kind: 'mask', id: 'kitsune' } });
  });
  it('the first PUT needs birth', async () => {
    const u = await w.user('p-nobirth');
    const { birth: _b, ...rest } = body();
    const r = await put(w, u, rest);
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'BAD_REQUEST', details: { field: 'birth', reason: 'birth_required' } });
  });
  it('a parallel pair of identical PUTs both succeed', async () => {
    const u = await w.user('p-par');
    const [a, b] = await Promise.all([put(w, u, body()), put(w, u, body())]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
  });
});

describe('validation', () => {
  const cases: [string, Record<string, unknown>, number, string, string][] = [
    ['empty name', { displayName: '   ' }, 400, 'displayName', 'name_empty'],
    ['long name', { displayName: 'あ'.repeat(13) }, 400, 'displayName', 'name_too_long'],
    ['reserved name', { displayName: 'Bluena' }, 400, 'displayName', 'name_reserved'],
    ['contact name', { displayName: 'a@b.jp' }, 400, 'displayName', 'name_looks_like_contact'],
    ['markup name', { displayName: '<b>x' }, 400, 'displayName', 'name_bad_chars'],
    ['name not a string', { displayName: 5 }, 400, 'displayName', 'invalid'],
    ['bad colour', { memberColor: 'red' }, 400, 'memberColor', 'invalid'],
    ['no colour', { memberColor: null }, 400, 'memberColor', 'invalid'],
    ['bad robe', { robeStyle: 'gold' }, 400, 'robeStyle', 'invalid'],
    ['unknown mask id', { avatar: { kind: 'mask', id: 'nope' } }, 400, 'avatar', 'invalid'],
    ['animal id in a mask', { avatar: { kind: 'mask', id: 'fox' } }, 400, 'avatar', 'invalid'],
    ['bad avatar kind', { avatar: { kind: 'robot', id: 'x' } }, 400, 'avatar', 'invalid'],
    ['unknown field', { age: 12 }, 400, 'body', 'unknown_field'],
    ['future birth', { birth: { year: 2027, month: 1 } }, 400, 'birth', 'birth_future'],
    ['too young (7)', { birth: { year: 2019, month: 1 } }, 400, 'birth', 'birth_too_young'],
    ['month 13', { birth: { year: 2000, month: 13 } }, 400, 'birth', 'invalid'],
    ['faceConsent without face', { faceConsent: { version: '1' } }, 400, 'faceConsent', 'consent_not_allowed'],
  ];
  it.each(cases)('%s', async (_n, o, status, field, reason) => {
    const u = await w.user(`v-${_n}`);
    const r = await put(w, u, body(o));
    expect(r.statusCode).toBe(status);
    expect(r.json()).toMatchObject({ code: 'BAD_REQUEST', details: { field, reason } });
    expect((await w.get('/v1/me/profile', u)).json().complete).toBe(false); // nothing was written
  });
  it('names are normalised (NFKC, spaces) and may repeat across members', async () => {
    const a = await w.user('dup-a');
    const b = await w.user('dup-b');
    expect((await put(w, a, body({ displayName: '  Ｔａｒｏ　　ｋｕｎ ' }))).json().displayName).toBe('Taro kun');
    expect((await put(w, b, body({ displayName: 'Taro kun' }))).statusCode).toBe(200);
  });
});

describe('age tiers', () => {
  const tiers = ['elementary', 'junior_high', 'high_school', 'adult'] as const;
  it.each(tiers)('%s: tier, planets, purchases', async (t) => {
    const u = await w.user(`tier-${t}`);
    const j = (await put(w, u, body({ birth: BORN[t] }))).json();
    expect(j.ageTier).toBe(t);
    expect(j.permissions.planets).toBe(t !== 'elementary');
    expect(j.permissions.purchases).toBe(t === 'adult' ? 'allowed' : 'needs_guardian_consent');
    expect(j.permissions.avatarKinds).toEqual(['mask', 'animal']); // face flags are off
  });
  it('a guardian consent recorded by the server (never by the PUT) opens purchases for a minor', async () => {
    const u = await w.user('tier-guardian');
    await put(w, u, body({ birth: BORN.junior_high }));
    await w.db.update(users).set({ guardianConsentAt: new Date() }).where(eq(users.id, u));
    const j = (await w.get('/v1/me/profile', u)).json();
    expect(j.guardianConsent).toBe(true);
    expect(j.permissions.purchases).toBe('allowed');
    expect((await put(w, u, body({ birth: BORN.junior_high, guardianConsent: true }))).statusCode).toBe(400); // not a field
  });
  it('the tier follows the clock: a member moves up by themselves', async () => {
    const u = await w.user('tier-grow');
    await put(w, u, body({ birth: { year: 2013, month: 12 } })); // December 2026: still 12
    expect((await w.get('/v1/me/profile', u)).json().ageTier).toBe('elementary');
    w.setNow('2027-01-05T00:00:00Z');
    expect((await w.get('/v1/me/profile', u)).json().ageTier).toBe('junior_high');
    w.setNow('2026-12-20T12:00:00Z');
  });
  it('elementary members are Moon only: the planet routes refuse them', async () => {
    const kid = await w.user('moon-kid', { birthYear: 2018, birthMonth: 5 });
    const adult = await w.user('moon-adult', { birthYear: 2000, birthMonth: 5 });
    expect((await w.get('/v1/plazas?planet=jupiter', kid)).json().code).toBe('AGE_RESTRICTED');
    expect((await w.get(`/v1/plazas/${adult}/jupiter`, kid)).statusCode).toBe(403);
    expect((await w.get('/v1/plazas?planet=jupiter', adult)).statusCode).toBe(200);
    expect((await w.get('/v1/me/profile', kid)).statusCode).toBe(200); // the Moon side keeps working
  });
});

describe('birth is locked once set', () => {
  it('same value is fine, a different year / month is 409 birth_locked, the tier cannot be dodged', async () => {
    const u = await w.user('lock');
    await put(w, u, body({ birth: BORN.elementary }));
    expect((await put(w, u, body({ birth: BORN.elementary }))).statusCode).toBe(200);
    for (const b of [BORN.adult, { year: 2018, month: 6 }, { year: 2017, month: 5 }]) {
      const r = await put(w, u, body({ birth: b }));
      expect(r.statusCode).toBe(409);
      expect(r.json()).toMatchObject({ code: 'STATE_CONFLICT', details: { field: 'birth', reason: 'birth_locked' } });
    }
    expect((await w.get('/v1/me/profile', u)).json().ageTier).toBe('elementary');
  });
  it('a legacy row with only a birth year (old login) may add the month of the same year, not change the year', async () => {
    const u = await w.user('legacy', { birthYear: 2000 });
    expect((await w.get('/v1/me/profile', u)).json()).toMatchObject({ birthSet: false, ageTier: 'adult' });
    expect((await put(w, u, body({ birth: { year: 1999, month: 5 } }))).statusCode).toBe(409);
    expect((await put(w, u, body({ birth: { year: 2000, month: 5 } }))).statusCode).toBe(200);
  });
});

describe('face avatar and consent: tier x flags', () => {
  const face = (o: Record<string, unknown> = {}) => body({ avatar: { kind: 'face' }, faceConsent: { version: '1', guardianPermissionChecked: true }, glassesId: 'round', ...o });
  const faceJh = (o: Record<string, unknown> = {}) => face({ birth: BORN.junior_high, planetAvatar: { kind: 'mask', id: 'oni' }, ...o });
  it('flags off: a face avatar is FEATURE_DISABLED for high school and junior high, AGE_RESTRICTED for elementary', async () => {
    const hs = await w.user('face-off-hs');
    const r = await put(w, hs, face({ birth: BORN.high_school }));
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject({ code: 'FEATURE_DISABLED', details: { field: 'avatar', reason: 'face_disabled' } });
    const jh = await w.user('face-off-jh');
    expect((await put(w, jh, faceJh())).json().code).toBe('FEATURE_DISABLED');
    const el = await w.user('face-off-el');
    expect((await put(w, el, face({ birth: BORN.elementary }))).json().code).toBe('AGE_RESTRICTED');
  });
  it('only ONE of the two flags on is still closed', async () => {
    for (const f of [{ FACE_PHOTO_ENABLED: 'true' }, { LEGAL_GATE_L1_L12_PASSED: 'true' }] as Record<string, string>[]) {
      const x = await makeWorld({ cfg: testConfig({ ...ON, ...f }) });
      const u = await x.user('one-flag');
      expect((await put(x, u, face())).json().code).toBe('FEATURE_DISABLED');
      expect((await x.get('/v1/profile/options', u)).json().facePhoto).toBe(false);
      await x.close();
    }
  });
  it('both flags on: elementary never; consent required; under 18 needs the check mark; junior high needs a planet mask', async () => {
    const e = await wFace.user('f-el');
    const r0 = await put(wFace, e, face({ birth: BORN.elementary }));
    expect(r0.statusCode).toBe(403);
    expect(r0.json().code).toBe('AGE_RESTRICTED'); // even with the check mark

    const hs = await wFace.user('f-hs');
    const noConsent = await put(wFace, hs, body({ birth: BORN.high_school, avatar: { kind: 'face' } }));
    expect(noConsent.json()).toMatchObject({ code: 'BAD_REQUEST', details: { field: 'faceConsent', reason: 'consent_required' } });
    for (const fc of [{ version: '1' }, { version: '1', guardianPermissionChecked: false }]) {
      const r = await put(wFace, hs, face({ birth: BORN.high_school, faceConsent: fc }));
      expect(r.statusCode).toBe(403);
      expect(r.json()).toMatchObject({ code: 'AGE_RESTRICTED', details: { field: 'faceConsent', reason: 'guardian_permission_required' } });
    }
    expect((await wFace.get('/v1/me/profile', hs)).json().avatar).toBeNull(); // nothing written
    const ok = await put(wFace, hs, face({ birth: BORN.high_school }));
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ avatar: { kind: 'face', id: null }, planetAvatar: { kind: 'face', id: null }, guardianPermissionChecked: true, permissions: { avatarKinds: ['face', 'mask', 'animal'], facePhoto: true, faceMoonOnly: false, faceNeedsGuardianPermission: true, purchases: 'needs_guardian_consent' } });
    expect(ok.json().faceConsent).toMatchObject({ version: '1', guardianConsent: false, guardianPermissionChecked: true });
    expect(ok.json().faceConsent.acceptedAt).toBe(wFace.clock().toISOString()); // timestamp recorded
    expect((await put(wFace, hs, face({ birth: BORN.high_school, planetAvatar: { kind: 'mask', id: 'oni' } }))).json().details).toEqual({ field: 'planetAvatar', reason: 'not_allowed' });
    await put(wFace, hs, face({ birth: BORN.high_school })); // same again
    expect(await wFace.db.select().from(faceConsents).where(eq(faceConsents.userId, hs))).toHaveLength(1);
    wFace.advance(1000);
    await put(wFace, hs, face({ birth: BORN.high_school, faceConsent: { version: '2', guardianPermissionChecked: true } })); // new text version = new row
    expect(await wFace.db.select().from(faceConsents).where(eq(faceConsents.userId, hs))).toHaveLength(2);
    const back = await put(wFace, hs, body({ birth: BORN.high_school, avatar: { kind: 'animal', id: 'cat' } }));
    expect(back.json().avatar).toEqual({ kind: 'animal', id: 'cat' });
    expect(back.json().faceConsent.version).toBe('2');
    // without the check mark mask / animal always work
    const hs2 = await wFace.user('f-hs2');
    const p = await put(wFace, hs2, body({ birth: BORN.high_school }));
    expect(p.json().permissions).toMatchObject({ avatarKinds: ['mask', 'animal'], facePhoto: true, faceNeedsGuardianPermission: true });
  });
  it('junior high: face on the Moon only, a mask / animal for the planets is required; without the check mark mask / animal only', async () => {
    const j = await wFace.user('f-jh');
    expect((await put(wFace, j, faceJh({ faceConsent: { version: '1' } }))).json().details.reason).toBe('guardian_permission_required');
    const noPlanet = await put(wFace, j, face({ birth: BORN.junior_high }));
    expect(noPlanet.json()).toMatchObject({ code: 'BAD_REQUEST', details: { field: 'planetAvatar', reason: 'required' } });
    expect((await put(wFace, j, faceJh({ planetAvatar: { kind: 'face' } }))).statusCode).toBe(400);
    const ok = await put(wFace, j, faceJh());
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ avatar: { kind: 'face', id: null }, planetAvatar: { kind: 'mask', id: 'oni' }, permissions: { planets: true, faceMoonOnly: true, avatarKinds: ['face', 'mask', 'animal'] } });
    expect((await put(wFace, j, faceJh())).json()).toEqual(ok.json()); // idempotent
    // a friend sees both, and no consent data
    const f = await wFace.user('f-jh-friend');
    await wFace.friends(j, f);
    const pub = (await wFace.get(`/v1/users/${j}/profile`, f)).json();
    expect(pub).toMatchObject({ avatar: { kind: 'face', id: null }, planetAvatar: { kind: 'mask', id: 'oni' }, glassesId: 'round' });
    expect(JSON.stringify(pub)).not.toMatch(/consent|guardian|permission/i);
    // switching to a mask clears the planet mask
    const m = await put(wFace, j, body({ birth: BORN.junior_high, avatar: { kind: 'mask', id: 'kitsune' } }));
    expect(m.json()).toMatchObject({ avatar: { kind: 'mask', id: 'kitsune' }, planetAvatar: { kind: 'mask', id: 'kitsune' } });
    expect((await put(wFace, j, body({ birth: BORN.junior_high, planetAvatar: { kind: 'mask', id: 'oni' } }))).json().details.reason).toBe('not_allowed');
  });
  it('adult: a face needs only the flags and the consent version; the check mark is not asked', async () => {
    const adult = await wFace.user('f-ad');
    const r = await put(wFace, adult, face({ faceConsent: { version: '1' } }));
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ guardianPermissionChecked: false, permissions: { faceNeedsGuardianPermission: false } });
  });
  it('the guardian check mark does not open purchases (that stays server-set)', async () => {
    const hs = await wFace.user('f-hs-buy');
    const j = (await put(wFace, hs, face({ birth: BORN.high_school }))).json();
    expect(j.permissions.purchases).toBe('needs_guardian_consent');
    expect(j.guardianConsent).toBe(false);
  });
});

describe('glasses', () => {
  const face = (o: Record<string, unknown> = {}) => body({ avatar: { kind: 'face' }, faceConsent: { version: '1', guardianPermissionChecked: true }, glassesId: 'heart', ...o });
  it('the 8 ids are served by options; a profile without a face has none', async () => {
    const u = await w.user('gl-opts');
    expect((await w.get('/v1/profile/options', u)).json().glasses).toEqual(['round', 'square', 'cat', 'hexagon', 'heart', 'star', 'oval', 'visor']);
    expect((await w.get('/v1/me/profile', u)).json().glassesId).toBeNull();
    expect((await put(w, u, body())).json().glassesId).toBeNull();
  });
  it('mask / animal avatars take none; unknown ids are refused', async () => {
    const u = await w.user('gl-mask');
    for (const birth of [BORN.elementary, BORN.junior_high, BORN.high_school, BORN.adult]) {
      const r = await put(w, u, body({ birth, glassesId: 'star' }));
      expect(r.statusCode).toBe(400);
      expect(r.json().details).toEqual({ field: 'glassesId', reason: 'not_allowed' });
    }
    expect((await put(w, u, body({ glassesId: 'monocle' }))).json().details).toEqual({ field: 'glassesId', reason: 'invalid' });
    expect((await put(w, u, body({ glassesId: null }))).statusCode).toBe(200); // null = none, fine
  });
  it('under 18 with a face: required; adult: optional; stored, returned, shown to friends, cleared by a mask', async () => {
    const hs = await wFace.user('gl-hs');
    const miss = await put(wFace, hs, face({ birth: BORN.high_school, glassesId: undefined }));
    expect(miss.statusCode).toBe(400);
    expect(miss.json().details).toEqual({ field: 'glassesId', reason: 'required' });
    expect((await put(wFace, hs, face({ birth: BORN.high_school, glassesId: null }))).json().details.reason).toBe('required');
    const ok = await put(wFace, hs, face({ birth: BORN.high_school }));
    expect(ok.json().glassesId).toBe('heart');
    expect((await put(wFace, hs, face({ birth: BORN.high_school }))).json()).toEqual(ok.json()); // idempotent
    const friend = await wFace.user('gl-friend');
    await wFace.friends(hs, friend);
    expect((await wFace.get(`/v1/users/${hs}/profile`, friend)).json().glassesId).toBe('heart');
    const jh = await wFace.user('gl-jh');
    const jhMiss = await put(wFace, jh, face({ birth: BORN.junior_high, planetAvatar: { kind: 'mask', id: 'oni' }, glassesId: undefined }));
    expect(jhMiss.json().details).toEqual({ field: 'glassesId', reason: 'required' });
    expect((await put(wFace, jh, face({ birth: BORN.junior_high, planetAvatar: { kind: 'mask', id: 'oni' }, glassesId: 'visor' }))).json().glassesId).toBe('visor');
    const ad = await wFace.user('gl-ad');
    expect((await put(wFace, ad, face({ glassesId: undefined }))).json().glassesId).toBeNull();
    expect((await put(wFace, ad, face({ glassesId: 'cat' }))).json().glassesId).toBe('cat');
    const back = await put(wFace, hs, body({ birth: BORN.high_school, avatar: { kind: 'animal', id: 'cat' } }));
    expect(back.json().glassesId).toBeNull();
    expect((await wFace.get(`/v1/users/${hs}/profile`, friend)).json().glassesId).toBeNull();
  });
});

describe('the profile write flag', () => {
  it('PROFILE_WRITE_ENABLED off (the default): GET works and says writable:false, PUT is FEATURE_DISABLED and writes nothing', async () => {
    const x = await makeWorld({ cfg: testConfig() });
    const u = await x.user('flag-off');
    expect((await x.get('/v1/me/profile', u)).json().writable).toBe(false);
    const r = await put(x, u, body());
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('FEATURE_DISABLED');
    expect((await x.get('/v1/me/profile', u)).json().complete).toBe(false);
    await x.close();
  });
  it('all three flags default to off', () => {
    const c = testConfig();
    expect([c.PROFILE_WRITE_ENABLED, c.FACE_PHOTO_ENABLED, c.LEGAL_GATE_L1_L12_PASSED]).toEqual([false, false, false]);
  });
  it('a typo in a flag is a startup error', () => {
    expect(() => testConfig({ FACE_PHOTO_ENABLED: 'yes' })).toThrow(/FACE_PHOTO_ENABLED/);
  });
});

describe('the photo route is a refusing stub', () => {
  it.each([[{}], [{ FACE_PHOTO_ENABLED: 'true' }], [{ LEGAL_GATE_L1_L12_PASSED: 'true' }]] as [Record<string, string>][])('flags %j -> 403 FEATURE_DISABLED', async (f) => {
    const x = await makeWorld({ cfg: testConfig({ ...ON, ...f }) });
    const u = await x.user('photo-off');
    const r = await x.send('POST', '/v1/me/profile/face-photo', u, {});
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('FEATURE_DISABLED');
    await x.close();
  });
  it('both flags on -> 501 NOT_IMPLEMENTED (it never pretends to work); no login -> 401', async () => {
    const u = await wFace.user('photo-on');
    const r = await wFace.send('POST', '/v1/me/profile/face-photo', u, {});
    expect(r.statusCode).toBe(501);
    expect(r.json().code).toBe('NOT_IMPLEMENTED');
    expect((await wFace.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: {} })).statusCode).toBe(401);
  });
  it('a raw image body is refused before any handler reads it', async () => {
    const u = await wFace.user('photo-raw');
    const r = await wFace.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: Buffer.from([0xff, 0xd8, 0xff]), headers: { 'x-dev-user': u, 'content-type': 'image/jpeg' } });
    expect(r.statusCode).toBeGreaterThanOrEqual(400);
    expect(r.statusCode).not.toBe(200);
  });
});

describe('what others may see', () => {
  it('a friend sees name, colour, robe style and avatar only', async () => {
    const owner = await w.user('pub-owner');
    const friend = await w.user('pub-friend');
    await w.friends(owner, friend);
    await put(w, owner, body({ birth: BORN.high_school, displayName: 'みお', memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'mask', id: 'oni' } }));
    const r = await w.get(`/v1/users/${owner}/profile`, friend);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ id: owner, displayName: 'みお', memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'mask', id: 'oni' }, planetAvatar: { kind: 'mask', id: 'oni' }, glassesId: null });
    expect(JSON.stringify(r.json())).not.toMatch(/birth|age|tier|consent|2009/i);
    expect((await w.get(`/v1/users/${owner}/profile`, owner)).statusCode).toBe(200);
  });
  it('a stranger is let in only while ダチのみ is off; a blocked pair and an unknown id are 404', async () => {
    const owner = await w.user('pub2-owner');
    const stranger = await w.user('pub2-stranger');
    const blocked = await w.user('pub2-blocked');
    await w.block(owner, blocked);
    expect((await w.get(`/v1/users/${owner}/profile`, stranger)).statusCode).toBe(200);
    await w.db.update(users).set({ friendsOnly: true }).where(eq(users.id, owner));
    expect((await w.get(`/v1/users/${owner}/profile`, stranger)).json().code).toBe('FRIENDS_ONLY');
    expect((await w.get(`/v1/users/${owner}/profile`, blocked)).statusCode).toBe(404);
    expect((await w.get(`/v1/users/00000000-0000-4000-8000-000000000000/profile`, stranger)).statusCode).toBe(404);
  });
  it('an under-15 owner is friends only whatever the switch says (existing rule), so a stranger is refused', async () => {
    const kid = await w.user('pub3-kid');
    await put(w, kid, body({ birth: BORN.junior_high }));
    const stranger = await w.user('pub3-stranger');
    expect((await w.get(`/v1/users/${kid}/profile`, stranger)).json().code).toBe('FRIENDS_ONLY');
  });
});

describe('GET /v1/profile/options', () => {
  it('serves the menus and the tier table', async () => {
    const u = await w.user('opts');
    const j = (await w.get('/v1/profile/options', u)).json();
    expect(j.memberColors).toEqual(['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri']);
    expect(j.robeStyles).toEqual(['whitish', 'full']);
    expect(j.ageTiers.find((t: { tier: string }) => t.tier === 'elementary')).toMatchObject({ planets: false, avatarKinds: ['mask', 'animal'], minAge: 8, maxAge: 12 });
    expect(j.avatarCatalog.mask).toContain('kitsune');
    expect(j.facePhoto).toBe(false);
    expect((await w.get('/v1/profile/options')).statusCode).toBe(401);
  });
});

describe('the old login does not overwrite a name the member chose here', () => {
  it('upsertFromOld follows the old name until the profile is complete, then stops', async () => {
    const ID = '44444444-4444-4444-8444-444444444444';
    let name = 'OldName';
    const bridge = new OldApiBridge({ baseUrl: 'https://old.example', timeoutMs: 500, cacheSeconds: 0, fetchImpl: (async () => Response.json({ id: ID, displayName: name, birthYear: 2000 })) as unknown as typeof fetch });
    const x = await makeWorld({ bridge, cfg: testConfig({ ...ON, CORE_DEV_AUTH: 'off', OLD_API_URL: 'https://old.example' }) });
    const hdr = { authorization: `Bearer ${'T'.repeat(43)}` };
    expect((await x.get('/v1/me/profile', undefined, hdr)).json()).toMatchObject({ displayName: 'OldName', complete: false, birthSet: false, ageTier: 'adult' });
    name = 'OldName2';
    expect((await x.get('/v1/me/profile', undefined, hdr)).json().displayName).toBe('OldName2');
    const r = await x.app.inject({ method: 'PUT', url: '/v1/me/profile', headers: hdr, payload: body({ displayName: 'ほんとう', birth: { year: 2000, month: 3 } }) });
    expect(r.statusCode).toBe(200);
    name = 'OldName3';
    expect((await x.get('/v1/me/profile', undefined, hdr)).json().displayName).toBe('ほんとう');
    await x.close();
  });
});
