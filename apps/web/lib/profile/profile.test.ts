import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { tierFromBirth, rulesOf, ageFromYearMonth, birthYears } from './tier';
import type { ProfileInput } from './flow';
import { avatarKinds, canGoBack, canAdvance, checkName, foreheadAllowed, initialDraft, isComplete, needsGlasses, photoAllowed, reduce, stepsFor, toInput, NAME_MAX, type Action, type Draft } from './flow';
import { createMockAdapter, type KV } from './adapter';
import { ANIMAL_IDS } from './animals';
import { GLASSES_IDS } from './glasses';
import { EAR_IDS, isEarId } from './ears';
import { MASK_IDS } from './masks';
import { pickLists } from '../../components/profile/lists';

const NOW = new Date('2026-12-22T10:00:00+09:00');
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); });
afterAll(() => vi.useRealTimers());
const run = (d: Draft, ...a: Action[]) => a.reduce((x, y) => reduce(x, y), d);
const mem = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };

describe('age tier from birth year-month (mirrors core-types; born on the LAST day of the month)', () => {
  const tier = (y: number, m: number) => { const c = tierFromBirth(y, m, NOW); return c.ok ? c.tier : null; };
  it('age counts the birthday only after the month has passed', () => {
    expect(ageFromYearMonth(2013, 12, NOW)).toBe(12); // Dec 2013: birthday is at month end, still 12 in Dec 2026
    expect(ageFromYearMonth(2013, 11, NOW)).toBe(13);
    expect(ageFromYearMonth(2010, 12, NOW)).toBe(15);
  });
  it('borders: elementary 6-12, junior_high 13-15, high_school 16-17, adult 18+', () => {
    expect(tier(2013, 12)).toBe('elementary'); // 12
    expect(tier(2013, 11)).toBe('junior_high'); // 13
    expect(tier(2010, 12)).toBe('junior_high'); // 15
    expect(tier(2010, 11)).toBe('high_school'); // 16
    expect(tier(2008, 12)).toBe('high_school'); // 17
    expect(tier(2008, 11)).toBe('adult'); // 18
  });
  it('refuses missing, impossible, future and implausible births', () => {
    expect(tierFromBirth(null, 3, NOW)).toEqual({ ok: false, reason: 'missing' });
    expect(tierFromBirth(2010, 13, NOW)).toEqual({ ok: false, reason: 'month' });
    expect(tierFromBirth(2027, 1, NOW)).toEqual({ ok: false, reason: 'birth_future' });
    expect(tierFromBirth(2026, 12, NOW)).toEqual({ ok: false, reason: 'birth_too_young' });
    expect(tierFromBirth(2019, 1, NOW)).toEqual({ ok: false, reason: 'birth_too_young' }); // 7: the minimum age is 8
    expect(tierFromBirth(2018, 11, NOW)).toMatchObject({ ok: true, tier: 'elementary', age: 8 });
    expect(tierFromBirth(1900, 1, NOW)).toEqual({ ok: false, reason: 'birth_too_old' });
  });
  it('rules per tier (owner 2026-12-22 + contract)', () => {
    expect(rulesOf('elementary')).toEqual({ planets: false, facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, purchaseNeedsGuardian: true });
    expect(rulesOf('junior_high')).toEqual({ planets: true, facePhoto: true, faceNeedsGuardianPermission: true, faceMoonOnly: false, purchaseNeedsGuardian: true });
    expect(rulesOf('high_school')).toEqual({ planets: true, facePhoto: true, faceNeedsGuardianPermission: true, faceMoonOnly: false, purchaseNeedsGuardian: true });
    expect(rulesOf('adult')).toEqual({ planets: true, facePhoto: true, faceNeedsGuardianPermission: false, faceMoonOnly: false, purchaseNeedsGuardian: false });
  });
  it('the picker offers newest first, never a future year or an under-6', () => {
    const ys = birthYears(NOW); expect(ys[0]).toBe(2018); expect(ys[0]).toBeGreaterThan(ys[ys.length - 1]);
  });
});

