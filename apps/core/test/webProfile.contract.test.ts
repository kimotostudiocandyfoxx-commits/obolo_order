import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AVATAR_LOOK_IDS, FULLMASK_IDS, FACE_PHOTO_CONSENT_VERSION, ANIMAL_IDS, GLASSES_IDS, MEMBER_COLOR_IDS, ROBE_STYLES, ageTierOf, birthProblem, checkDisplayName, profileOptions, ProfileDto, PublicProfileDto } from '@obolo/core-types';
import { coreFacePhotoOpen, createCoreAdapter } from '../../web/lib/profile/coreAdapter';
import { initialDefaultDraft, initialDraft, reduce, toInput, checkName, PHOTO_CONSENT_VERSION as WEB_PHOTO_CONSENT_VERSION, type Draft } from '../../web/lib/profile/flow';
import { EAR_IDS, LEGACY_EAR_IDS } from '../../web/lib/profile/ears';
import { GLASSES_IDS as WEB_GLASSES } from '../../web/lib/profile/glasses';
import { MEMBER_COLOR_IDS as WEB_COLORS } from '../../web/lib/planet/memberColor';
import { ROBE_STYLES as WEB_ROBES } from '../../web/lib/memberColor/robeRecolour';
import { FULL_MASKS } from '../../web/lib/profile/masks';
import { ANIMALS } from '../../web/lib/profile/animals';
import { tierFromBirth } from '../../web/lib/profile/tier';
import { PROFILE_ANIMAL_IDS } from '../../web/lib/profile/defaultProfile';
import { LOOK_IDS } from '../../web/lib/profile/looksOverlay';
import { LEGACY_ANIMAL } from '../../web/lib/profile/defaultFigure';
import { lookOf } from '../../web/lib/profile/look';
import { pickLists } from '../../web/components/profile/lists';
import { normalizeInvite } from '../src/auth/invites';
import { inviteChars, inviteShapeOk } from '../../web/lib/core/authClient';
import { makeWorld, testConfig, type World } from './setup';

/**
 * The web's profile code (apps/web/lib/profile) against THIS server, plus the pins that stop the two copies of the profile rules drifting
 * (the web does not depend on @obolo/core-types: packages/core-types/package.json would have to be a web dependency; see design/spec/moon-core/PROFILE-FLOW.md).
 * Adult path only (owner 2026-12-22: under-18 stays dormant and is not extended here).
 */
let w: World;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true' }), start: '2026-12-22T03:00:00Z' }); });
afterAll(async () => void (await w.close()));

