import { describe, expect, it } from 'vitest';
import { ageTierOf, birthProblem, checkDisplayName, permissionsOf, profileOptions } from './profile';

const NOW = new Date('2026-12-22T00:00:00Z');
const t = (y: number, m: number | null) => ageTierOf(y, m, NOW);

describe('age tier (born on the last day of the month = the safe side)', () => {
  it('boundaries', () => {
    expect(t(2013, 12)).toBe('elementary'); // turns 13 only at the end of this month
    expect(t(2013, 11)).toBe('junior_high'); // 13
    expect(t(2011, 11)).toBe('junior_high'); // 15
    expect(t(2010, 12)).toBe('junior_high'); // still 15
    expect(t(2010, 11)).toBe('high_school'); // 16
    expect(t(2009, 12)).toBe('high_school'); // 16
    expect(t(2008, 12)).toBe('high_school'); // 17
    expect(t(2008, 11)).toBe('adult'); // 18
    expect(t(1990, 1)).toBe('adult');
  });
  it('a year-only legacy row counts as December; no birth = null', () => {
    expect(t(2013, null)).toBe('elementary');
    expect(ageTierOf(null, null, NOW)).toBeNull();
  });
  it('birthProblem', () => {
    expect(birthProblem({ year: 2027, month: 1 }, NOW)).toBe('birth_future');
    expect(birthProblem({ year: 2019, month: 1 }, NOW)).toBe('birth_too_young'); // 7
    expect(birthProblem({ year: 2018, month: 11 }, NOW)).toBeNull(); // 8
    expect(birthProblem({ year: 2018, month: 12 }, NOW)).toBe('birth_too_young'); // safe side: still 7
    expect(birthProblem({ year: 1900, month: 1 }, NOW)).toBe('birth_too_old');
    expect(birthProblem({ year: 2012, month: 6 }, NOW)).toBeNull();
  });
});

describe('display name', () => {
  const ok = (s: string) => { const r = checkDisplayName(s); return r.ok ? r.name : r.problem; };
  it('normalises and accepts', () => {
    expect(ok('  たろう  ')).toBe('たろう');
    expect(ok('Ａｂｃ　ｄ')).toBe('Abc d'); // NFKC, one space
    expect(ok('a\u200Bb')).toBe('ab'); // invisible removed
    expect(ok('あ'.repeat(12))).toBe('あ'.repeat(12));
  });
  it('refuses', () => {
    expect(ok('')).toBe('name_empty');
    expect(ok(' \u200B ')).toBe('name_empty');
    expect(ok('あ'.repeat(13))).toBe('name_too_long');
    expect(ok('a<b')).toBe('name_bad_chars');
    expect(ok('Admin')).toBe('name_reserved');
    expect(ok('ｏｂｏｌｏ')).toBe('name_reserved');
    expect(ok('運営')).toBe('name_reserved');
    expect(ok('me@x.jp')).toBe('name_looks_like_contact');
    expect(ok('http://x')).toBe('name_looks_like_contact');
    expect(ok('090-1234-5678')).toBe('name_looks_like_contact');
  });
});

describe('permissions', () => {
  const off = { facePhoto: false }, on = { facePhoto: true };
  it('elementary: Moon only, full masks and animals, never a face', () => {
    expect(permissionsOf('elementary', on, false, true)).toEqual({ planets: false, avatarKinds: ['animal', 'fullmask'], facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, foreheadGlassesAllowed: false, purchases: 'needs_guardian_consent' });
  });
  it('junior high: a face only with flags AND the check mark (on the eyes only, not Moon-only); otherwise animals / FULL masks (an animal is open to every tier)', () => {
    expect(permissionsOf('junior_high', on, false, false)).toMatchObject({ avatarKinds: ['animal', 'fullmask'], facePhoto: true, faceNeedsGuardianPermission: true });
    expect(permissionsOf('junior_high', on, false, true)).toMatchObject({ avatarKinds: ['face', 'animal', 'fullmask'], planets: true, faceMoonOnly: false, foreheadGlassesAllowed: false });
    expect(permissionsOf('junior_high', off, false, true).avatarKinds).toEqual(['animal', 'fullmask']);
  });
  it('high school: face only with flags AND the check mark; glasses always on the eyes; purchases need the server-set consent', () => {
    expect(permissionsOf('high_school', on, false, false).avatarKinds).toEqual(['mask', 'animal', 'fullmask']);
    expect(permissionsOf('high_school', on, false, true)).toMatchObject({ avatarKinds: ['face', 'mask', 'animal', 'fullmask'], foreheadGlassesAllowed: false, purchases: 'needs_guardian_consent' });
    expect(permissionsOf('high_school', on, true, false).purchases).toBe('allowed');
    expect(permissionsOf('high_school', on, true, false).avatarKinds).toEqual(['mask', 'animal', 'fullmask']);
  });
  it('adult: forehead glasses allowed, face needs only the flags; unknown tier strictest', () => {
    expect(permissionsOf('adult', off, false)).toMatchObject({ purchases: 'allowed', avatarKinds: ['mask', 'animal', 'fullmask'], foreheadGlassesAllowed: true });
    expect(permissionsOf('adult', on, false).avatarKinds).toEqual(['face', 'mask', 'animal', 'fullmask']);
    expect(permissionsOf(null, on, true, true)).toMatchObject({ planets: false, avatarKinds: ['mask', 'animal'], facePhoto: false, purchases: 'blocked' });
  });
  it('every tier may pick an animal', () => { for (const t of ['elementary', 'junior_high', 'high_school', 'adult'] as const) expect(permissionsOf(t, { facePhoto: false }, false, false).avatarKinds).toContain('animal'); });
  it('options carry the table and the menus', () => {
    const o = profileOptions(off);
    expect(o.ageTiers.map((x) => x.tier)).toEqual(['elementary', 'junior_high', 'high_school', 'adult']);
    expect(o.birth.minAge).toBe(8);
    expect(o.glassesWear).toEqual(['eyes', 'forehead']);
    expect(o.ears).toEqual(o.avatarCatalog.animal);
    expect(o.avatarCatalog.fullmask.length).toBeGreaterThan(0);
  });
});