describe('name check (mirrors checkDisplayName)', () => {
  it('normalises, counts graphemes, refuses the contract reasons', () => {
    expect(checkName('  ゆうき  ')).toEqual({ ok: true, name: 'ゆうき' });
    expect(checkName('ＡＢＣ')).toEqual({ ok: true, name: 'ABC' }); // NFKC
    expect(checkName('   ')).toEqual({ ok: false, reason: 'name_empty' });
    expect(checkName('あ'.repeat(NAME_MAX))).toMatchObject({ ok: true });
    expect(checkName('あ'.repeat(NAME_MAX + 1))).toEqual({ ok: false, reason: 'name_too_long' });
    expect(checkName('😀'.repeat(NAME_MAX))).toMatchObject({ ok: true });
    expect(checkName('a<b')).toEqual({ ok: false, reason: 'name_bad_chars' });
    expect(checkName('Admin')).toEqual({ ok: false, reason: 'name_reserved' });
    expect(checkName('運営')).toEqual({ ok: false, reason: 'name_reserved' });
    expect(checkName('a@b')).toEqual({ ok: false, reason: 'name_looks_like_contact' });
    expect(checkName('09012345678')).toEqual({ ok: false, reason: 'name_looks_like_contact' });
  });
});

const ADULT: [number, number] = [2000, 1], HS: [number, number] = [2010, 6], JH: [number, number] = [2013, 6], EL: [number, number] = [2016, 5];
const filled = (year: number, month: number): Draft => run(initialDraft(), { t: 'name', v: 'ゆうき' }, { t: 'birth', year, month });
const photo = (d: Draft) => run(d, { t: 'photoMode' }, { t: 'photoTaken', taken: true }, { t: 'photoConsent', v: true });


describe('flow: steps and gating', () => {
  it('adult animal path: name > birth > face > colour > confirm (no glasses / ears for an animal)', () => {
    let d = initialDraft();
    expect(canAdvance(d, NOW)).toBe(false);
    d = run(d, { t: 'name', v: 'ゆうき' }, { t: 'next', now: NOW }); expect(d.step).toBe('birth');
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('birth');
    d = run(d, { t: 'birth', year: ADULT[0], month: ADULT[1] }, { t: 'next', now: NOW }); expect(d.step).toBe('face');
    expect(stepsFor(run(d, { t: 'animal', id: 'fox' }), NOW)).toEqual(['name', 'birth', 'face', 'colour', 'confirm']);
    d = run(d, { t: 'animal', id: 'fox' }, { t: 'next', now: NOW }); expect(d.step).toBe('colour');
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('colour'); // no colour yet
    d = run(d, { t: 'colour', id: 'mint' }, { t: 'robe', v: 'full' }, { t: 'next', now: NOW }); expect(d.step).toBe('confirm');
    expect(isComplete(d, NOW)).toBe(true);
    expect(reduce(d, { t: 'back' }).step).toBe('colour');
  });
  it('a face adds the animal (ears) step before the colour, with round glasses by default; a mask does not', () => {
    const d = photo(filled(...ADULT));
    expect(stepsFor(d, NOW)).toEqual(['name', 'birth', 'face', 'ears', 'colour', 'confirm']); // the しるし step is hidden
    expect(d.glasses).toBe('round'); // a standard round pair by default
    expect(needsGlasses(d)).toBe(true);
    expect(stepsFor(run(filled(...JH), { t: 'mask', id: 'oni' }), NOW)).toEqual(['name', 'birth', 'face', 'colour', 'confirm']);
  });
  it('junior high with the check mark gets the same face steps as high school (no planet-mask step)', () => {
    const jh = photo(run(filled(...JH), { t: 'guardian', v: true }));
    expect(stepsFor(jh, NOW)).toEqual(['name', 'birth', 'face', 'ears', 'colour', 'confirm']);
  });
});