const fetchFor = (userId: string) => (async (url: string, init: RequestInit) => {
    const r = await w.app.inject({ method: init.method as 'GET' | 'PUT', url: url.replace('http://core.test', ''), headers: { 'x-dev-user': userId, ...(init.headers as Record<string, string>) }, payload: init.body as string | undefined });
    return new Response(r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
const adapterFor = (userId: string) => createCoreAdapter({ baseUrl: 'http://core.test', token: () => userId, fetchImpl: fetchFor(userId) });

const NOW = new Date('2026-12-22T12:00:00Z');
const adultDraft = (): Draft => {
  let d = initialDraft();
  const a = (x: Parameters<typeof reduce>[1]) => (d = reduce(d, x));
  a({ t: 'name', v: 'テスト' }); a({ t: 'birth', year: 1995, month: 5 }); a({ t: 'photoMode' }); a({ t: 'photoTaken', taken: true });
  a({ t: 'ears', id: 'wolf' }); a({ t: 'colour', id: 'sky' }); a({ t: 'robe', v: 'full' });
  return d;
};

describe('the photo consent text version is the same string on both sides', () => {
  it('web == core-types', () => expect(WEB_PHOTO_CONSENT_VERSION).toBe(FACE_PHOTO_CONSENT_VERSION));
});

describe('the web core adapter on the real server (adult)', () => {
  it('GET before a profile: incomplete, writable, face possible; PUT the flow\'s own body -> complete; GET again returns it; friends see the look', async () => {
    const me = await w.user('wp-me');
    const friend = await w.user('wp-friend');
    await w.friends(me, friend);
    const ad = adapterFor(me);
    const g0 = await ad.get();
    expect(g0.ok && g0.value).toMatchObject({ complete: false, writable: true, memberColor: null, maskId: null });
    if (g0.ok) { const { maskId: _m, ...raw } = g0.value; void _m; const z = ProfileDto.safeParse(raw); if (!z.success) throw new Error(JSON.stringify(z.error.issues)); expect(g0.value.permissions.facePhoto).toBe(false); /* no birth yet: the tier is unknown */ }
    expect(await coreFacePhotoOpen({ baseUrl: 'http://core.test', token: () => me, fetchImpl: fetchFor(me) })).toBe(true); // the options route knows the flags

    const input = toInput(adultDraft(), NOW)!;
    expect(input).toMatchObject({ avatar: { kind: 'face' }, glassesId: 'round', glassesWear: 'eyes', earsId: 'wolf', memberColor: 'sky', robeStyle: 'full' });
    const p = await ad.put(input);
    expect(p.ok, JSON.stringify(p)).toBe(true);
    const g1 = await ad.get();
    expect(g1.ok && g1.value).toMatchObject({ complete: true, displayName: 'テスト', memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face', id: null }, glassesId: 'round', glassesWear: 'eyes', earsId: 'wolf', birthSet: true, ageTier: 'adult' });
    if (g1.ok) expect(JSON.stringify(g1.value)).not.toMatch(/1995/); // birth is never returned
    // a friend reads the same through the ring and the public profile
    const pub = PublicProfileDto.parse((await w.get(`/v1/users/${me}/profile`, friend)).json());
    expect(lookOf(pub)).toMatchObject({ mc: { color: 'sky', style: 'full' }, acc: { glasses: 'round', ears: 'wolf', wear: 'eyes' } });
    const ring = (await w.get('/v1/me/moon/friends', friend)).json();
    expect(lookOf(ring.items[0])).toEqual(lookOf(pub));
  });
  it('error codes keep their field + reason: validation, birth_locked, no login', async () => {
    const u = await w.user('wp-err');
    const ad = adapterFor(u);
    const bad = await ad.put({ ...toInput(adultDraft(), NOW)!, displayName: 'a<b' });
    expect(bad).toEqual({ ok: false, error: { code: 'BAD_REQUEST', field: 'displayName', reason: 'name_bad_chars' } });
    expect((await ad.put(toInput(adultDraft(), NOW)!)).ok).toBe(true);
    const locked = await ad.put({ ...toInput(adultDraft(), NOW)!, birth: { year: 1990, month: 1 } });
    expect(locked).toEqual({ ok: false, error: { code: 'STATE_CONFLICT', field: 'birth', reason: 'birth_locked' } });
    const anon = createCoreAdapter({ baseUrl: 'http://core.test', token: () => null, fetchImpl: (async (url: string, init: RequestInit) => {
      const r = await w.app.inject({ method: init.method as 'GET', url: url.replace('http://core.test', ''), headers: init.headers as Record<string, string> });
      return new Response(r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch });
    expect(await anon.get()).toEqual({ ok: false, error: { code: 'UNAUTHENTICATED' } });
  });
  it('a core that is not reachable is NETWORK', async () => {
    const ad = createCoreAdapter({ baseUrl: 'http://core.test', token: () => 'x'.repeat(20), fetchImpl: (async () => { throw new Error('down'); }) as unknown as typeof fetch });
    expect(await ad.get()).toEqual({ ok: false, error: { code: 'NETWORK' } });
  });
});

describe('the two copies of the profile rules cannot drift (web mirror vs @obolo/core-types)', () => {
  it('menus: colours, robe styles, glasses (the first 8), ears (8 shown + legacy accepted)', () => {
    expect([...WEB_COLORS]).toEqual([...MEMBER_COLOR_IDS]);
    expect([...WEB_ROBES]).toEqual([...ROBE_STYLES]);
    expect(WEB_GLASSES.slice(0, GLASSES_IDS.length)).toEqual([...GLASSES_IDS]);
    for (const id of [...EAR_IDS, ...LEGACY_EAR_IDS]) expect(ANIMAL_IDS as readonly string[]).toContain(id);
    expect(profileOptions({ facePhoto: true }).memberColors).toEqual([...MEMBER_COLOR_IDS]);
    expect(pickLists().ears.map((e) => e.id)).toEqual([...EAR_IDS]);
  });
  it('avatar menus: every animal and every full-face mask the web offers is accepted by the core (a mismatch made the save fail on the confirm screen)', () => {
    for (const a of ANIMALS) expect(ANIMAL_IDS as readonly string[], a.id).toContain(a.id);
    for (const m of FULL_MASKS) expect(FULLMASK_IDS as readonly string[], m.id).toContain(m.id);
  });
  it('name rules agree on a set of samples', () => {
    for (const s of ['ゆうき', '  ゆうき  ', 'ＡＢＣ', '', '   ', 'あ'.repeat(12), 'あ'.repeat(13), 'a<b', 'obolo', 'Bati', '運営', 'me@x.jp', 'http://x', '090-1234-5678', '😀😀😀']) {
      const a = checkName(s), b = checkDisplayName(s);
      expect(a.ok, s).toBe(b.ok);
      if (a.ok && b.ok) expect(a.name).toBe(b.name);
      if (!a.ok && !b.ok) expect(a.reason, s).toBe(b.problem);
    }
  });
  it('birth / age tier agree (every year-month from age 7 to 40)', () => {
    for (let y = 1985; y <= 2020; y++) for (let m = 1; m <= 12; m++) {
      const a = tierFromBirth(y, m, NOW), p = birthProblem({ year: y, month: m }, NOW);
      expect(a.ok, `${y}-${m}`).toBe(!p);
      if (a.ok) expect(a.tier).toBe(ageTierOf(y, m, NOW));
    }
  });
  // (the web field caps at 10 characters while typing, the core refuses a longer value: that case is not comparable)
  it('invite code shape: the web check agrees with the core normaliser', () => {
    for (const c of ['F5MNA-4WB24', 'f5mna4wb24', ' f5mna 4wb24 ', 'OIL0000000', 'oil-0000-000', 'ABCDE-FGHJ', 'UUUUUUUUUU', 'ＡＢＣＤＥＦＧＨＪＫ', '', 'F5MNA-4WB2!']) {
      expect(inviteShapeOk(c), c).toBe(normalizeInvite(c) !== null);
      if (normalizeInvite(c)) expect(inviteChars(c), c).toBe(normalizeInvite(c));
    }
  });
});

// Phase D: the DEFAULT profile (animal x colour x look). The web draft -> the web's core adapter -> THIS server -> back, for every combination of the choosable animals / colours / looks.
describe('the default profile on the real server (web flow -> core -> web)', () => {
  const defaultDraft = (animal: (typeof PROFILE_ANIMAL_IDS)[number], colour: (typeof WEB_COLORS)[number], look: (typeof LOOK_IDS)[number]): Draft => {
    let d = initialDefaultDraft();
    const a = (x: Parameters<typeof reduce>[1]) => (d = reduce(d, x));
    a({ t: 'name', v: 'テスト' }); a({ t: 'birth', year: 1995, month: 5 }); a({ t: 'dpAnimal', id: animal }); a({ t: 'colour', id: colour }); a({ t: 'look', v: look });
    return d;
  };
  it('the pins: the looks, the 8 animals and every old animal id the web maps are known to the core', () => {
    expect([...LOOK_IDS]).toEqual([...AVATAR_LOOK_IDS]);
    for (const a of PROFILE_ANIMAL_IDS) expect(ANIMAL_IDS as readonly string[], a).toContain(a);
    expect([...PROFILE_ANIMAL_IDS].length).toBe(8);
    for (const old of Object.keys(LEGACY_ANIMAL)) expect(PROFILE_ANIMAL_IDS as readonly string[]).toContain(LEGACY_ANIMAL[old]);
    expect(profileOptions({ facePhoto: true }).avatarLooks).toEqual([...LOOK_IDS]);
  });
  it('save + read back: all 8 animals, 8 colours, 3 looks come back unchanged (own profile, friend\'s public profile, the ring)', async () => {
    const me = await w.user('dp-me');
    const friend = await w.user('dp-friend');
    await w.friends(me, friend);
    const ad = adapterFor(me);
    let n = 0;
    for (const animal of PROFILE_ANIMAL_IDS) for (const colour of WEB_COLORS) for (const look of LOOK_IDS) {
      const input = toInput(defaultDraft(animal, colour, look), NOW)!;
      expect(input).toMatchObject({ avatar: { kind: 'animal', id: animal }, memberColor: colour, avatarLook: look, robeStyle: 'full' });
      const p = await ad.put(input);
      expect(p.ok, JSON.stringify(p)).toBe(true);
      n++;
      if (n % 12 === 0) {
        const g = await ad.get();
        expect(g.ok && g.value).toMatchObject({ complete: true, avatar: { kind: 'animal', id: animal }, memberColor: colour, avatarLook: look });
        const pub = PublicProfileDto.parse((await w.get(`/v1/users/${me}/profile`, friend)).json());
        expect(lookOf(pub)).toEqual({ mc: { color: colour, style: 'full' }, acc: null, figureUrl: `dp:${animal}:${colour}:${look}` });
        const ring = (await w.get('/v1/me/moon/friends', friend)).json();
        expect(lookOf(ring.items[0])).toEqual(lookOf(pub));
      }
    }
    expect(n).toBe(192);
  }, 180_000);
  it('an older core (options without avatarLooks, strict body) still takes the default profile: the look is left out of the body and kept on the device', async () => {
    const u = await w.user('dp-old');
    const seen: string[] = [];
    const old = createCoreAdapter({ baseUrl: 'http://core.test', token: () => u, fetchImpl: (async (url: string, init: RequestInit) => {
      const path = url.replace('http://core.test', '');
      if (path === '/v1/profile/options') { const r = await w.app.inject({ method: 'GET', url: path, headers: { 'x-dev-user': u } }); const j = r.json(); delete j.avatarLooks; return new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } }); }
      if (init.method === 'PUT') seen.push(String(init.body));
      return fetchFor(u)(url, init);
    }) as unknown as typeof fetch });
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    try {
      const r = await old.put(toInput(defaultDraft('wolf', 'ruri', 'bold'), NOW)!);
      expect(r.ok, JSON.stringify(r)).toBe(true);
      expect(seen.some((b) => b.includes('avatarLook'))).toBe(false);
      expect(r.ok && r.value).toMatchObject({ avatar: { kind: 'animal', id: 'wolf' }, memberColor: 'ruri', avatarLook: 'bold' }); // the device's own record fills it in
    } finally { delete (globalThis as { localStorage?: unknown }).localStorage; }
  });
});
