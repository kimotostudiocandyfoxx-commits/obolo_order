import { describe, expect, it } from 'vitest';
import { tierFromBirth, rulesOf, ageFromYearMonth, birthYears } from './tier';
import type { ProfileInput } from './flow';
import { canAdvance, checkName, initialDraft, isComplete, photoAllowed, reduce, toInput, NAME_MAX, STEPS, type Action, type Draft } from './flow';
import { createMockAdapter, type KV } from './adapter';
import { ANIMAL_IDS } from './animals';

const NOW = new Date('2026-12-22T10:00:00+09:00'); // school year began April 2026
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
    expect(tierFromBirth(1900, 1, NOW)).toEqual({ ok: false, reason: 'birth_too_old' });
  });
  it('rules per tier (owner 2026-12-22 + contract)', () => {
    expect(rulesOf('elementary')).toEqual({ planets: false, facePhoto: false, purchaseNeedsGuardian: true });
    expect(rulesOf('junior_high')).toEqual({ planets: true, facePhoto: false, purchaseNeedsGuardian: true });
    expect(rulesOf('high_school')).toEqual({ planets: true, facePhoto: true, purchaseNeedsGuardian: true });
    expect(rulesOf('adult')).toEqual({ planets: true, facePhoto: true, purchaseNeedsGuardian: false });
  });
  it('the picker offers newest first, never a future year or an under-6', () => {
    const ys = birthYears(NOW); expect(ys[0]).toBe(2020); expect(ys[0]).toBeGreaterThan(ys[ys.length - 1]);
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

const filled = (year: number, month: number): Draft => run(initialDraft(), { t: 'name', v: 'ゆうき' }, { t: 'birth', year, month });

describe('flow: steps and gating', () => {
  it('order is name > birth > face > colour > robe > confirm and next is blocked until each step is valid', () => {
    expect(STEPS).toEqual(['name', 'birth', 'face', 'colour', 'robe', 'confirm']);
    let d = initialDraft();
    expect(canAdvance(d, NOW)).toBe(false);
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('name');
    d = run(d, { t: 'name', v: 'ゆうき' }, { t: 'next', now: NOW });
    expect(d.step).toBe('birth');
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('birth'); // no birth yet
    d = run(d, { t: 'birth', year: 2008, month: 5 }, { t: 'next', now: NOW });
    expect(d.step).toBe('face');
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('face');
    d = run(d, { t: 'animal', id: 'fox' }, { t: 'next', now: NOW });
    expect(d.step).toBe('colour');
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('colour');
    d = run(d, { t: 'colour', id: 'mint' }, { t: 'next', now: NOW });
    expect(d.step).toBe('robe');
    expect(d.robe).toBe('whitish'); // default
    d = run(d, { t: 'robe', v: 'full' }, { t: 'next', now: NOW });
    expect(d.step).toBe('confirm');
    expect(isComplete(d, NOW)).toBe(true);
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('confirm'); // last step
    expect(reduce(d, { t: 'back' }).step).toBe('robe');
    expect(reduce(initialDraft(), { t: 'back' }).step).toBe('name');
  });
  it('back keeps what was chosen', () => {
    const d = run(filled(2008, 5), { t: 'animal', id: 'owl' }, { t: 'colour', id: 'ruri' });
    expect(reduce(d, { t: 'back' }).face).toEqual({ kind: 'animal', id: 'owl' });
  });
});

describe('tier gating of the face', () => {
  const photo = (d: Draft) => run(d, { t: 'photoMode' }, { t: 'photoTaken', taken: true }, { t: 'photoConsent', v: true });
  it('elementary and junior-high cannot choose a photo (the action does nothing)', () => {
    for (const [y, m] of [[2016, 5], [2013, 6]] as const) {
      const d = filled(y, m);
      expect(photoAllowed(d, NOW)).toBe(false);
      const p = photo(d);
      expect(p.face).toBeNull();
      expect(canAdvance({ ...p, step: 'face' }, NOW)).toBe(false);
    }
  });
  it('high school and up can; a photo needs both the picture and the consent tick', () => {
    const d = filled(2010, 6); // 15
    expect(photoAllowed(d, NOW)).toBe(true);
    const a = run(d, { t: 'photoMode' });
    expect(a.face).toEqual({ kind: 'photo', taken: false, consent: false });
    expect(canAdvance({ ...a, step: 'face' }, NOW)).toBe(false);
    const b = run(a, { t: 'photoTaken', taken: true });
    expect(canAdvance({ ...b, step: 'face' }, NOW)).toBe(false); // no consent yet
    const c = run(b, { t: 'photoConsent', v: true });
    expect(canAdvance({ ...c, step: 'face' }, NOW)).toBe(true);
    expect(canAdvance({ ...run(c, { t: 'photoTaken', taken: false }), step: 'face' }, NOW)).toBe(false); // retake clears
  });
  it('changing the birth to a younger tier drops a photo choice so it can never be submitted', () => {
    const d = photo(filled(2008, 5));
    expect(d.face?.kind).toBe('photo');
    const y = run(d, { t: 'birth', year: 2014, month: 5 });
    expect(y.face).toBeNull();
  });
  it('an animal is allowed at every tier', () => {
    for (const [y, m] of [[2016, 5], [2013, 6], [2010, 6], [2000, 1]] as const) {
      expect(canAdvance({ ...run(filled(y, m), { t: 'animal', id: 'cat' }), step: 'face' }, NOW)).toBe(true);
    }
  });
});

describe('toInput (= PUT /v1/me/profile body)', () => {
  const full = (y: number, m: number, a: Action[]) => run(filled(y, m), ...a, { t: 'colour', id: 'sakura' }, { t: 'robe', v: 'whitish' });
  it('is null until complete', () => { expect(toInput(filled(2008, 5), NOW)).toBeNull(); });
  it('animal body', () => {
    expect(toInput(full(2008, 5, [{ t: 'animal', id: 'panda' }]), NOW)).toEqual({ displayName: 'ゆうき', birth: { year: 2008, month: 5 }, memberColor: 'sakura', robeStyle: 'whitish', avatar: { kind: 'animal', id: 'panda' } });
  });
  it('a photo choice becomes avatar face + consent version: never any picture data', () => {
    const i = toInput(full(2008, 5, [{ t: 'photoMode' }, { t: 'photoTaken', taken: true }, { t: 'photoConsent', v: true }]), NOW)!;
    expect(i.avatar).toEqual({ kind: 'face' });
    expect(i.faceConsent).toEqual({ version: '1' });
    expect(JSON.stringify(i)).not.toMatch(/blob:|data:image/);
  });
});

describe('mock adapter (same answers as the contract)', () => {
  const input = (over: Record<string, unknown> = {}): ProfileInput => ({ displayName: 'ゆうき', birth: { year: 2008, month: 5 }, avatar: { kind: 'animal', id: 'fox' }, memberColor: 'mint', robeStyle: 'full', ...over } as ProfileInput);
  const mk = (o: Parameters<typeof createMockAdapter>[0] = {}) => createMockAdapter({ storage: mem(), now: () => NOW, ...o });
  const err = (r: { ok: boolean } & Record<string, unknown>) => (r.ok ? null : r.error);
  it('before the first PUT: incomplete, strictest permissions; after: complete, tier derived, birth never returned', async () => {
    const a = mk();
    const g0 = await a.get(); expect(g0.ok && g0.value).toMatchObject({ complete: false, birthSet: false, ageTier: null, permissions: { planets: false, facePhoto: false, purchases: 'blocked' } });
    const r = await a.put(input());
    expect(r.ok && r.value).toMatchObject({ complete: true, birthSet: true, ageTier: 'adult', memberColor: 'mint', robeStyle: 'full', avatar: { kind: 'animal', id: 'fox' }, permissions: { planets: true, purchases: 'allowed' } });
    expect(JSON.stringify(r)).not.toMatch(/2008|"birth"/);
  });
  it('same body twice = same state; a different birth is locked', async () => {
    const a = mk();
    await a.put(input()); const again = await a.put(input()); expect(again.ok).toBe(true);
    expect(err(await a.put(input({ birth: { year: 2009, month: 5 } })) as never)).toMatchObject({ code: 'STATE_CONFLICT', reason: 'birth_locked' });
    const ch = await a.put(input({ memberColor: 'sky' })); expect(ch.ok && ch.value.memberColor).toBe('sky');
  });
  it('elementary: Moon only, under 18 needs a guardian for purchases', async () => {
    const r = await mk().put(input({ birth: { year: 2016, month: 5 } }));
    expect(r.ok && r.value.permissions).toMatchObject({ planets: false, purchases: 'needs_guardian_consent' });
  });
  it('bad name / birth / animal / colour / robe', async () => {
    expect(err(await mk().put(input({ displayName: ' ' })) as never)).toMatchObject({ code: 'BAD_REQUEST', field: 'displayName', reason: 'name_empty' });
    expect(err(await mk().put(input({ birth: { year: 2027, month: 1 } })) as never)).toMatchObject({ field: 'birth', reason: 'birth_future' });
    expect(err(await mk().put(input({ avatar: { kind: 'animal', id: 'dodo' } })) as never)).toMatchObject({ field: 'avatar', reason: 'invalid' });
    expect(err(await mk().put(input({ memberColor: 'red' })) as never)).toMatchObject({ field: 'memberColor' });
    expect(err(await mk().put(input({ robeStyle: 'x' })) as never)).toMatchObject({ field: 'robeStyle' });
  });
  it('face: refused under 16 (AGE_RESTRICTED), refused while the face flags are off (FEATURE_DISABLED), needs the consent, then saved with no picture', async () => {
    const face = { avatar: { kind: 'face' }, faceConsent: { version: '1' } };
    expect(err(await mk({ facePhoto: true }).put(input({ ...face, birth: { year: 2013, month: 6 } })) as never)).toMatchObject({ code: 'AGE_RESTRICTED' });
    expect(err(await mk().put(input(face)) as never)).toMatchObject({ code: 'FEATURE_DISABLED', reason: 'face_disabled' });
    expect(err(await mk({ facePhoto: true }).put(input({ avatar: { kind: 'face' } })) as never)).toMatchObject({ field: 'faceConsent', reason: 'consent_required' });
    const r = await mk({ facePhoto: true }).put(input(face));
    expect(r.ok && r.value).toMatchObject({ avatar: { kind: 'face', id: null }, faceConsent: { version: '1' }, permissions: { facePhoto: true } });
  });
  it('writable off = FEATURE_DISABLED; a network failure saves nothing', async () => {
    expect(err(await mk({ writable: false }).put(input()) as never)).toMatchObject({ code: 'FEATURE_DISABLED' });
    let bad = true; const a = mk({ failNext: () => { const b = bad; bad = false; return b; } });
    expect(err(await a.put(input()) as never)).toMatchObject({ code: 'NETWORK' });
    const g = await a.get(); expect(g.ok && g.value.complete).toBe(false);
  });
});

describe('animals', () => { it('12 faces', () => { expect(ANIMAL_IDS).toHaveLength(12); expect(new Set(ANIMAL_IDS).size).toBe(12); }); });