describe('which faces each age may choose', () => {
  it('elementary: animal or full-face mask, never a face', () => { expect(avatarKinds(filled(...EL), true, NOW)).toEqual(['animal', 'mask']); });
  it('junior high: unchecked = full-face masks only; checked = face or mask (never an animal)', () => {
    expect(avatarKinds(filled(...JH), true, NOW)).toEqual(['mask']);
    expect(avatarKinds(run(filled(...JH), { t: 'guardian', v: true }), true, NOW)).toEqual(['photo', 'mask']);
    expect(run(filled(...JH), { t: 'animal', id: 'cat' }).face).toBeNull(); // refused
    expect(canAdvance({ ...run(filled(...JH), { t: 'mask', id: 'cat' }), step: 'face' }, NOW)).toBe(true);
  });
  it('high school: animal / mask, plus a face with the check mark; adults: the photo only', () => {
    expect(avatarKinds(filled(...HS), true, NOW)).toEqual(['animal', 'mask']);
    expect(avatarKinds(run(filled(...HS), { t: 'guardian', v: true }), true, NOW)).toEqual(['photo', 'animal', 'mask']);
    expect(avatarKinds(filled(...ADULT), true, NOW)).toEqual(['photo']); // adults: the photo only (no animal / mask to skip it)
    expect(avatarKinds(filled(...ADULT), false, NOW)).toEqual(['animal', 'mask']); // server says facePhoto false
  });
});

describe('guardian check mark and face gating', () => {
  it('elementary cannot choose a face, with or without the check mark', () => {
    const d = run(filled(...EL), { t: 'guardian', v: true });
    expect(d.guardian).toBe(false); expect(photoAllowed(d, NOW)).toBe(false); expect(photo(d).face).toBeNull();
  });
  it('junior high and high school: face only with the check mark', () => {
    for (const b of [JH, HS]) {
      const d = filled(...b);
      expect(photoAllowed(d, NOW)).toBe(false); expect(photo(d).face).toBeNull();
      const g = run(d, { t: 'guardian', v: true });
      expect(photoAllowed(g, NOW)).toBe(true);
      expect(canAdvance({ ...photo(g), step: 'face' }, NOW)).toBe(true);
    }
  });
  it('unchecking drops the face and everything hanging on it', () => {
    const d = run(photo(run(filled(...JH), { t: 'guardian', v: true })), { t: 'glasses', v: 'heart' }, { t: 'ears', id: 'sheep' });
    expect(d.glasses).toBe('heart'); expect(d.ears).toBe('sheep');
    const u = run(d, { t: 'guardian', v: false });
    expect(u.face).toBeNull(); expect(u.glasses).toBeNull(); expect(u.ears).toBeNull();
  });
  it('adults: no check mark and no consent tick (implied); a photo only needs the picture', () => {
    const d = filled(...ADULT);
    expect(photoAllowed(d, NOW)).toBe(true);
    const a = run(d, { t: 'photoMode' });
    expect(a.face).toMatchObject({ kind: 'photo', consent: true });
    expect(canAdvance({ ...a, step: 'face' }, NOW)).toBe(false); // no picture yet
    expect(canAdvance({ ...run(a, { t: 'photoTaken', taken: true }), step: 'face' }, NOW)).toBe(true);
    expect(canAdvance({ ...run(photo(d), { t: 'photoTaken', taken: false }), step: 'face' }, NOW)).toBe(false);
  });
  it('under 18 the consent tick is still required', () => {
    const d = run(filled(...HS), { t: 'guardian', v: true }, { t: 'photoMode' }, { t: 'photoTaken', taken: true });
    expect(canAdvance({ ...d, step: 'face' }, NOW)).toBe(false);
    expect(canAdvance({ ...run(d, { t: 'photoConsent', v: true }), step: 'face' }, NOW)).toBe(true);
  });
  it('changing the birth to a younger tier drops the face, the forehead wear, glasses and ears', () => {
    const d = run(photo(filled(...ADULT)), { t: 'glasses', v: 'round' }, { t: 'wear', v: 'forehead' }, { t: 'ears', id: 'cat' });
    expect(d.glassesWear).toBe('forehead');
    const y = run(d, { t: 'birth', year: HS[0], month: HS[1] });
    expect(y.face).toBeNull(); expect(y.glasses).toBeNull(); expect(y.ears).toBeNull(); expect(y.glassesWear).toBe('eyes');
  });
  it('an animal is allowed everywhere except junior high', () => {
    for (const [y, m] of [EL, HS, ADULT]) expect(canAdvance({ ...run(filled(y, m), { t: 'animal', id: 'cat' }), step: 'face' }, NOW)).toBe(true);
    expect(canAdvance({ ...run(filled(...JH), { t: 'animal', id: 'cat' }), step: 'face' }, NOW)).toBe(false);
  });
});

describe('結社のしるし (glasses) and ears: everyone with a face, forehead for adults only', () => {
  const faceDraft = (b: [number, number]) => photo(run(filled(...b), { t: 'guardian', v: true }));
  it('a pair is on by default (round), there is no "none", and ears must be picked', () => {
    for (const b of [JH, HS, ADULT]) {
      const d = faceDraft(b);
      expect(d.glasses).toBe('round');
      expect(canAdvance({ ...d, step: 'glasses' }, NOW)).toBe(true);
      expect(canAdvance({ ...run(d, { t: 'glasses', v: 'star' }), step: 'glasses' }, NOW)).toBe(true);
      expect(canAdvance({ ...d, step: 'ears' }, NOW)).toBe(false);
      expect(canAdvance({ ...run(d, { t: 'ears', id: 'tiger' }), step: 'ears' }, NOW)).toBe(true);
    }
  });
  it('under 18 the glasses stay on the eyes; adults may push them up', () => {
    for (const b of [JH, HS]) { expect(foreheadAllowed(filled(...b), NOW)).toBe(false); expect(run(faceDraft(b), { t: 'wear', v: 'forehead' }).glassesWear).toBe('eyes'); }
    expect(foreheadAllowed(filled(...ADULT), NOW)).toBe(true);
    expect(run(faceDraft(ADULT), { t: 'wear', v: 'forehead' }).glassesWear).toBe('forehead');
  });
  it('mask / animal characters skip glasses and ears entirely', () => {
    const d = run(filled(...HS), { t: 'animal', id: 'fox' });
    expect(needsGlasses(d)).toBe(false);
    expect(run(d, { t: 'glasses', v: 'round' }).glasses).toBeNull(); expect(run(d, { t: 'ears', id: 'cat' }).ears).toBeNull();
  });
});

describe('結社のしるし: glasses OR a mask (exclusive), on the photo-derived face', () => {
  const adultFace = () => photo(filled(...ADULT));
  it('picking a mask clears the glasses and the forehead wear; picking glasses clears the mask', () => {
    let d = run(adultFace(), { t: 'glasses', v: 'xl-round' }, { t: 'wear', v: 'forehead' });
    expect(d.glasses).toBe('xl-round'); expect(d.glassesWear).toBe('forehead');
    d = run(d, { t: 'shirushiMask', id: 'domino' });
    expect(d).toMatchObject({ maskId: 'domino', glasses: null, glassesWear: 'eyes' });
    d = run(d, { t: 'glasses', v: 'round' });
    expect(d).toMatchObject({ maskId: null, glasses: 'round' });
  });
  it('the step passes with exactly one of the two', () => {
    const d = { ...adultFace(), step: 'glasses' as const };
    expect(canAdvance(d, NOW)).toBe(true); // round by default
    expect(canAdvance(run(d, { t: 'shirushiMask', id: 'veil' }), NOW)).toBe(true);
    expect(canAdvance(run(d, { t: 'glasses', v: 'xl-wrap' }), NOW)).toBe(true);
  });
  it('the body carries maskId XOR glassesId, avatar stays "face"', () => {
    const base = (x: Draft) => run(x, { t: 'colour', id: 'sakura' }, { t: 'ears', id: 'tiger' });
    const m = toInput(base(run(adultFace(), { t: 'shirushiMask', id: 'oni' })), NOW)!;
    expect(m).toMatchObject({ avatar: { kind: 'face' }, maskId: 'oni', glassesId: null, earsId: 'tiger' });
    const g = toInput(base(run(adultFace(), { t: 'glasses', v: 'xl-heart' })), NOW)!;
    expect(g).toMatchObject({ avatar: { kind: 'face' }, glassesId: 'xl-heart', maskId: null });
  });
  it('mock adapter: exactly one of glassesId / maskId; unknown mask refused', async () => {
    const mk = () => createMockAdapter({ storage: mem(), now: () => NOW, facePhoto: true });
    const body = (o: Record<string, unknown>) => ({ displayName: 'ゆうき', birth: { year: 2000, month: 5 }, avatar: { kind: 'face' }, faceConsent: { version: '1', guardianPermissionChecked: false }, memberColor: 'mint', robeStyle: 'full', earsId: 'tiger', glassesWear: 'eyes', ...o }) as ProfileInput;
    const err = (r: unknown) => { const x = r as { ok: boolean; error?: unknown }; return x.ok ? null : x.error; };
    expect(err(await mk().put(body({ glassesId: 'round', maskId: 'oni' })))).toMatchObject({ field: 'maskId', reason: 'exclusive' });
    expect(err(await mk().put(body({})))).toMatchObject({ field: 'glassesId', reason: 'required' });
    expect(err(await mk().put(body({ maskId: 'nope' })))).toMatchObject({ field: 'maskId', reason: 'invalid' });
    const ok = await mk().put(body({ maskId: 'domino' }));
    expect(ok.ok && ok.value).toMatchObject({ avatar: { kind: 'face', id: null }, maskId: 'domino', glassesId: null });
  });
});

describe('toInput (= PUT /v1/me/profile body)', () => {
  const finish = (d: Draft) => run(d, { t: 'colour', id: 'sakura' }, { t: 'robe', v: 'whitish' });
  it('is null until complete', () => { expect(toInput(photo(filled(...ADULT)), NOW)).toBeNull(); });
  it('animal body: no consent, no glasses, no ears', () => {
    expect(toInput(finish(run(filled(...HS), { t: 'animal', id: 'panda' })), NOW)).toEqual({ displayName: 'ゆうき', birth: { year: HS[0], month: HS[1] }, memberColor: 'sakura', robeStyle: 'whitish', avatar: { kind: 'animal', id: 'panda' } });
  });
  it('mask body uses kind fullmask', () => {
    expect(toInput(finish(run(filled(...JH), { t: 'mask', id: 'kitsune' })), NOW)?.avatar).toEqual({ kind: 'fullmask', id: 'kitsune' });
  });
  it('junior high face: consent with the check mark, glasses on the eyes, ears; never pixels', () => {
    const i = toInput(run(finish(photo(run(filled(...JH), { t: 'guardian', v: true }))), { t: 'glasses', v: 'cat' }, { t: 'ears', id: 'sheep' }), NOW)!;
    expect(i.avatar).toEqual({ kind: 'face' });
    expect(i.faceConsent).toEqual({ version: '1', guardianPermissionChecked: true });
    expect(i).toMatchObject({ glassesId: 'cat', glassesWear: 'eyes', earsId: 'sheep' });
    expect(JSON.stringify(i)).not.toMatch(/blob:|data:image/);
  });
  it('adult face on the forehead, no guardian tick', () => {
    const i = toInput(run(finish(photo(filled(...ADULT))), { t: 'glasses', v: 'round' }, { t: 'wear', v: 'forehead' }, { t: 'ears', id: 'tiger' }), NOW)!;
    expect(i).toMatchObject({ glassesWear: 'forehead', earsId: 'tiger', faceConsent: { version: '1', guardianPermissionChecked: false } });
  });
});

describe('mock adapter (same answers as the contract + the proposed fields)', () => {
  const input = (over: Record<string, unknown> = {}): ProfileInput => ({ displayName: 'ゆうき', birth: { year: 2000, month: 5 }, avatar: { kind: 'animal', id: 'fox' }, memberColor: 'mint', robeStyle: 'full', ...over } as ProfileInput);
  const faceBody = (over: Record<string, unknown> = {}) => input({ avatar: { kind: 'face' }, faceConsent: { version: '1', guardianPermissionChecked: true }, glassesId: 'round', glassesWear: 'eyes', earsId: 'tiger', ...over });
  const mk = (o: Parameters<typeof createMockAdapter>[0] = {}) => createMockAdapter({ storage: mem(), now: () => NOW, ...o });
  const err = (r: unknown) => { const x = r as { ok: boolean; error?: unknown }; return x.ok ? null : x.error; };
  it('before the first PUT: incomplete; after: complete, tier derived, birth never returned', async () => {
    const a = mk();
    const g0 = await a.get(); expect(g0.ok && g0.value).toMatchObject({ complete: false, birthSet: false, ageTier: null, permissions: { planets: false, facePhoto: false, purchases: 'blocked' } });
    const r = await a.put(input());
    expect(r.ok && r.value).toMatchObject({ complete: true, ageTier: 'adult', memberColor: 'mint', robeStyle: 'full', avatar: { kind: 'animal', id: 'fox' }, glassesId: null, earsId: null, permissions: { planets: true, purchases: 'allowed' } });
    expect(JSON.stringify(r)).not.toMatch(/2000|"birth"/);
  });
  it('same body twice = same state; a different birth is locked', async () => {
    const a = mk(); await a.put(input());
    expect((await a.put(input())).ok).toBe(true);
    expect(err(await a.put(input({ birth: { year: 2001, month: 5 } })))).toMatchObject({ code: 'STATE_CONFLICT', reason: 'birth_locked' });
  });
  it('elementary: Moon only; minimum age 8; no face', async () => {
    const r = await mk().put(input({ birth: { year: 2016, month: 5 } }));
    expect(r.ok && r.value.permissions).toMatchObject({ planets: false, purchases: 'needs_guardian_consent' });
    expect(err(await mk().put(input({ birth: { year: 2020, month: 1 } })))).toMatchObject({ field: 'birth', reason: 'birth_too_young' });
    expect(err(await mk({ facePhoto: true }).put(faceBody({ birth: { year: 2016, month: 5 } })))).toMatchObject({ code: 'AGE_RESTRICTED', reason: 'tier_not_allowed' });
  });
  it('bad name / animal / colour / robe', async () => {
    expect(err(await mk().put(input({ displayName: ' ' })))).toMatchObject({ field: 'displayName', reason: 'name_empty' });
    expect(err(await mk().put(input({ avatar: { kind: 'animal', id: 'dodo' } })))).toMatchObject({ field: 'avatar', reason: 'invalid' });
    expect(err(await mk().put(input({ memberColor: 'red' })))).toMatchObject({ field: 'memberColor' });
    expect(err(await mk().put(input({ robeStyle: 'x' })))).toMatchObject({ field: 'robeStyle' });
  });
  it('full-face masks: any tier; junior high is refused an animal', async () => {
    const jh = { birth: { year: 2013, month: 6 } };
    const m = await mk().put(input({ ...jh, avatar: { kind: 'fullmask', id: 'oni' } }));
    expect(m.ok && m.value.avatar).toEqual({ kind: 'fullmask', id: 'oni' });
    expect(err(await mk().put(input({ ...jh })))).toMatchObject({ code: 'AGE_RESTRICTED', reason: 'fullmask_only' });
    expect(err(await mk().put(input({ avatar: { kind: 'fullmask', id: 'nope' } })))).toMatchObject({ field: 'avatar', reason: 'invalid' });
  });
  it('face: flags off refused; consent; under 18 needs the check mark; glasses + ears required; forehead 18+ only', async () => {
    const hs = { birth: { year: 2010, month: 6 } }, jh = { birth: { year: 2013, month: 6 } };
    expect(err(await mk().put(faceBody()))).toMatchObject({ code: 'FEATURE_DISABLED', reason: 'face_disabled' });
    const f = () => mk({ facePhoto: true });
    expect(err(await f().put(input({ avatar: { kind: 'face' } })))).toMatchObject({ field: 'faceConsent', reason: 'consent_required' });
    for (const b of [hs, jh]) {
      expect(err(await f().put(faceBody({ ...b, faceConsent: { version: '1', guardianPermissionChecked: false } })))).toMatchObject({ code: 'AGE_RESTRICTED', field: 'faceConsent', reason: 'guardian_permission_required' });
      expect(err(await f().put(faceBody({ ...b, glassesWear: 'forehead' })))).toMatchObject({ field: 'glassesWear', reason: 'not_allowed' });
      const ok = await f().put(faceBody(b));
      expect(ok.ok && ok.value).toMatchObject({ avatar: { kind: 'face', id: null }, glassesId: 'round', glassesWear: 'eyes', earsId: 'tiger', guardianPermissionChecked: true, permissions: { facePhoto: true, faceNeedsGuardianPermission: true } });
    }
    expect(err(await f().put(faceBody({ glassesId: null })))).toMatchObject({ field: 'glassesId', reason: 'required' });
    expect(err(await f().put(faceBody({ glassesId: 'monocle' })))).toMatchObject({ field: 'glassesId', reason: 'invalid' });
    expect(err(await f().put(faceBody({ earsId: null })))).toMatchObject({ field: 'earsId', reason: 'required' });
    const adult = await f().put(faceBody({ glassesWear: 'forehead' }));
    expect(adult.ok && adult.value).toMatchObject({ glassesWear: 'forehead' });
  });
  it('glasses / ears only with a face', async () => {
    expect(err(await mk().put(input({ glassesId: 'round' })))).toMatchObject({ field: 'glassesId', reason: 'not_allowed' });
    expect(err(await mk().put(input({ avatar: { kind: 'fullmask', id: 'oni' }, earsId: 'cat' })))).toMatchObject({ reason: 'not_allowed' });
  });
  it('writable off = FEATURE_DISABLED; a network failure saves nothing', async () => {
    expect(err(await mk({ writable: false }).put(input()))).toMatchObject({ code: 'FEATURE_DISABLED' });
    let bad = true; const a = mk({ failNext: () => { const b = bad; bad = false; return b; } });
    expect(err(await a.put(input()))).toMatchObject({ code: 'NETWORK' });
    const g = await a.get(); expect(g.ok && g.value.complete).toBe(false);
  });
});

describe('animals and glasses menus', () => {
  it('8 ear animals, 12 avatar animals, 8 full-face masks, 8 glasses (contract ids), and the lists are data-driven', () => {
    expect(EAR_IDS).toEqual(['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala']); expect(isEarId('fox') && isEarId('squirrel') && isEarId('panda') && isEarId('bear') && isEarId('tiger') && !isEarId('owl')).toBe(true); // dropped from the menu, still valid expect(ANIMAL_IDS).toHaveLength(12); expect(MASK_IDS).toHaveLength(10); expect(pickLists().masks).toHaveLength(8); expect(pickLists().shirushiMasks).toHaveLength(10); // 8 full-face + 2 half masks
    expect(pickLists({ glasses: ['star', 'round', 'nope'] }).glasses.map((g) => g.id)).toEqual(['star', 'round']);
    expect(pickLists({ masks: ['zzz'] }).masks).toHaveLength(8); // nothing usable = the default
    expect([...GLASSES_IDS].slice(0, 8)).toEqual(['round', 'square', 'cat', 'hexagon', 'heart', 'star', 'oval', 'visor']); // the contract's 8, then the oversized ones
    expect(GLASSES_IDS.filter((g) => g.startsWith('xl-'))).toHaveLength(8);
  });
});

describe('no redo after the generation starts', () => {
  const at = (step: Draft['step']): Draft => ({ ...initialDraft(), step, face: { kind: 'photo', taken: true, consent: true }, ears: 'cat', birthYear: 1995, birthMonth: 5, name: 'a' });
  it('before the start the member can walk back through photo and animal', () => {
    expect(canGoBack(at('colour'), false)).toBe(true);
    expect(canGoBack(at('ears'), false)).toBe(true);
    expect(reduce(at('colour'), { t: 'back' }).step).toBe('ears');
  });
  it('after the start colour cannot go back to the animal; confirm can go back to colour', () => {
    expect(canGoBack(at('colour'), true)).toBe(false);
    expect(reduce(at('colour'), { t: 'back', locked: true }).step).toBe('colour');
    expect(canGoBack(at('confirm'), true)).toBe(true);
    expect(reduce(at('confirm'), { t: 'back', locked: true }).step).toBe('colour');
  });
  it('the first step never goes back', () => { expect(canGoBack(at('name'), false)).toBe(false); });
});
